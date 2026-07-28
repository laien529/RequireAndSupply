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

const participantRoles = [
  'BRAND_OWNER',
  'PR_OPERATOR',
  'MCN_OPERATOR',
  'MCN_SUPPLIER',
  'CREATOR_PERFORMER',
] as const;
export type ParticipantRole = (typeof participantRoles)[number];

interface AggregateRow extends QueryResultRow {
  id: string;
  owner_organization_id?: string;
  campaign_id?: string | null;
  version: number;
}

interface ParticipantRow extends QueryResultRow {
  id: string;
  organization_id: string;
  role: ParticipantRole;
}

export interface ParticipantDto {
  id: string;
  organizationId: string;
  role: ParticipantRole;
}

@Injectable()
export class ParticipantsService {
  public constructor(private readonly database: DatabaseService) {}

  public async addCampaignParticipant(input: ParticipantInput): Promise<ParticipantDto> {
    return this.database.transaction(async (transaction) => {
      const requestHash = hashRequest({
        aggregateId: input.aggregateId,
        expectedVersion: input.expectedVersion,
        organizationId: input.organizationId,
        role: input.role,
      });
      const scope = `campaign.participant.add:${input.aggregateId}`;
      const replay = await readIdempotency<ParticipantDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const campaign = await transaction.query<AggregateRow>(
        'SELECT id, owner_organization_id, version FROM campaigns WHERE id = $1 FOR UPDATE',
        [input.aggregateId],
      );
      const current = campaign.rows[0];
      if (!current) throw notFound('Campaign');
      requireOwner(current.owner_organization_id, input.context.organizationId);
      assertExpectedVersion(current.version, input.expectedVersion);
      await assertActiveOrganization(transaction, input.organizationId);
      const inserted = await transaction.query<ParticipantRow>(
        `INSERT INTO campaign_participants (id, campaign_id, organization_id, role)
         VALUES ($1, $2, $3, $4::"CampaignParticipantRole")
         RETURNING id, organization_id, role::text`,
        [randomUUID(), input.aggregateId, input.organizationId, input.role],
      );
      const row = participantRow(inserted.rows[0]);
      const nextVersion = current.version + 1;
      await transaction.query('UPDATE campaigns SET version = $2 WHERE id = $1', [
        input.aggregateId,
        nextVersion,
      ]);
      const response = toDto(row);
      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'campaign.participant-added',
        aggregateType: 'Campaign',
        aggregateId: input.aggregateId,
        aggregateVersion: nextVersion,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'campaign.participant.add',
        metadata: { participantOrganizationId: input.organizationId, role: input.role },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }

  public async addCollaborationParticipant(input: ParticipantInput): Promise<ParticipantDto> {
    return this.database.transaction(async (transaction) => {
      const requestHash = hashRequest({
        aggregateId: input.aggregateId,
        expectedVersion: input.expectedVersion,
        organizationId: input.organizationId,
        role: input.role,
      });
      const scope = `collaboration.participant.add:${input.aggregateId}`;
      const replay = await readIdempotency<ParticipantDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await transaction.query<AggregateRow>(
        'SELECT id, campaign_id, version FROM collaborations WHERE id = $1 FOR UPDATE',
        [input.aggregateId],
      );
      const current = collaboration.rows[0];
      if (!current) throw notFound('Collaboration');
      const campaignId = current.campaign_id;
      if (!campaignId)
        throw new DomainError({
          code: 'COLLABORATION_OWNER_UNRESOLVED',
          title: '合作尚未关联项目，不能设置参与方',
          status: 409,
        });
      const campaign = await transaction.query<AggregateRow>(
        'SELECT id, owner_organization_id, version FROM campaigns WHERE id = $1',
        [campaignId],
      );
      requireOwner(campaign.rows[0]?.owner_organization_id, input.context.organizationId);
      assertExpectedVersion(current.version, input.expectedVersion);
      await assertActiveOrganization(transaction, input.organizationId);
      const inserted = await transaction.query<ParticipantRow>(
        `INSERT INTO collaboration_participants (id, collaboration_id, organization_id, role)
         VALUES ($1, $2, $3, $4::"CollaborationParticipantRole")
         RETURNING id, organization_id, role::text`,
        [randomUUID(), input.aggregateId, input.organizationId, input.role],
      );
      const row = participantRow(inserted.rows[0]);
      const nextVersion = current.version + 1;
      await transaction.query('UPDATE collaborations SET version = $2 WHERE id = $1', [
        input.aggregateId,
        nextVersion,
      ]);
      const response = toDto(row);
      await writeEventAuditAndIdempotency(transaction, {
        eventType: 'collaboration.participant-added',
        aggregateType: 'Collaboration',
        aggregateId: input.aggregateId,
        aggregateVersion: nextVersion,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'collaboration.participant.add',
        metadata: { participantOrganizationId: input.organizationId, role: input.role },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }
}

export { participantRoles };

interface ParticipantInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
  aggregateId: string;
  expectedVersion: number;
  organizationId: string;
  role: ParticipantRole;
}

async function assertActiveOrganization(
  executor: SqlExecutor,
  organizationId: string,
): Promise<void> {
  const result = await executor.query<QueryResultRow>(
    'SELECT id FROM organizations WHERE id = $1 AND status = $2',
    [organizationId, 'ACTIVE'],
  );
  if (!result.rows[0])
    throw new DomainError({
      code: 'PARTICIPANT_ORGANIZATION_INVALID',
      title: '参与组织不存在或不可用',
      status: 409,
    });
}

function requireOwner(
  ownerOrganizationId: string | undefined,
  contextOrganizationId: string,
): void {
  if (ownerOrganizationId !== contextOrganizationId)
    throw new DomainError({
      code: 'CAMPAIGN_PARTICIPANT_ACCESS_DENIED',
      title: '只有项目所属组织可以设置参与方',
      status: 403,
    });
}

function participantRow(row: ParticipantRow | undefined): ParticipantRow {
  if (!row)
    throw new DomainError({
      code: 'PARTICIPANT_WRITE_FAILED',
      title: '无法写入参与方',
      status: 409,
    });
  return row;
}

function toDto(row: ParticipantRow): ParticipantDto {
  return { id: row.id, organizationId: row.organization_id, role: row.role };
}

function notFound(aggregate: string): DomainError {
  return new DomainError({
    code: `${aggregate.toUpperCase()}_NOT_FOUND`,
    title: `${aggregate} 不存在`,
    status: 404,
  });
}
