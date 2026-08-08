import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';

import { DomainError } from '@creator-collab/shared';

import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';

const organizationTypes = new Set(['BRAND', 'CREATOR', 'MCN', 'PLATFORM']);

interface OrganizationRow extends QueryResultRow {
  id: string;
  name: string;
  type: string;
  version: number;
}

interface MembershipRow extends QueryResultRow {
  id: string;
  user_id: string;
  organization_id: string;
  status: string;
  version: number;
}

interface RoleRow extends QueryResultRow {
  id: string;
  code: string;
}

interface IdempotencyRow extends QueryResultRow {
  request_hash: string;
  response: unknown;
}

export interface OrganizationDto {
  id: string;
  name: string;
  type: string;
  version: number;
}

export interface MembershipDto {
  id: string;
  userId: string;
  organizationId: string;
  status: string;
  version: number;
  roleCodes: string[];
}

@Injectable()
export class OrganizationsService {
  public constructor(private readonly database: DatabaseService) {}

  public async createOrganization(input: {
    actor: RequestActor;
    traceId: string;
    idempotencyKey: string;
    name: string;
    type: string;
  }): Promise<OrganizationDto> {
    if (!organizationTypes.has(input.type)) {
      throw validationError('type 必须是 BRAND、CREATOR、MCN 或 PLATFORM');
    }
    const requestHash = hashRequest({
      name: input.name,
      type: input.type,
      actorUserId: input.actor.userId,
    });
    const scope = `organization.create:${input.actor.userId}`;

    return this.database.transaction(async (transaction) => {
      const existing = await readIdempotency<OrganizationDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (existing) {
        return existing;
      }
      const organization = await transaction.query<OrganizationRow>(
        `INSERT INTO organizations (id, name, type)
         VALUES ($1, $2, $3::"OrganizationType")
         RETURNING id, name, type::text, version`,
        [randomUUID(), input.name, input.type],
      );
      const row = requiredRow(organization.rows[0], 'ORGANIZATION_CREATE_FAILED', '无法创建组织');
      const adminRole = await transaction.query<RoleRow>(
        'SELECT id, code FROM roles WHERE code = $1',
        ['ORG_ADMIN'],
      );
      const role = adminRole.rows[0];
      if (!role) {
        throw new DomainError({
          code: 'RBAC_CONFIGURATION_MISSING',
          title: '基础角色尚未配置',
          status: 503,
        });
      }
      const membershipId = randomUUID();
      await transaction.query(
        'INSERT INTO memberships (id, user_id, organization_id) VALUES ($1, $2, $3)',
        [membershipId, input.actor.userId, row.id],
      );
      await transaction.query(
        'INSERT INTO membership_roles (membership_id, role_id) VALUES ($1, $2)',
        [membershipId, role.id],
      );

      const response = toOrganizationDto(row);
      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'organization.created',
        aggregateType: 'Organization',
        aggregateId: row.id,
        aggregateVersion: row.version,
        actorUserId: input.actor.userId,
        organizationId: row.id,
        traceId: input.traceId,
        action: 'organization.create',
        metadata: { createdMembershipId: membershipId, roleCode: role.code },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }

  public async addMembership(input: {
    actor: RequestActor;
    context: OrganizationContext;
    traceId: string;
    idempotencyKey: string;
    organizationId: string;
    userId: string;
    roleCodes: string[];
  }): Promise<MembershipDto> {
    if (input.organizationId !== input.context.organizationId) {
      throw new DomainError({
        code: 'ORGANIZATION_CONTEXT_MISMATCH',
        title: '组织上下文与目标组织不一致',
        status: 403,
      });
    }
    const requestHash = hashRequest({ userId: input.userId, roleCodes: input.roleCodes });
    const scope = `membership.create:${input.organizationId}`;
    return this.database.transaction(async (transaction) => {
      const existing = await readIdempotency<MembershipDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (existing) {
        return existing;
      }
      const user = await transaction.query<QueryResultRow>(
        'SELECT id FROM users WHERE id = $1 AND status = $2',
        [input.userId, 'ACTIVE'],
      );
      if (!user.rows[0]) {
        throw new DomainError({ code: 'USER_NOT_FOUND', title: '用户不存在或不可用', status: 404 });
      }
      const roles = await transaction.query<RoleRow>(
        'SELECT id, code FROM roles WHERE code = ANY($1::text[])',
        [input.roleCodes],
      );
      if (roles.rows.length !== input.roleCodes.length) {
        throw validationError('roleCodes 包含不存在的角色');
      }
      const membership = await transaction.query<MembershipRow>(
        `INSERT INTO memberships (id, user_id, organization_id)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, organization_id, status::text, version`,
        [randomUUID(), input.userId, input.organizationId],
      );
      const row = requiredRow(membership.rows[0], 'MEMBERSHIP_CREATE_FAILED', '无法创建组织成员');
      for (const role of roles.rows) {
        await transaction.query(
          'INSERT INTO membership_roles (membership_id, role_id) VALUES ($1, $2)',
          [row.id, role.id],
        );
      }
      const response = toMembershipDto(
        row,
        roles.rows.map((role) => role.code),
      );
      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'membership.added',
        aggregateType: 'Membership',
        aggregateId: row.id,
        aggregateVersion: row.version,
        actorUserId: input.actor.userId,
        organizationId: input.organizationId,
        traceId: input.traceId,
        action: 'membership.add',
        metadata: { userId: input.userId, roleCodes: input.roleCodes },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }

  public async deactivateMembership(input: {
    actor: RequestActor;
    context: OrganizationContext;
    traceId: string;
    idempotencyKey: string;
    membershipId: string;
    expectedVersion: number;
  }): Promise<MembershipDto> {
    const requestHash = hashRequest({
      membershipId: input.membershipId,
      expectedVersion: input.expectedVersion,
    });
    const scope = `membership.deactivate:${input.membershipId}`;
    return this.database.transaction(async (transaction) => {
      const existing = await readIdempotency<MembershipDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (existing) {
        return existing;
      }
      const found = await transaction.query<MembershipRow>(
        `SELECT id, user_id, organization_id, status::text, version
         FROM memberships WHERE id = $1 FOR UPDATE`,
        [input.membershipId],
      );
      const current = requiredRow(found.rows[0], 'MEMBERSHIP_NOT_FOUND', '组织成员不存在', 404);
      if (current.organization_id !== input.context.organizationId) {
        throw new DomainError({
          code: 'ORGANIZATION_CONTEXT_MISMATCH',
          title: '无权变更其他组织成员',
          status: 403,
        });
      }
      assertExpectedVersion(current.version, input.expectedVersion);
      if (current.status !== 'ACTIVE') {
        throw new DomainError({
          code: 'MEMBERSHIP_STATE_CONFLICT',
          title: '成员当前不能被停用',
          status: 409,
        });
      }
      const updated = await transaction.query<MembershipRow>(
        `UPDATE memberships SET status = 'DEACTIVATED', version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, user_id, organization_id, status::text, version`,
        [current.id],
      );
      const row = requiredRow(updated.rows[0], 'MEMBERSHIP_DEACTIVATE_FAILED', '无法停用组织成员');
      const roleCodes = await membershipRoleCodes(transaction, row.id);
      const response = toMembershipDto(row, roleCodes);
      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'membership.deactivated',
        aggregateType: 'Membership',
        aggregateId: row.id,
        aggregateVersion: row.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'membership.deactivate',
        metadata: { expectedVersion: input.expectedVersion },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }

  public async updateMembership(input: {
    actor: RequestActor;
    context: OrganizationContext;
    traceId: string;
    idempotencyKey: string;
    membershipId: string;
    expectedVersion: number;
    displayName?: string;
    roleCodes?: string[];
  }): Promise<MembershipDto> {
    const requestHash = hashRequest({
      membershipId: input.membershipId,
      expectedVersion: input.expectedVersion,
      displayName: input.displayName,
      roleCodes: input.roleCodes,
    });
    const scope = `membership.update:${input.membershipId}`;
    return this.database.transaction(async (transaction) => {
      const existing = await readIdempotency<MembershipDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (existing) {
        return existing;
      }
      const found = await transaction.query<MembershipRow>(
        `SELECT id, user_id, organization_id, status::text, version
         FROM memberships WHERE id = $1 FOR UPDATE`,
        [input.membershipId],
      );
      const current = requiredRow(found.rows[0], 'MEMBERSHIP_NOT_FOUND', '组织成员不存在', 404);
      if (current.organization_id !== input.context.organizationId) {
        throw new DomainError({
          code: 'ORGANIZATION_CONTEXT_MISMATCH',
          title: '无权变更其他组织成员',
          status: 403,
        });
      }
      assertExpectedVersion(current.version, input.expectedVersion);
      if (current.status !== 'ACTIVE') {
        throw new DomainError({
          code: 'MEMBERSHIP_STATE_CONFLICT',
          title: '只能更新活跃状态的成员',
          status: 409,
        });
      }

      if (input.displayName && input.displayName.trim()) {
        await transaction.query(
          `UPDATE users SET display_name = $1, version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [input.displayName.trim(), current.user_id],
        );
      }

      if (input.roleCodes && input.roleCodes.length > 0) {
        const roles = await transaction.query<RoleRow>(
          'SELECT id, code FROM roles WHERE code = ANY($1::text[])',
          [input.roleCodes],
        );
        if (roles.rows.length !== input.roleCodes.length) {
          throw validationError('roleCodes 包含不存在的角色');
        }
        await transaction.query('DELETE FROM membership_roles WHERE membership_id = $1', [current.id]);
        for (const role of roles.rows) {
          await transaction.query(
            'INSERT INTO membership_roles (membership_id, role_id) VALUES ($1, $2)',
            [current.id, role.id],
          );
        }
      }

      const updated = await transaction.query<MembershipRow>(
        `UPDATE memberships SET version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, user_id, organization_id, status::text, version`,
        [current.id],
      );
      const row = requiredRow(updated.rows[0], 'MEMBERSHIP_UPDATE_FAILED', '无法更新组织成员信息');
      const roleCodes = await membershipRoleCodes(transaction, row.id);
      const response = toMembershipDto(row, roleCodes);

      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'membership.updated',
        aggregateType: 'Membership',
        aggregateId: row.id,
        aggregateVersion: row.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'membership.update',
        metadata: {
          expectedVersion: input.expectedVersion,
          displayName: input.displayName,
          roleCodes: input.roleCodes,
        },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });

      return response;
    });
  }

  public async listMemberships(input: {
    context: OrganizationContext;
    organizationId: string;
  }): Promise<MembershipDto[]> {
    if (input.organizationId !== input.context.organizationId) {
      throw new DomainError({
        code: 'ORGANIZATION_CONTEXT_MISMATCH',
        title: '无权查看其他组织成员列表',
        status: 403,
      });
    }

    const memberships = await this.database.query<MembershipRow>(
      `SELECT id, user_id, organization_id, status::text, version
       FROM memberships
       WHERE organization_id = $1 AND status = 'ACTIVE'
       ORDER BY created_at ASC`,
      [input.organizationId],
    );

    const results: MembershipDto[] = [];
    for (const row of memberships.rows) {
      const roleCodes = await membershipRoleCodes(this.database, row.id);
      results.push(toMembershipDto(row, roleCodes));
    }
    return results;
  }
}

async function membershipRoleCodes(executor: SqlExecutor, membershipId: string): Promise<string[]> {
  const result = await executor.query<RoleRow>(
    `SELECT r.id, r.code FROM roles r
     JOIN membership_roles mr ON mr.role_id = r.id
     WHERE mr.membership_id = $1 ORDER BY r.code`,
    [membershipId],
  );
  return result.rows.map((row) => row.code);
}

export async function readIdempotency<T>(
  executor: SqlExecutor,
  scope: string,
  key: string,
  requestHash: string,
): Promise<T | undefined> {
  const result = await executor.query<IdempotencyRow>(
    'SELECT request_hash, response FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
    [scope, key],
  );
  const row = result.rows[0];
  if (!row) {
    return undefined;
  }
  if (row.request_hash !== requestHash) {
    throw new DomainError({
      code: 'IDEMPOTENCY_KEY_REUSED',
      title: 'Idempotency-Key 已用于不同请求',
      status: 409,
    });
  }
  return row.response as T;
}

export async function writeEventAuditAndIdempotency(
  executor: SqlExecutor,
  input: {
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    aggregateVersion: number;
    actorUserId: string;
    organizationId: string;
    traceId: string;
    action: string;
    metadata: object;
    scope: string;
    idempotencyKey: string;
    requestHash: string;
    response: object;
  },
): Promise<void> {
  const eventId = randomUUID();
  const payload = {
    ...input.metadata,
    aggregateId: input.aggregateId,
    aggregateVersion: input.aggregateVersion,
  };
  await executor.query(
    `INSERT INTO domain_events (id, event_type, aggregate_type, aggregate_id, aggregate_version, payload, trace_id, actor_user_id)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
    [
      eventId,
      input.eventType,
      input.aggregateType,
      input.aggregateId,
      input.aggregateVersion,
      JSON.stringify(payload),
      input.traceId,
      input.actorUserId,
    ],
  );
  await executor.query(
    `INSERT INTO outbox_events (id, domain_event_id, event_type, aggregate_type, aggregate_id, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      randomUUID(),
      eventId,
      input.eventType,
      input.aggregateType,
      input.aggregateId,
      JSON.stringify(payload),
    ],
  );
  await executor.query(
    `INSERT INTO operation_logs (id, actor_user_id, organization_id, action, target_type, target_id, metadata, trace_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      randomUUID(),
      input.actorUserId,
      input.organizationId,
      input.action,
      input.aggregateType,
      input.aggregateId,
      JSON.stringify(input.metadata),
      input.traceId,
    ],
  );
  await executor.query(
    `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response, actor_user_id)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [
      randomUUID(),
      input.scope,
      input.idempotencyKey,
      input.requestHash,
      JSON.stringify(input.response),
      input.actorUserId,
    ],
  );
}

export function assertExpectedVersion(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new DomainError({ code: 'VERSION_CONFLICT', title: '记录已被其他操作更新', status: 409 });
  }
}

export function hashRequest(value: object): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function requiredRow<T>(row: T | undefined, code: string, title: string, status = 409): T {
  if (!row) {
    throw new DomainError({ code, title, status });
  }
  return row;
}

function validationError(detail: string): DomainError {
  return new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}

function toOrganizationDto(row: OrganizationRow): OrganizationDto {
  return { id: row.id, name: row.name, type: row.type, version: row.version };
}

function toMembershipDto(row: MembershipRow, roleCodes: string[]): MembershipDto {
  return {
    id: row.id,
    userId: row.user_id,
    organizationId: row.organization_id,
    status: row.status,
    version: row.version,
    roleCodes,
  };
}
