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
  assertEffectivePeriod,
  assertRelationTransition,
  type DefaultFeeMode,
  type DefaultFeeRule,
  type RelationStatus,
  type RelationshipType,
  validateDefaultFeeRule,
} from './creator-management-relation.policy.js';

interface RelationRow extends QueryResultRow {
  id: string;
  mcn_organization_id: string;
  creator_organization_id: string;
  relationship_type: RelationshipType;
  default_fee_mode: DefaultFeeMode;
  commission_rate_basis_points: number | null;
  fixed_fee_amount_minor: string | null;
  currency: string;
  effective_from: Date;
  effective_to: Date | null;
  status: RelationStatus;
  contract_reference: string | null;
  version: number;
}

interface OrganizationTypeRow extends QueryResultRow {
  type: string;
  status: string;
}

export interface CreatorManagementRelationDto {
  id: string;
  mcnOrganizationId: string;
  creatorOrganizationId: string;
  relationshipType: RelationshipType;
  defaultFeeRule: DefaultFeeRule;
  currency: string;
  effectiveFrom: string;
  effectiveTo?: string;
  status: RelationStatus;
  contractReference?: string;
  version: number;
  quoteInputOnly: true;
}

@Injectable()
export class CreatorManagementRelationsService {
  public constructor(private readonly database: DatabaseService) {}

  public async createDraft(input: {
    actor: RequestActor;
    context: OrganizationContext;
    traceId: string;
    idempotencyKey: string;
    creatorOrganizationId: string;
    relationshipType: RelationshipType;
    defaultFeeRule: DefaultFeeRule;
    currency: string;
    effectiveFrom: Date;
    effectiveTo?: Date;
    contractReference?: string;
  }): Promise<CreatorManagementRelationDto> {
    requireMcnContext(input.context);
    validateDefaultFeeRule(input.defaultFeeRule);
    assertEffectivePeriod(input.effectiveFrom, input.effectiveTo);
    const requestHash = hashRequest({
      creatorOrganizationId: input.creatorOrganizationId,
      relationshipType: input.relationshipType,
      defaultFeeRule: input.defaultFeeRule,
      currency: input.currency,
      effectiveFrom: input.effectiveFrom.toISOString(),
      effectiveTo: input.effectiveTo?.toISOString(),
      contractReference: input.contractReference,
    });
    const scope = `mcn-relation.create:${input.context.organizationId}`;
    try {
      return await this.database.transaction(async (transaction) => {
        const replay = await readIdempotency<CreatorManagementRelationDto>(
          transaction,
          scope,
          input.idempotencyKey,
          requestHash,
        );
        if (replay) return replay;
        await assertCreatorOrganization(transaction, input.creatorOrganizationId);
        const inserted = await transaction.query<RelationRow>(
          `INSERT INTO creator_management_relations (
             id, mcn_organization_id, creator_organization_id, relationship_type, default_fee_mode,
             commission_rate_basis_points, fixed_fee_amount_minor, currency, effective_from, effective_to,
             status, contract_reference, created_by_user_id
           ) VALUES ($1, $2, $3, $4::"CreatorManagementRelationshipType", $5::"McnDefaultFeeMode", $6, $7::bigint, $8, $9, $10, 'DRAFT', $11, $12)
           RETURNING id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
             commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
             status::text, contract_reference, version`,
          [
            randomUUID(),
            input.context.organizationId,
            input.creatorOrganizationId,
            input.relationshipType,
            input.defaultFeeRule.mode,
            input.defaultFeeRule.commissionRateBasisPoints ?? null,
            input.defaultFeeRule.fixedFeeAmountMinor ?? null,
            input.currency,
            input.effectiveFrom,
            input.effectiveTo ?? null,
            input.contractReference ?? null,
            input.actor.userId,
          ],
        );
        const relation = relationOrThrow(inserted.rows[0]);
        const response = toDto(relation);
        await writeRelationEvent(
          transaction,
          input,
          relation,
          'mcn.creator-relation.drafted',
          'mcn.creator-relation.create-draft',
          { defaultFeeRule: input.defaultFeeRule },
          scope,
          requestHash,
          response,
        );
        return response;
      });
    } catch (error) {
      throw mapRelationConstraint(error);
    }
  }

  public async activate(input: RelationActionInput): Promise<CreatorManagementRelationDto> {
    return this.activateDraft(input);
  }

  public async suspend(input: RelationActionInput): Promise<CreatorManagementRelationDto> {
    return this.suspendActive(input);
  }

  public async terminate(input: RelationActionInput): Promise<CreatorManagementRelationDto> {
    return this.terminateRelation(input);
  }

  public async reviseDefaultFeeRule(
    input: RelationActionInput & { defaultFeeRule: DefaultFeeRule },
  ): Promise<CreatorManagementRelationDto> {
    requireMcnContext(input.context);
    validateDefaultFeeRule(input.defaultFeeRule);
    const requestHash = hashRequest({
      relationId: input.relationId,
      expectedVersion: input.expectedVersion,
      defaultFeeRule: input.defaultFeeRule,
    });
    const scope = `mcn-relation.revise-default-fee-rule:${input.relationId}`;
    return this.database.transaction(async (transaction) => {
      const replay = await readIdempotency<CreatorManagementRelationDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const current = await relationForUpdate(
        transaction,
        input.relationId,
        input.context.organizationId,
      );
      assertExpectedVersion(current.version, input.expectedVersion);
      if (current.status !== 'DRAFT') {
        throw new DomainError({
          code: 'MCN_RELATION_FEE_RULE_LOCKED',
          title: '仅草稿关系可以修改默认收费规则',
          status: 409,
        });
      }
      const updated = await transaction.query<RelationRow>(
        `UPDATE creator_management_relations
         SET default_fee_mode = $2::"McnDefaultFeeMode", commission_rate_basis_points = $3,
             fixed_fee_amount_minor = $4::bigint, version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
           commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
           status::text, contract_reference, version`,
        [
          current.id,
          input.defaultFeeRule.mode,
          input.defaultFeeRule.commissionRateBasisPoints ?? null,
          input.defaultFeeRule.fixedFeeAmountMinor ?? null,
        ],
      );
      const relation = relationOrThrow(updated.rows[0]);
      const response = toDto(relation);
      await writeRelationEvent(
        transaction,
        input,
        relation,
        'mcn.creator-relation.default-fee-rule-revised',
        'mcn.creator-relation.revise-default-fee-rule',
        { defaultFeeRule: input.defaultFeeRule },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async listForMcn(mcnOrganizationId: string): Promise<CreatorManagementRelationDto[]> {
    const result = await this.database.query<RelationRow>(
      `SELECT id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
         commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
         status::text, contract_reference, version
       FROM creator_management_relations WHERE mcn_organization_id = $1 ORDER BY created_at DESC`,
      [mcnOrganizationId],
    );
    return result.rows.map(toDto);
  }

  // Phase 3 calls this inside collaboration acceptance before freezing CommercialVersion.
  public async findActiveEffectiveAt(
    relationId: string,
    acceptedAt: Date,
  ): Promise<CreatorManagementRelationDto> {
    const result = await this.database.query<RelationRow>(
      `SELECT id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
         commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
         status::text, contract_reference, version
       FROM creator_management_relations
       WHERE id = $1 AND status = 'ACTIVE' AND effective_from <= $2
         AND (effective_to IS NULL OR effective_to > $2)`,
      [relationId, acceptedAt],
    );
    const relation = result.rows[0];
    if (!relation) {
      throw new DomainError({
        code: 'MCN_RELATION_NOT_ACTIVE_EFFECTIVE',
        title: 'MCN 关系未处于有效状态，需重新生成商业报价',
        status: 409,
      });
    }
    return toDto(relation);
  }

  private async activateDraft(input: RelationActionInput): Promise<CreatorManagementRelationDto> {
    requireMcnContext(input.context);
    const requestHash = hashRequest({
      relationId: input.relationId,
      expectedVersion: input.expectedVersion,
    });
    const scope = `mcn-relation.activate:${input.relationId}`;
    try {
      return await this.database.transaction(async (transaction) => {
        const replay = await readIdempotency<CreatorManagementRelationDto>(
          transaction,
          scope,
          input.idempotencyKey,
          requestHash,
        );
        if (replay) return replay;
        const current = await relationForUpdate(
          transaction,
          input.relationId,
          input.context.organizationId,
        );
        assertExpectedVersion(current.version, input.expectedVersion);
        assertRelationTransition(current.status, 'activate');
        const updated = await transaction.query<RelationRow>(
          `UPDATE creator_management_relations SET status = 'ACTIVE', version = version + 1, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
             commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
             status::text, contract_reference, version`,
          [current.id],
        );
        const relation = relationOrThrow(updated.rows[0]);
        const response = toDto(relation);
        await writeRelationEvent(
          transaction,
          input,
          relation,
          'mcn.creator-relation.activated',
          'mcn.creator-relation.activate',
          {},
          scope,
          requestHash,
          response,
        );
        return response;
      });
    } catch (error) {
      throw mapRelationConstraint(error);
    }
  }

  private async suspendActive(input: RelationActionInput): Promise<CreatorManagementRelationDto> {
    requireMcnContext(input.context);
    const requestHash = hashRequest({
      relationId: input.relationId,
      expectedVersion: input.expectedVersion,
    });
    const scope = `mcn-relation.suspend:${input.relationId}`;
    return this.database.transaction(async (transaction) => {
      const replay = await readIdempotency<CreatorManagementRelationDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const current = await relationForUpdate(
        transaction,
        input.relationId,
        input.context.organizationId,
      );
      assertExpectedVersion(current.version, input.expectedVersion);
      assertRelationTransition(current.status, 'suspend');
      const updated = await transaction.query<RelationRow>(
        `UPDATE creator_management_relations SET status = 'SUSPENDED', version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
           commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
           status::text, contract_reference, version`,
        [current.id],
      );
      const relation = relationOrThrow(updated.rows[0]);
      const response = toDto(relation);
      await writeRelationEvent(
        transaction,
        input,
        relation,
        'mcn.creator-relation.suspended',
        'mcn.creator-relation.suspend',
        {},
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  private async terminateRelation(
    input: RelationActionInput,
  ): Promise<CreatorManagementRelationDto> {
    requireMcnContext(input.context);
    const requestHash = hashRequest({
      relationId: input.relationId,
      expectedVersion: input.expectedVersion,
    });
    const scope = `mcn-relation.terminate:${input.relationId}`;
    return this.database.transaction(async (transaction) => {
      const replay = await readIdempotency<CreatorManagementRelationDto>(
        transaction,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const current = await relationForUpdate(
        transaction,
        input.relationId,
        input.context.organizationId,
      );
      assertExpectedVersion(current.version, input.expectedVersion);
      assertRelationTransition(current.status, 'terminate');
      const updated = await transaction.query<RelationRow>(
        `UPDATE creator_management_relations SET status = 'TERMINATED', version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
           commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
           status::text, contract_reference, version`,
        [current.id],
      );
      const relation = relationOrThrow(updated.rows[0]);
      const response = toDto(relation);
      await writeRelationEvent(
        transaction,
        input,
        relation,
        'mcn.creator-relation.terminated',
        'mcn.creator-relation.terminate',
        {},
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }
}

interface RelationActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
  relationId: string;
  expectedVersion: number;
}

async function relationForUpdate(
  executor: SqlExecutor,
  relationId: string,
  mcnOrganizationId: string,
): Promise<RelationRow> {
  const found = await executor.query<RelationRow>(
    `SELECT id, mcn_organization_id, creator_organization_id, relationship_type::text, default_fee_mode::text,
       commission_rate_basis_points, fixed_fee_amount_minor::text, currency, effective_from, effective_to,
       status::text, contract_reference, version
     FROM creator_management_relations WHERE id = $1 FOR UPDATE`,
    [relationId],
  );
  const relation = found.rows[0];
  if (!relation)
    throw new DomainError({
      code: 'MCN_RELATION_NOT_FOUND',
      title: 'MCN 达人关系不存在',
      status: 404,
    });
  if (relation.mcn_organization_id !== mcnOrganizationId)
    throw new DomainError({
      code: 'MCN_RELATION_ACCESS_DENIED',
      title: '无权管理该 MCN 达人关系',
      status: 403,
    });
  return relation;
}

async function assertCreatorOrganization(
  executor: SqlExecutor,
  organizationId: string,
): Promise<void> {
  const result = await executor.query<OrganizationTypeRow>(
    'SELECT type::text, status::text FROM organizations WHERE id = $1',
    [organizationId],
  );
  const organization = result.rows[0];
  if (!organization || organization.type !== 'CREATOR' || organization.status !== 'ACTIVE') {
    throw new DomainError({
      code: 'CREATOR_ORGANIZATION_INVALID',
      title: '达人组织不存在、类型错误或不可用',
      status: 409,
    });
  }
}

async function writeRelationEvent(
  executor: SqlExecutor,
  input:
    | RelationActionInput
    | {
        actor: RequestActor;
        context: OrganizationContext;
        traceId: string;
        idempotencyKey: string;
      },
  relation: RelationRow,
  eventType: string,
  action: string,
  metadata: object,
  scope: string,
  requestHash: string,
  response: CreatorManagementRelationDto,
): Promise<void> {
  await writeEventAuditAndIdempotency(executor, {
    eventType,
    aggregateType: 'CreatorManagementRelation',
    aggregateId: relation.id,
    aggregateVersion: relation.version,
    actorUserId: input.actor.userId,
    organizationId: input.context.organizationId,
    traceId: input.traceId,
    action,
    metadata: { ...metadata, status: relation.status, quoteInputOnly: true },
    scope,
    idempotencyKey: input.idempotencyKey,
    requestHash,
    response,
  });
}

function requireMcnContext(context: OrganizationContext): void {
  if (context.organizationType !== 'MCN') {
    throw new DomainError({
      code: 'MCN_ORGANIZATION_REQUIRED',
      title: '该操作必须在 MCN 组织上下文中完成',
      status: 403,
    });
  }
}

function relationOrThrow(row: RelationRow | undefined): RelationRow {
  if (!row)
    throw new DomainError({
      code: 'MCN_RELATION_WRITE_FAILED',
      title: '无法写入 MCN 达人关系',
      status: 409,
    });
  return row;
}

function toDto(row: RelationRow): CreatorManagementRelationDto {
  return {
    id: row.id,
    mcnOrganizationId: row.mcn_organization_id,
    creatorOrganizationId: row.creator_organization_id,
    relationshipType: row.relationship_type,
    defaultFeeRule: {
      mode: row.default_fee_mode,
      ...(row.commission_rate_basis_points === null
        ? {}
        : { commissionRateBasisPoints: row.commission_rate_basis_points }),
      ...(row.fixed_fee_amount_minor === null
        ? {}
        : { fixedFeeAmountMinor: row.fixed_fee_amount_minor }),
    },
    currency: row.currency,
    effectiveFrom: row.effective_from.toISOString(),
    ...(row.effective_to ? { effectiveTo: row.effective_to.toISOString() } : {}),
    status: row.status,
    ...(row.contract_reference ? { contractReference: row.contract_reference } : {}),
    version: row.version,
    quoteInputOnly: true,
  };
}

function mapRelationConstraint(error: unknown): never {
  if (isPostgresError(error) && error.code === '23P01') {
    throw new DomainError({
      code: 'MCN_RELATION_EFFECTIVE_PERIOD_OVERLAP',
      title: '同类有效 MCN 关系的有效期不能重叠',
      status: 409,
    });
  }
  throw error;
}

function isPostgresError(value: unknown): value is { code: string } {
  return (
    typeof value === 'object' && value !== null && 'code' in value && typeof value.code === 'string'
  );
}
