import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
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
import { calculateMcnCommission, type PreviewPrice } from './price.policy.js';
import { assertEscrowAvailable, assertMcnRelationActiveEffective } from './commercial.policy.js';
import { splitStageAmount } from '../publications/payment-stages.policy.js';

type PriceType = PreviewPrice['type'];
interface CollaborationRow extends QueryResultRow {
  id: string;
  task_id: string;
  campaign_id: string;
  creator_organization_id: string;
  mcn_relation_id: string | null;
  status: string;
  selection_expires_at: Date | null;
  version: number;
  owner_organization_id: string;
  creator_fee_amount_minor: string;
  currency: string;
}
interface RelationRow extends QueryResultRow {
  id: string;
  mcn_organization_id: string;
  creator_organization_id: string;
  default_fee_mode: 'NONE' | 'PERCENTAGE' | 'FIXED_PER_COLLABORATION';
  commission_rate_basis_points: number | null;
  fixed_fee_amount_minor: string | null;
  currency: string;
  status: string;
  effective_from: Date;
  effective_to: Date | null;
}
interface AgreementRow extends QueryResultRow {
  id: string;
}
interface VersionRow extends QueryResultRow {
  id: string;
  version: number;
  hash: string;
  snapshot: unknown;
}
interface PriceItemRow extends QueryResultRow {
  id: string;
  type: PriceType;
  payer_organization_id: string;
  beneficiary_organization_id: string;
  amount_minor: string;
  currency: string;
  calculation_mode: 'FIXED' | 'PERCENTAGE';
  calculation_base_amount_minor: string | null;
  rate_basis_points: number | null;
  visibility_scope: string;
}
interface RequirementRow extends QueryResultRow {
  id: string;
  type: string;
  title: string;
  detail: string;
  required: boolean;
  sort_order: number;
}
interface EscrowRow extends QueryResultRow {
  funded_amount_minor: string;
  released_amount_minor: string;
  refunded_amount_minor: string;
  currency: string;
}
interface AmountRow extends QueryResultRow {
  amount_minor: string;
}

export interface CommercialPreviewDto {
  collaborationId: string;
  collaborationVersion: number;
  commercialVersionId: string;
  commercialVersion: number;
  commercialHash: string;
  requirementHash: string;
  merchantPayable: MoneyDto;
  creatorReceivable: MoneyDto;
  mcnReceivable: MoneyDto | null;
  priceItems: PriceItemDto[];
  paymentStages: PaymentStagePreviewDto[] | null;
}
export interface AcceptanceDto {
  collaborationId: string;
  status: 'IN_PROGRESS';
  version: number;
  merchantPayable: MoneyDto;
  creatorReceivable: MoneyDto;
  mcnReceivable: MoneyDto | null;
  priceItems: PriceItemDto[];
}
interface MoneyDto {
  amountMinor: string;
  currency: string;
}
interface PaymentStagePreviewDto {
  sequence: 1 | 2;
  type: 'CONTENT_APPROVED' | 'RESULT_ACCEPTED';
  rateBasisPoints: number;
}
interface PriceItemDto {
  id?: string;
  type: PriceType;
  payerOrganizationId: string;
  beneficiaryOrganizationId: string;
  amountMinor: string;
  currency: string;
  calculationMode: 'FIXED' | 'PERCENTAGE';
  calculationBaseAmountMinor?: string;
  rateBasisPoints?: number;
  visibilityScope: string;
}
interface ActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
}

@Injectable()
export class CommercialService {
  public constructor(private readonly database: DatabaseService) {}

  public async createPreview(
    input: ActionInput & {
      collaborationId: string;
      expectedVersion: number;
      mcnRelationId?: string;
      mcnServiceFeeAmountMinor?: string;
      stageOneRateBasisPoints?: number;
    },
  ): Promise<CommercialPreviewDto> {
    const scope = `commercial.preview:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
      mcnRelationId: input.mcnRelationId ?? null,
      mcnServiceFeeAmountMinor: input.mcnServiceFeeAmountMinor ?? null,
      stageOneRateBasisPoints: input.stageOneRateBasisPoints ?? null,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<CommercialPreviewDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireBrandOwner(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertSelectedAndUnexpired(collaboration);
      const relationId = input.mcnRelationId ?? collaboration.mcn_relation_id;
      const relation = relationId
        ? await activeRelationForUpdate(tx, relationId, collaboration.creator_organization_id)
        : null;
      const prices = makePrices(collaboration, relation, input.mcnServiceFeeAmountMinor);
      const agreement = await agreementForUpdateOrCreate(tx, collaboration.id);
      const version = await createCommercialVersion(
        tx,
        agreement.id,
        collaboration,
        relation,
        prices,
        stagesFor(input.stageOneRateBasisPoints),
      );
      await tx.query(
        `UPDATE collaborations SET mcn_relation_id = $2, version = version + 1 WHERE id = $1`,
        [collaboration.id, relation?.id ?? null],
      );
      const next = await collaborationForUpdate(tx, collaboration.id);
      const response = previewDto(
        next,
        version,
        prices,
        await requirementHash(tx, collaboration.task_id),
        input.context,
      );
      await writeActionEvent(
        tx,
        input,
        collaboration.id,
        next.version,
        'commercial.previewed',
        'commercial.preview',
        {
          commercialVersionId: version.id,
          commercialHash: version.hash,
          mcnRelationId: relation?.id ?? null,
          stageOneRateBasisPoints: input.stageOneRateBasisPoints ?? null,
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async getPreview(input: {
    collaborationId: string;
    context: OrganizationContext;
  }): Promise<CommercialPreviewDto> {
    return this.database.transaction(async (tx) => {
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      await requireParticipant(tx, collaboration, input.context);
      const found = await tx.query<VersionRow>(
        `SELECT cv.id, cv.version, cv.hash, cv.snapshot FROM commercial_agreements ca
         JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id
         WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1`,
        [collaboration.id],
      );
      const version = found.rows[0];
      if (!version)
        throw new DomainError({
          code: 'COMMERCIAL_PREVIEW_NOT_FOUND',
          title: '尚未生成商业预览',
          status: 404,
        });
      const prices = await priceItems(tx, version.id);
      return previewDto(
        collaboration,
        version,
        prices,
        await requirementHash(tx, collaboration.task_id),
        input.context,
      );
    });
  }

  public async accept(
    input: ActionInput & {
      collaborationId: string;
      expectedVersion: number;
      acceptedRequirementHash: string;
      acceptedCommercialVersionId: string;
      acceptedCommercialHash: string;
    },
  ): Promise<AcceptanceDto> {
    const scope = `collaboration.accept:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
      acceptedRequirementHash: input.acceptedRequirementHash,
      acceptedCommercialVersionId: input.acceptedCommercialVersionId,
      acceptedCommercialHash: input.acceptedCommercialHash,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<AcceptanceDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertSelectedAndUnexpired(collaboration);
      const actualRequirementHash = await requirementHash(tx, collaboration.task_id);
      if (actualRequirementHash !== input.acceptedRequirementHash)
        throw conflict('REQUIREMENT_SNAPSHOT_STALE', '需求已变化，请重新确认');
      const version = await acceptedCurrentVersion(
        tx,
        collaboration.id,
        input.acceptedCommercialVersionId,
        input.acceptedCommercialHash,
      );
      const relation = collaboration.mcn_relation_id
        ? await activeRelationForUpdate(
            tx,
            collaboration.mcn_relation_id,
            collaboration.creator_organization_id,
          )
        : null;
      const prices = await priceItems(tx, version.id);
      validateCommercialSnapshot(version.snapshot, collaboration, relation, prices);
      const escrow = await escrowForUpdate(tx, collaboration.task_id);
      const merchantPayable = sumPayable(prices, collaboration.owner_organization_id);
      const reserved = await reservedAmount(tx, collaboration.task_id);
      if (escrow.currency !== collaboration.currency) {
        throw conflict('ESCROW_INSUFFICIENT', '托管资金不足以接受该合作');
      }
      assertEscrowAvailable({
        fundedAmountMinor: BigInt(escrow.funded_amount_minor),
        releasedAmountMinor: BigInt(escrow.released_amount_minor),
        refundedAmountMinor: BigInt(escrow.refunded_amount_minor),
        reservedAmountMinor: reserved,
        requiredAmountMinor: merchantPayable,
      });
      await insertRequirementSnapshot(
        tx,
        collaboration.id,
        actualRequirementHash,
        collaboration.task_id,
      );
      const allocations = await insertFundAllocations(tx, collaboration.id, prices);
      await insertPaymentStages(tx, collaboration.id, version, allocations);
      await tx.query(
        `UPDATE collaborations SET status = 'IN_PROGRESS', version = version + 1 WHERE id = $1`,
        [collaboration.id],
      );
      const next = await collaborationForUpdate(tx, collaboration.id);
      const response = acceptanceDto(next, prices);
      await writeActionEvent(
        tx,
        input,
        next.id,
        next.version,
        'collaboration.accepted',
        'collaboration.accept',
        {
          requirementHash: actualRequirementHash,
          commercialVersionId: version.id,
          commercialHash: version.hash,
          mcnRelationId: relation?.id ?? null,
          merchantPayable: merchantPayable.toString(),
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }
}

const collaborationColumns =
  'c.id, c.task_id, c.campaign_id, c.creator_organization_id, c.mcn_relation_id, c.status::text, c.selection_expires_at, c.version, campaign.owner_organization_id, t.creator_fee_amount_minor::text, t.currency';
async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> {
  const found = await tx.query<CollaborationRow>(
    `SELECT ${collaborationColumns} FROM collaborations c JOIN campaigns campaign ON campaign.id = c.campaign_id JOIN tasks t ON t.id = c.task_id WHERE c.id = $1 FOR UPDATE`,
    [id],
  );
  return required(found.rows[0], 'COLLABORATION_NOT_FOUND', 404);
}
async function activeRelationForUpdate(
  tx: SqlExecutor,
  id: string,
  creatorOrganizationId: string,
): Promise<RelationRow> {
  const found = await tx.query<RelationRow>(
    `SELECT id, mcn_organization_id, creator_organization_id, default_fee_mode::text, commission_rate_basis_points, fixed_fee_amount_minor::text, currency, status::text, effective_from, effective_to FROM creator_management_relations WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const relation = required(found.rows[0], 'MCN_RELATION_NOT_FOUND', 404);
  if (relation.creator_organization_id !== creatorOrganizationId) {
    throw conflict('MCN_RELATION_NOT_ACTIVE_EFFECTIVE', 'MCN 关系未处于有效期，必须重新报价');
  }
  assertMcnRelationActiveEffective(
    {
      status: relation.status,
      effectiveFrom: relation.effective_from,
      effectiveTo: relation.effective_to,
    },
    new Date(),
  );
  return relation;
}
async function agreementForUpdateOrCreate(
  tx: SqlExecutor,
  collaborationId: string,
): Promise<AgreementRow> {
  await tx.query(
    'INSERT INTO commercial_agreements (id, collaboration_id) VALUES ($1, $2) ON CONFLICT (collaboration_id) DO NOTHING',
    [randomUUID(), collaborationId],
  );
  const found = await tx.query<AgreementRow>(
    'SELECT id FROM commercial_agreements WHERE collaboration_id = $1 FOR UPDATE',
    [collaborationId],
  );
  return required(found.rows[0], 'COMMERCIAL_AGREEMENT_CREATE_FAILED');
}
async function createCommercialVersion(
  tx: SqlExecutor,
  agreementId: string,
  collaboration: CollaborationRow,
  relation: RelationRow | null,
  prices: PriceItemDto[],
  paymentStages: PaymentStagePreviewDto[] | null,
): Promise<VersionRow> {
  const numberResult = await tx.query<{ next_version: number } & QueryResultRow>(
    'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM commercial_versions WHERE commercial_agreement_id = $1',
    [agreementId],
  );
  const versionNumber = required(
    numberResult.rows[0],
    'COMMERCIAL_VERSION_CREATE_FAILED',
  ).next_version;
  const snapshot = {
    schemaVersion: 1,
    collaborationId: collaboration.id,
    taskId: collaboration.task_id,
    currency: collaboration.currency,
    creatorFeeAmountMinor: collaboration.creator_fee_amount_minor,
    mcnRelation: relation
      ? {
          id: relation.id,
          mcnOrganizationId: relation.mcn_organization_id,
          mode: relation.default_fee_mode,
          rateBasisPoints: relation.commission_rate_basis_points,
          fixedFeeAmountMinor: relation.fixed_fee_amount_minor,
          effectiveFrom: relation.effective_from.toISOString(),
          effectiveTo: relation.effective_to?.toISOString() ?? null,
        }
      : null,
    priceItems: prices.map((item) => ({ ...item })),
    paymentStages,
  };
  const hash = sha256(snapshot);
  const inserted = await tx.query<VersionRow>(
    'INSERT INTO commercial_versions (id, commercial_agreement_id, version, hash, snapshot) VALUES ($1, $2, $3, $4, $5) RETURNING id, version, hash, snapshot',
    [randomUUID(), agreementId, versionNumber, hash, snapshot],
  );
  const version = required(inserted.rows[0], 'COMMERCIAL_VERSION_CREATE_FAILED');
  for (const item of prices)
    await tx.query(
      `INSERT INTO price_items (id, commercial_version_id, type, payer_organization_id, beneficiary_organization_id, amount_minor, currency, calculation_mode, calculation_base_amount_minor, rate_basis_points, visibility_scope, refundable, earned_condition, refund_policy) VALUES ($1,$2,$3::"PriceItemType",$4,$5,$6::BIGINT,$7,$8::"CommercialCalculationMode",$9::BIGINT,$10,$11::"PriceVisibilityScope",true,'RESULT_ACCEPTED','FULLY_REFUNDABLE_UNTIL_EARNED')`,
      [
        randomUUID(),
        version.id,
        item.type,
        item.payerOrganizationId,
        item.beneficiaryOrganizationId,
        item.amountMinor,
        item.currency,
        item.calculationMode,
        item.calculationBaseAmountMinor ?? null,
        item.rateBasisPoints ?? null,
        item.visibilityScope,
      ],
    );
  return version;
}
function makePrices(
  collaboration: CollaborationRow,
  relation: RelationRow | null,
  serviceFee: string | undefined,
): PriceItemDto[] {
  if (serviceFee !== undefined && !/^[1-9][0-9]*$/.test(serviceFee))
    throw new DomainError({
      code: 'VALIDATION_ERROR',
      title: 'mcnServiceFeeAmountMinor 必须为正整数分字符串',
      status: 400,
    });
  if (relation && relation.currency !== collaboration.currency)
    throw conflict('MCN_RELATION_CURRENCY_MISMATCH', 'MCN 关系币种与任务币种不一致');
  const calculated: PreviewPrice[] = relation
    ? calculateMcnCommission({
        creatorFeeAmountMinor: BigInt(collaboration.creator_fee_amount_minor),
        merchantOrganizationId: collaboration.owner_organization_id,
        creatorOrganizationId: collaboration.creator_organization_id,
        mcnOrganizationId: relation.mcn_organization_id,
        mode: relation.default_fee_mode,
        rateBasisPoints: relation.commission_rate_basis_points,
        fixedFeeAmountMinor:
          relation.fixed_fee_amount_minor === null ? null : BigInt(relation.fixed_fee_amount_minor),
      })
    : [
        {
          type: 'BASE' as const,
          amountMinor: BigInt(collaboration.creator_fee_amount_minor),
          payerOrganizationId: collaboration.owner_organization_id,
          beneficiaryOrganizationId: collaboration.creator_organization_id,
          calculationMode: 'FIXED' as const,
        },
      ];
  const prices: PriceItemDto[] = calculated
    .filter((item) => item.amountMinor > 0n)
    .map((item) => toPriceItemDto(item, collaboration.currency));
  if (serviceFee !== undefined) {
    if (!relation)
      throw conflict('MCN_RELATION_REQUIRED_FOR_SERVICE_FEE', 'MCN 服务费必须关联有效的 MCN 关系');
    prices.push({
      type: 'MCN_SERVICE_FEE',
      payerOrganizationId: collaboration.owner_organization_id,
      beneficiaryOrganizationId: relation.mcn_organization_id,
      amountMinor: serviceFee,
      currency: collaboration.currency,
      calculationMode: 'FIXED',
      visibilityScope: 'ALL_PARTIES',
    });
  }
  return prices;
}
function toPriceItemDto(item: PreviewPrice, currency: string): PriceItemDto {
  return {
    type: item.type,
    payerOrganizationId: item.payerOrganizationId,
    beneficiaryOrganizationId: item.beneficiaryOrganizationId,
    amountMinor: item.amountMinor.toString(),
    currency,
    calculationMode: item.calculationMode,
    ...(item.calculationBaseAmountMinor === undefined
      ? {}
      : { calculationBaseAmountMinor: item.calculationBaseAmountMinor.toString() }),
    ...(item.rateBasisPoints === undefined ? {} : { rateBasisPoints: item.rateBasisPoints }),
    visibilityScope: item.type === 'MCN_COMMISSION' ? 'MCN_AND_CREATOR' : 'ALL_PARTIES',
  };
}
async function acceptedCurrentVersion(
  tx: SqlExecutor,
  collaborationId: string,
  id: string,
  hash: string,
): Promise<VersionRow> {
  const found = await tx.query<VersionRow>(
    `SELECT cv.id, cv.version, cv.hash, cv.snapshot FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1 FOR UPDATE`,
    [collaborationId],
  );
  const version = required(found.rows[0], 'COMMERCIAL_PREVIEW_NOT_FOUND', 404);
  if (version.id !== id || version.hash !== hash)
    throw conflict('COMMERCIAL_PREVIEW_STALE', '商业预览已变化，请重新确认');
  return version;
}
async function priceItems(tx: SqlExecutor, versionId: string): Promise<PriceItemDto[]> {
  const result = await tx.query<PriceItemRow>(
    `SELECT id, type::text, payer_organization_id, beneficiary_organization_id, amount_minor::text, currency, calculation_mode::text, calculation_base_amount_minor::text, rate_basis_points, visibility_scope::text FROM price_items WHERE commercial_version_id = $1 ORDER BY created_at, id`,
    [versionId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    type: row.type,
    payerOrganizationId: row.payer_organization_id,
    beneficiaryOrganizationId: row.beneficiary_organization_id,
    amountMinor: row.amount_minor,
    currency: row.currency,
    calculationMode: row.calculation_mode,
    ...(row.calculation_base_amount_minor === null
      ? {}
      : { calculationBaseAmountMinor: row.calculation_base_amount_minor }),
    ...(row.rate_basis_points === null ? {} : { rateBasisPoints: row.rate_basis_points }),
    visibilityScope: row.visibility_scope,
  }));
}
async function requirementHash(tx: SqlExecutor, taskId: string): Promise<string> {
  const rows = await tx.query<RequirementRow>(
    'SELECT id, type::text, title, detail, required, sort_order FROM task_requirements WHERE task_id = $1 ORDER BY sort_order, id',
    [taskId],
  );
  return sha256(
    rows.rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      detail: row.detail,
      required: row.required,
      sortOrder: row.sort_order,
    })),
  );
}
async function insertRequirementSnapshot(
  tx: SqlExecutor,
  collaborationId: string,
  hash: string,
  taskId: string,
): Promise<void> {
  const rows = await tx.query<RequirementRow>(
    'SELECT id, type::text, title, detail, required, sort_order FROM task_requirements WHERE task_id = $1 ORDER BY sort_order, id',
    [taskId],
  );
  await tx.query(
    'INSERT INTO requirement_snapshots (id, collaboration_id, hash, snapshot) VALUES ($1,$2,$3,$4)',
    [
      randomUUID(),
      collaborationId,
      hash,
      JSON.stringify(
        rows.rows.map((row) => ({
          id: row.id,
          type: row.type,
          title: row.title,
          detail: row.detail,
          required: row.required,
          sortOrder: row.sort_order,
        })),
      ),
    ],
  );
}
async function escrowForUpdate(tx: SqlExecutor, taskId: string): Promise<EscrowRow> {
  const found = await tx.query<EscrowRow>(
    'SELECT funded_amount_minor::text, released_amount_minor::text, refunded_amount_minor::text, currency FROM escrow_balances WHERE task_id = $1 FOR UPDATE',
    [taskId],
  );
  return required(found.rows[0], 'ESCROW_NOT_FOUND', 409);
}
async function reservedAmount(tx: SqlExecutor, taskId: string): Promise<bigint> {
  const result = await tx.query<AmountRow>(
    `SELECT COALESCE(SUM(fa.amount_minor),0)::text AS amount_minor FROM fund_allocations fa JOIN collaborations c ON c.id = fa.collaboration_id WHERE c.task_id = $1`,
    [taskId],
  );
  return BigInt(required(result.rows[0], 'ESCROW_RESERVATION_CALCULATION_FAILED').amount_minor);
}
async function insertFundAllocations(
  tx: SqlExecutor,
  collaborationId: string,
  prices: PriceItemDto[],
): Promise<Array<{ id: string; amountMinor: string }>> {
  const allocations: Array<{ id: string; amountMinor: string }> = [];
  for (const item of prices) {
    if (!item.id)
      throw new DomainError({
        code: 'COMMERCIAL_PRICE_ITEM_ID_MISSING',
        title: '商业价格项不完整',
        status: 500,
      });
    const type = item.type === 'BASE' ? 'CREATOR_EARNING' : item.type;
    const allocationId = randomUUID();
    await tx.query(
      `INSERT INTO fund_allocations (id, collaboration_id, price_item_id, beneficiary_organization_id, type, amount_minor, currency) VALUES ($1,$2,$3,$4,$5::"FundAllocationType",$6::BIGINT,$7)`,
      [
        allocationId,
        collaborationId,
        item.id,
        item.beneficiaryOrganizationId,
        type,
        item.amountMinor,
        item.currency,
      ],
    );
    allocations.push({ id: allocationId, amountMinor: item.amountMinor });
  }
  return allocations;
}

function stagesFor(stageOneRateBasisPoints: number | undefined): PaymentStagePreviewDto[] | null {
  if (stageOneRateBasisPoints === undefined) return null;
  return [
    { sequence: 1, type: 'CONTENT_APPROVED', rateBasisPoints: stageOneRateBasisPoints },
    { sequence: 2, type: 'RESULT_ACCEPTED', rateBasisPoints: 10_000 - stageOneRateBasisPoints },
  ];
}

function stagesFromSnapshot(snapshot: unknown): PaymentStagePreviewDto[] | null {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const value = (snapshot as { paymentStages?: unknown }).paymentStages;
  if (!Array.isArray(value) || value.length !== 2) return null;
  const stages = value.map((stage) => {
    if (!stage || typeof stage !== 'object') return null;
    const row = stage as { sequence?: unknown; type?: unknown; rateBasisPoints?: unknown };
    if ((row.sequence !== 1 && row.sequence !== 2) ||
        (row.type !== 'CONTENT_APPROVED' && row.type !== 'RESULT_ACCEPTED') ||
        typeof row.rateBasisPoints !== 'number' || !Number.isInteger(row.rateBasisPoints) ||
        row.rateBasisPoints < 1 || row.rateBasisPoints > 9999) return null;
    return { sequence: row.sequence, type: row.type, rateBasisPoints: row.rateBasisPoints } as PaymentStagePreviewDto;
  });
  if (stages.some((stage) => stage === null) || stages[0]?.sequence !== 1 || stages[1]?.sequence !== 2 ||
      stages[0]?.type !== 'CONTENT_APPROVED' || stages[1]?.type !== 'RESULT_ACCEPTED' ||
      stages[0].rateBasisPoints + stages[1].rateBasisPoints !== 10_000) return null;
  return stages as PaymentStagePreviewDto[];
}

async function insertPaymentStages(
  tx: SqlExecutor,
  collaborationId: string,
  version: VersionRow,
  allocations: Array<{ id: string; amountMinor: string }>,
): Promise<void> {
  const stages = stagesFromSnapshot(version.snapshot);
  if (!stages) return;
  const firstStage = stages[0];
  if (!firstStage) throw new DomainError({ code: 'PAYMENT_STAGE_PLAN_INVALID', title: '付款阶段计划无效', status: 500 });
  for (const stage of stages) {
    const stageId = randomUUID();
    await tx.query(
      `INSERT INTO payment_stages (id, collaboration_id, commercial_version_id, sequence, type, rate_basis_points, snapshot)
       VALUES ($1,$2,$3,$4,$5::"PaymentStageType",$6,$7::jsonb)`,
      [stageId, collaborationId, version.id, stage.sequence, stage.type, stage.rateBasisPoints,
        JSON.stringify({ schemaVersion: 1, commercialVersionId: version.id, commercialHash: version.hash, ...stage })],
    );
    for (const allocation of allocations) {
      const total = BigInt(allocation.amountMinor);
      const [first, second] = splitStageAmount(total, firstStage.rateBasisPoints);
      const amount = stage.sequence === 1 ? first : second;
      await tx.query(
        `INSERT INTO payment_stage_allocations (id, payment_stage_id, fund_allocation_id, amount_minor)
         VALUES ($1,$2,$3,$4::bigint)`,
        [randomUUID(), stageId, allocation.id, amount.toString()],
      );
    }
  }
}
function previewDto(
  collaboration: CollaborationRow,
  version: VersionRow,
  prices: PriceItemDto[],
  requirement: string,
  context: OrganizationContext,
): CommercialPreviewDto {
  const amounts = amountsFor(collaboration, prices);
  return {
    collaborationId: collaboration.id,
    collaborationVersion: collaboration.version,
    commercialVersionId: version.id,
    commercialVersion: version.version,
    commercialHash: version.hash,
    requirementHash: requirement,
    ...amounts,
    priceItems: visiblePriceItems(collaboration, prices, context),
    paymentStages: stagesFromSnapshot(version.snapshot),
  };
}
function visiblePriceItems(
  collaboration: CollaborationRow,
  prices: PriceItemDto[],
  context: OrganizationContext,
): PriceItemDto[] {
  if (
    context.organizationType === 'PLATFORM' ||
    context.organizationId === collaboration.creator_organization_id
  )
    return prices;
  if (context.organizationId === collaboration.owner_organization_id) {
    return prices.filter(
      (item) =>
        item.visibilityScope === 'ALL_PARTIES' ||
        item.visibilityScope === 'MERCHANT_AND_MCN' ||
        item.visibilityScope === 'MERCHANT_ONLY',
    );
  }
  return prices.filter(
    (item) =>
      item.beneficiaryOrganizationId === context.organizationId ||
      item.visibilityScope === 'ALL_PARTIES' ||
      item.visibilityScope === 'MCN_AND_CREATOR',
  );
}
function acceptanceDto(collaboration: CollaborationRow, prices: PriceItemDto[]): AcceptanceDto {
  return {
    collaborationId: collaboration.id,
    status: 'IN_PROGRESS',
    version: collaboration.version,
    ...amountsFor(collaboration, prices),
    priceItems: prices,
  };
}
function amountsFor(collaboration: CollaborationRow, prices: PriceItemDto[]) {
  const sum = (beneficiary: string) =>
    prices
      .filter((price) => price.beneficiaryOrganizationId === beneficiary)
      .reduce((total, price) => total + BigInt(price.amountMinor), 0n);
  const mcn = prices.find(
    (price) => price.type === 'MCN_COMMISSION' || price.type === 'MCN_SERVICE_FEE',
  );
  const currency = collaboration.currency;
  return {
    merchantPayable: {
      amountMinor: sumPayable(prices, collaboration.owner_organization_id).toString(),
      currency,
    },
    creatorReceivable: {
      amountMinor: sum(collaboration.creator_organization_id).toString(),
      currency,
    },
    mcnReceivable: mcn
      ? {
          amountMinor: prices
            .filter((price) => price.type === 'MCN_COMMISSION' || price.type === 'MCN_SERVICE_FEE')
            .reduce((total, price) => total + BigInt(price.amountMinor), 0n)
            .toString(),
          currency,
        }
      : null,
  };
}
function sumPayable(prices: PriceItemDto[], payer: string): bigint {
  return prices
    .filter((price) => price.payerOrganizationId === payer)
    .reduce((total, price) => total + BigInt(price.amountMinor), 0n);
}
function validateCommercialSnapshot(
  snapshot: unknown,
  collaboration: CollaborationRow,
  relation: RelationRow | null,
  prices: PriceItemDto[],
): void {
  if (!snapshot || typeof snapshot !== 'object')
    throw conflict('COMMERCIAL_SNAPSHOT_INVALID', '商业快照无效');
  const data = snapshot as { collaborationId?: string; mcnRelation?: { id?: string } | null };
  if (
    data.collaborationId !== collaboration.id ||
    (data.mcnRelation?.id ?? null) !== (relation?.id ?? null) ||
    prices.length === 0
  )
    throw conflict('COMMERCIAL_SNAPSHOT_INVALID', '商业预览与合作不匹配');
}
function assertSelectedAndUnexpired(row: CollaborationRow): void {
  if (row.status !== 'SELECTED')
    throw conflict('COLLABORATION_NOT_SELECTABLE', '合作不是待接受状态');
  if (!row.selection_expires_at || row.selection_expires_at <= new Date())
    throw conflict('COLLABORATION_SELECTION_EXPIRED', '合作选择已过期');
}
function requireBrandOwner(row: CollaborationRow, context: OrganizationContext): void {
  if (context.organizationType !== 'BRAND' || context.organizationId !== row.owner_organization_id)
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '无权生成此合作的商业预览',
      status: 403,
    });
}
function requireCreator(row: CollaborationRow, context: OrganizationContext): void {
  if (
    context.organizationType !== 'CREATOR' ||
    context.organizationId !== row.creator_organization_id
  )
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '仅被选达人可接受合作',
      status: 403,
    });
}
async function requireParticipant(
  tx: SqlExecutor,
  row: CollaborationRow,
  context: OrganizationContext,
): Promise<void> {
  if (
    context.organizationId === row.owner_organization_id ||
    context.organizationId === row.creator_organization_id
  )
    return;
  const result = await tx.query<QueryResultRow>(
    `SELECT 1 FROM collaboration_participants WHERE collaboration_id = $1 AND organization_id = $2
     UNION ALL
     SELECT 1 FROM creator_management_relations WHERE id = $3 AND mcn_organization_id = $2
     LIMIT 1`,
    [row.id, context.organizationId, row.mcn_relation_id],
  );
  if (result.rows[0]) return;
  throw new DomainError({
    code: 'COLLABORATION_ACCESS_DENIED',
    title: '无权查看此合作',
    status: 403,
  });
}
async function writeActionEvent(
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
    aggregateType: 'Collaboration',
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
function sha256(value: unknown): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`;
}
function required<T>(row: T | undefined, code: string, status = 409): T {
  if (!row) throw new DomainError({ code, title: '操作无法完成', status });
  return row;
}
function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
