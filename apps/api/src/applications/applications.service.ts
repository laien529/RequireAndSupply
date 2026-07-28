import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import {
  assertExpectedVersion,
  hashRequest,
  readIdempotency,
  writeEventAuditAndIdempotency,
} from '../organizations/organizations.service.js';
import {
  assertApplicationSelectable,
  assertApplicationWithdrawable,
  assertCapacityAvailable,
  assertInvitationRespondable,
  assertSelectionExpiry,
  assertTaskRecruiting,
  type ApplicationState,
  type InvitationState,
} from './applications.policy.js';

interface TaskRow extends QueryResultRow {
  id: string;
  campaign_id: string;
  owner_organization_id: string;
  status: string;
  version: number;
  capacity: number;
}
interface ApplicationRow extends QueryResultRow {
  id: string;
  task_id: string;
  creator_organization_id: string;
  status: ApplicationState;
  version: number;
}
interface InvitationRow extends QueryResultRow {
  id: string;
  task_id: string;
  creator_organization_id: string;
  status: InvitationState;
  expires_at: Date;
  version: number;
}
interface CountRow extends QueryResultRow {
  selected_count: string;
}

export interface ApplicationDto {
  id: string;
  taskId: string;
  creatorOrganizationId: string;
  status: ApplicationState;
  version: number;
}
export interface InvitationDto {
  id: string;
  taskId: string;
  creatorOrganizationId: string;
  status: InvitationState;
  expiresAt: string;
  version: number;
}
export interface SelectionDto {
  collaborationId: string;
  applicationId: string;
  taskId: string;
  creatorOrganizationId: string;
  taskStatus: string;
  taskVersion: number;
  selectionExpiresAt: string;
}
export interface MarketplaceTaskDto {
  id: string;
  campaignId: string;
  title: string;
  creatorFeeAmountMinor: string;
  currency: string;
  capacity: number;
  availableSlots: number;
  requirements: Array<{ type: string; title: string; detail: string; required: boolean }>;
}

@Injectable()
export class ApplicationsService {
  public constructor(private readonly database: DatabaseService) {}

  public async listRecruiting(
    context: OrganizationContext,
    limit: number,
  ): Promise<MarketplaceTaskDto[]> {
    requireCreatorContext(context);
    const result = await this.database.query<
      QueryResultRow & {
        id: string;
        campaign_id: string;
        title: string;
        creator_fee_amount_minor: string;
        currency: string;
        capacity: number;
        selected_count: string;
        requirements: Array<{ type: string; title: string; detail: string; required: boolean }>;
      }
    >(
      `SELECT t.id, t.campaign_id, t.title, t.creator_fee_amount_minor::text, t.currency, t.capacity,
         selected.selected_count::text AS selected_count,
         COALESCE(jsonb_agg(jsonb_build_object('type', r.type::text, 'title', r.title, 'detail', r.detail, 'required', r.required) ORDER BY r.sort_order) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS requirements
       FROM tasks t
       JOIN escrow_balances e ON e.task_id = t.id
       JOIN LATERAL (
         SELECT COUNT(*) AS selected_count FROM collaborations c
         WHERE c.task_id = t.id AND c.status IN ('SELECTED', 'IN_PROGRESS')
       ) selected ON true
       LEFT JOIN task_requirements r ON r.task_id = t.id
       WHERE t.status = 'RECRUITING' AND e.funded_amount_minor > e.released_amount_minor + e.refunded_amount_minor
       GROUP BY t.id, selected.selected_count
       HAVING selected.selected_count < t.capacity
       ORDER BY t.created_at DESC
       LIMIT $1`,
      [limit],
    );
    return result.rows.map((row) => ({
      id: row.id,
      campaignId: row.campaign_id,
      title: row.title,
      creatorFeeAmountMinor: row.creator_fee_amount_minor,
      currency: row.currency,
      capacity: row.capacity,
      availableSlots: row.capacity - Number(row.selected_count),
      requirements: row.requirements,
    }));
  }

  public async apply(
    input: ActionInput & { taskId: string; expectedTaskVersion: number },
  ): Promise<ApplicationDto> {
    requireCreatorContext(input.context);
    const scope = `application.apply:${input.taskId}:${input.context.organizationId}`;
    const requestHash = hashRequest({
      taskId: input.taskId,
      expectedTaskVersion: input.expectedTaskVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ApplicationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const task = await taskForUpdate(tx, input.taskId);
      assertExpectedVersion(task.version, input.expectedTaskVersion);
      assertTaskRecruiting(task.status);
      const found = await tx.query<ApplicationRow>(
        `SELECT id, task_id, creator_organization_id, status::text, version
         FROM applications WHERE task_id = $1 AND creator_organization_id = $2 FOR UPDATE`,
        [input.taskId, input.context.organizationId],
      );
      const existing = found.rows[0];
      let application: ApplicationRow;
      let eventType: string;
      let action: string;
      if (!existing) {
        const inserted = await tx.query<ApplicationRow>(
          `INSERT INTO applications (id, task_id, creator_organization_id, status)
           VALUES ($1, $2, $3, 'APPLIED')
           RETURNING id, task_id, creator_organization_id, status::text, version`,
          [randomUUID(), input.taskId, input.context.organizationId],
        );
        application = required(inserted.rows[0], 'APPLICATION_CREATE_FAILED');
        eventType = 'application.submitted';
        action = 'application.submit';
      } else {
        if (existing.status !== 'WITHDRAWN') {
          throw conflict('APPLICATION_ALREADY_EXISTS', '该达人已申请此任务');
        }
        const reopened = await tx.query<ApplicationRow>(
          `UPDATE applications SET status = 'APPLIED', version = version + 1, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, task_id, creator_organization_id, status::text, version`,
          [existing.id],
        );
        application = required(reopened.rows[0], 'APPLICATION_REOPEN_FAILED');
        eventType = 'application.resubmitted';
        action = 'application.resubmit';
      }
      const response = toApplicationDto(application);
      await event(
        tx,
        input,
        application.id,
        application.version,
        eventType,
        action,
        { taskId: input.taskId },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async withdraw(
    input: ActionInput & { applicationId: string; expectedVersion: number },
  ): Promise<ApplicationDto> {
    requireCreatorContext(input.context);
    const scope = `application.withdraw:${input.applicationId}`;
    const requestHash = hashRequest({
      applicationId: input.applicationId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ApplicationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const application = await applicationForUpdate(tx, input.applicationId);
      requireCreatorOwnership(application.creator_organization_id, input.context.organizationId);
      assertExpectedVersion(application.version, input.expectedVersion);
      assertApplicationWithdrawable(application.status);
      const updated = await tx.query<ApplicationRow>(
        `UPDATE applications SET status = 'WITHDRAWN', version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, task_id, creator_organization_id, status::text, version`,
        [application.id],
      );
      const response = toApplicationDto(required(updated.rows[0], 'APPLICATION_WITHDRAW_FAILED'));
      await event(
        tx,
        input,
        response.id,
        response.version,
        'application.withdrawn',
        'application.withdraw',
        { taskId: response.taskId },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async invite(
    input: ActionInput & {
      taskId: string;
      creatorOrganizationId: string;
      expectedTaskVersion: number;
      expiresAt: Date;
    },
  ): Promise<InvitationDto> {
    requireBrandContext(input.context);
    const scope = `invitation.send:${input.taskId}:${input.creatorOrganizationId}`;
    const requestHash = hashRequest({
      taskId: input.taskId,
      creatorOrganizationId: input.creatorOrganizationId,
      expectedTaskVersion: input.expectedTaskVersion,
      expiresAt: input.expiresAt.toISOString(),
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<InvitationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const task = await taskForUpdate(tx, input.taskId);
      requireBrandOwner(task, input.context.organizationId);
      assertExpectedVersion(task.version, input.expectedTaskVersion);
      assertTaskRecruiting(task.status);
      await assertCreatorOrganization(tx, input.creatorOrganizationId);
      const found = await tx.query<InvitationRow>(
        `SELECT id, task_id, creator_organization_id, status::text, expires_at, version
         FROM invitations WHERE task_id = $1 AND creator_organization_id = $2 FOR UPDATE`,
        [input.taskId, input.creatorOrganizationId],
      );
      if (found.rows[0] && found.rows[0].status === 'PENDING') {
        throw conflict('INVITATION_ALREADY_PENDING', '该达人已有待响应邀请');
      }
      let invitation: InvitationRow;
      let eventType: string;
      let action: string;
      if (found.rows[0]) {
        const renewed = await tx.query<InvitationRow>(
          `UPDATE invitations SET status = 'PENDING', expires_at = $2, version = version + 1
           WHERE id = $1
           RETURNING id, task_id, creator_organization_id, status::text, expires_at, version`,
          [found.rows[0].id, input.expiresAt],
        );
        invitation = required(renewed.rows[0], 'INVITATION_REISSUE_FAILED');
        eventType = 'invitation.reissued';
        action = 'invitation.reissue';
      } else {
        const inserted = await tx.query<InvitationRow>(
          `INSERT INTO invitations (id, task_id, creator_organization_id, expires_at)
           VALUES ($1, $2, $3, $4)
           RETURNING id, task_id, creator_organization_id, status::text, expires_at, version`,
          [randomUUID(), input.taskId, input.creatorOrganizationId, input.expiresAt],
        );
        invitation = required(inserted.rows[0], 'INVITATION_CREATE_FAILED');
        eventType = 'invitation.sent';
        action = 'invitation.send';
      }
      const response = toInvitationDto(invitation);
      await event(
        tx,
        input,
        invitation.id,
        invitation.version,
        eventType,
        action,
        { taskId: input.taskId, creatorOrganizationId: input.creatorOrganizationId },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async acceptInvitation(
    input: ActionInput & { invitationId: string; expectedVersion: number },
  ): Promise<{ invitation: InvitationDto; application: ApplicationDto }> {
    return this.respondToInvitation(input, 'ACCEPTED');
  }

  public async declineInvitation(
    input: ActionInput & { invitationId: string; expectedVersion: number },
  ): Promise<InvitationDto> {
    requireCreatorContext(input.context);
    const scope = `invitation.decline:${input.invitationId}`;
    const requestHash = hashRequest({
      invitationId: input.invitationId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<InvitationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const invitation = await invitationForUpdate(tx, input.invitationId);
      requireCreatorOwnership(invitation.creator_organization_id, input.context.organizationId);
      assertExpectedVersion(invitation.version, input.expectedVersion);
      assertInvitationRespondable(invitation.status, invitation.expires_at, new Date());
      const updated = await tx.query<InvitationRow>(
        `UPDATE invitations SET status = 'DECLINED', version = version + 1 WHERE id = $1
         RETURNING id, task_id, creator_organization_id, status::text, expires_at, version`,
        [invitation.id],
      );
      const response = toInvitationDto(required(updated.rows[0], 'INVITATION_DECLINE_FAILED'));
      await event(
        tx,
        input,
        response.id,
        response.version,
        'invitation.declined',
        'invitation.decline',
        { taskId: response.taskId },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async selectApplication(
    input: ActionInput & {
      taskId: string;
      applicationId: string;
      expectedTaskVersion: number;
      expectedApplicationVersion: number;
      selectionExpiresAt: Date;
    },
  ): Promise<SelectionDto> {
    requireBrandContext(input.context);
    const scope = `application.select:${input.taskId}:${input.applicationId}`;
    const requestHash = hashRequest({
      taskId: input.taskId,
      applicationId: input.applicationId,
      expectedTaskVersion: input.expectedTaskVersion,
      expectedApplicationVersion: input.expectedApplicationVersion,
      selectionExpiresAt: input.selectionExpiresAt.toISOString(),
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<SelectionDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const task = await taskForUpdate(tx, input.taskId);
      requireBrandOwner(task, input.context.organizationId);
      assertExpectedVersion(task.version, input.expectedTaskVersion);
      assertTaskRecruiting(task.status);
      assertSelectionExpiry(input.selectionExpiresAt, new Date());
      const application = await applicationForUpdate(tx, input.applicationId);
      if (application.task_id !== task.id)
        throw conflict('APPLICATION_TASK_MISMATCH', '申请不属于目标任务');
      assertExpectedVersion(application.version, input.expectedApplicationVersion);
      assertApplicationSelectable(application.status);
      const selected = await tx.query<CountRow>(
        `SELECT COUNT(*)::text AS selected_count FROM collaborations
         WHERE task_id = $1 AND status IN ('SELECTED', 'IN_PROGRESS')`,
        [task.id],
      );
      assertCapacityAvailable(
        task.capacity,
        Number(required(selected.rows[0], 'TASK_CAPACITY_COUNT_FAILED').selected_count),
      );
      const changedApplication = await tx.query<ApplicationRow>(
        `UPDATE applications SET status = 'SELECTED', version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, task_id, creator_organization_id, status::text, version`,
        [application.id],
      );
      const selectedApplication = required(
        changedApplication.rows[0],
        'APPLICATION_SELECTION_FAILED',
      );
      const collaborationId = randomUUID();
      await tx.query(
        `INSERT INTO collaborations (id, campaign_id, task_id, creator_organization_id, status, selection_expires_at)
         VALUES ($1, $2, $3, $4, 'SELECTED', $5)`,
        [
          collaborationId,
          task.campaign_id,
          task.id,
          selectedApplication.creator_organization_id,
          input.selectionExpiresAt,
        ],
      );
      await tx.query(
        `INSERT INTO collaboration_participants (id, collaboration_id, organization_id, role)
         VALUES ($1, $2, $3, 'BRAND_OWNER'), ($4, $2, $5, 'CREATOR_PERFORMER')`,
        [
          randomUUID(),
          collaborationId,
          input.context.organizationId,
          randomUUID(),
          selectedApplication.creator_organization_id,
        ],
      );
      const newCount =
        Number(required(selected.rows[0], 'TASK_CAPACITY_COUNT_FAILED').selected_count) + 1;
      const nextStatus = newCount >= task.capacity ? 'FULL' : 'RECRUITING';
      const updatedTask = await tx.query<TaskRow>(
        `UPDATE tasks SET status = $2::"TaskStatus", version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, campaign_id, status::text, version, capacity`,
        [task.id, nextStatus],
      );
      const nextTask = required(updatedTask.rows[0], 'TASK_SELECTION_UPDATE_FAILED');
      const response: SelectionDto = {
        collaborationId,
        applicationId: selectedApplication.id,
        taskId: task.id,
        creatorOrganizationId: selectedApplication.creator_organization_id,
        taskStatus: nextTask.status,
        taskVersion: nextTask.version,
        selectionExpiresAt: input.selectionExpiresAt.toISOString(),
      };
      await event(
        tx,
        input,
        collaborationId,
        1,
        'collaboration.selected',
        'application.select',
        {
          taskId: task.id,
          applicationId: selectedApplication.id,
          applicationVersion: selectedApplication.version,
          taskVersion: nextTask.version,
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  private async respondToInvitation(
    input: ActionInput & { invitationId: string; expectedVersion: number },
    status: 'ACCEPTED',
  ): Promise<{ invitation: InvitationDto; application: ApplicationDto }> {
    requireCreatorContext(input.context);
    const scope = `invitation.accept:${input.invitationId}`;
    const requestHash = hashRequest({
      invitationId: input.invitationId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<{
        invitation: InvitationDto;
        application: ApplicationDto;
      }>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      const invitation = await invitationForUpdate(tx, input.invitationId);
      requireCreatorOwnership(invitation.creator_organization_id, input.context.organizationId);
      assertExpectedVersion(invitation.version, input.expectedVersion);
      assertInvitationRespondable(invitation.status, invitation.expires_at, new Date());
      const task = await taskForUpdate(tx, invitation.task_id);
      assertTaskRecruiting(task.status);
      const updated = await tx.query<InvitationRow>(
        `UPDATE invitations SET status = $2::"InvitationStatus", version = version + 1 WHERE id = $1
         RETURNING id, task_id, creator_organization_id, status::text, expires_at, version`,
        [invitation.id, status],
      );
      const accepted = required(updated.rows[0], 'INVITATION_ACCEPT_FAILED');
      const appFound = await tx.query<ApplicationRow>(
        `SELECT id, task_id, creator_organization_id, status::text, version
         FROM applications WHERE task_id = $1 AND creator_organization_id = $2 FOR UPDATE`,
        [accepted.task_id, accepted.creator_organization_id],
      );
      const existing = appFound.rows[0];
      let application: ApplicationRow;
      if (!existing) {
        const inserted = await tx.query<ApplicationRow>(
          `INSERT INTO applications (id, task_id, creator_organization_id, status)
           VALUES ($1, $2, $3, 'APPLIED')
           RETURNING id, task_id, creator_organization_id, status::text, version`,
          [randomUUID(), accepted.task_id, accepted.creator_organization_id],
        );
        application = required(inserted.rows[0], 'INVITATION_APPLICATION_CREATE_FAILED');
      } else if (existing.status === 'WITHDRAWN') {
        const reopened = await tx.query<ApplicationRow>(
          `UPDATE applications SET status = 'APPLIED', version = version + 1, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, task_id, creator_organization_id, status::text, version`,
          [existing.id],
        );
        application = required(reopened.rows[0], 'INVITATION_APPLICATION_REOPEN_FAILED');
      } else {
        application = existing;
      }
      const response = {
        invitation: toInvitationDto(accepted),
        application: toApplicationDto(application),
      };
      await event(
        tx,
        input,
        accepted.id,
        accepted.version,
        'invitation.accepted',
        'invitation.accept',
        {
          taskId: accepted.task_id,
          applicationId: application.id,
          applicationVersion: application.version,
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }
}

interface ActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
}

async function taskForUpdate(tx: SqlExecutor, taskId: string): Promise<TaskRow> {
  const found = await tx.query<TaskRow>(
    `SELECT t.id, t.campaign_id, t.status::text, t.version, t.capacity, c.owner_organization_id
     FROM tasks t JOIN campaigns c ON c.id = t.campaign_id WHERE t.id = $1 FOR UPDATE`,
    [taskId],
  );
  return required(found.rows[0], 'TASK_NOT_FOUND', 404);
}
async function applicationForUpdate(
  tx: SqlExecutor,
  applicationId: string,
): Promise<ApplicationRow> {
  const found = await tx.query<ApplicationRow>(
    `SELECT id, task_id, creator_organization_id, status::text, version FROM applications WHERE id = $1 FOR UPDATE`,
    [applicationId],
  );
  return required(found.rows[0], 'APPLICATION_NOT_FOUND', 404);
}
async function invitationForUpdate(tx: SqlExecutor, invitationId: string): Promise<InvitationRow> {
  const found = await tx.query<InvitationRow>(
    `SELECT id, task_id, creator_organization_id, status::text, expires_at, version FROM invitations WHERE id = $1 FOR UPDATE`,
    [invitationId],
  );
  return required(found.rows[0], 'INVITATION_NOT_FOUND', 404);
}
async function assertCreatorOrganization(tx: SqlExecutor, organizationId: string): Promise<void> {
  const found = await tx.query<QueryResultRow>(
    "SELECT id FROM organizations WHERE id = $1 AND type = 'CREATOR' AND status = 'ACTIVE'",
    [organizationId],
  );
  if (!found.rows[0])
    throw new DomainError({
      code: 'CREATOR_ORGANIZATION_NOT_FOUND',
      title: '达人组织不存在或不可用',
      status: 404,
    });
}
function requireCreatorContext(context: OrganizationContext): void {
  if (context.organizationType !== 'CREATOR')
    throw new DomainError({
      code: 'CREATOR_ORGANIZATION_REQUIRED',
      title: '此操作需要达人组织上下文',
      status: 403,
    });
}
function requireBrandContext(context: OrganizationContext): void {
  if (context.organizationType !== 'BRAND')
    throw new DomainError({
      code: 'BRAND_ORGANIZATION_REQUIRED',
      title: '此操作需要商家组织上下文',
      status: 403,
    });
}
function requireBrandOwner(task: TaskRow, organizationId: string): void {
  if (task.owner_organization_id !== organizationId)
    throw new DomainError({ code: 'TASK_ACCESS_DENIED', title: '无权管理该任务', status: 403 });
}
function requireCreatorOwnership(creatorOrganizationId: string, organizationId: string): void {
  if (creatorOrganizationId !== organizationId)
    throw new DomainError({
      code: 'APPLICATION_ACCESS_DENIED',
      title: '无权操作其他达人记录',
      status: 403,
    });
}
function required<T>(row: T | undefined, code: string, status = 409): T {
  if (!row) throw new DomainError({ code, title: '操作无法完成', status });
  return row;
}
function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
function toApplicationDto(row: ApplicationRow): ApplicationDto {
  return {
    id: row.id,
    taskId: row.task_id,
    creatorOrganizationId: row.creator_organization_id,
    status: row.status,
    version: row.version,
  };
}
function toInvitationDto(row: InvitationRow): InvitationDto {
  return {
    id: row.id,
    taskId: row.task_id,
    creatorOrganizationId: row.creator_organization_id,
    status: row.status,
    expiresAt: row.expires_at.toISOString(),
    version: row.version,
  };
}
async function event(
  tx: SqlExecutor,
  input: ActionInput,
  aggregateId: string,
  aggregateVersion: number,
  eventType: string,
  action: string,
  metadata: object,
  scope: string,
  requestHash: string,
  response: object,
): Promise<void> {
  await writeEventAuditAndIdempotency(tx, {
    eventType,
    aggregateType: eventType.startsWith('collaboration.')
      ? 'Collaboration'
      : eventType.startsWith('application.')
        ? 'Application'
        : 'Invitation',
    aggregateId,
    aggregateVersion,
    actorUserId: input.actor.userId,
    organizationId: input.context.organizationId,
    traceId: input.traceId,
    action,
    metadata,
    scope,
    idempotencyKey: input.idempotencyKey,
    requestHash,
    response,
  });
}
