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
import {
  additionalFundingRequired,
  assertClassifiedNewRequirement,
  assertProposalActionable,
} from './commercial-changes.policy.js';

type ProposalStatus =
  | 'PROPOSED'
  | 'ACCEPTED_PENDING_FUNDING'
  | 'EFFECTIVE'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';
type PriceType = 'BASE' | 'EXTRA' | 'MCN_SERVICE_FEE' | 'MCN_COMMISSION' | 'REVERSAL';

interface CollaborationRow extends QueryResultRow {
  id: string;
  task_id: string;
  creator_organization_id: string;
  status: string;
  version: number;
  owner_organization_id: string;
  currency: string;
}
interface ReviewIssueRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  status: string;
}
interface ProposalRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  source_review_issue_id: string;
  requested_requirements: unknown;
  additional_creator_fee_amount_minor: string;
  additional_mcn_service_fee_amount_minor: string;
  currency: string;
  deadline_extension_hours: number;
  expires_at: Date;
  status: ProposalStatus;
  version: number;
  effective_commercial_version_id: string | null;
  created_at: Date;
  decided_at: Date | null;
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
interface VersionRow extends QueryResultRow {
  id: string;
  version: number;
  hash: string;
  snapshot: unknown;
  created_at: Date;
}
interface PriceRow extends QueryResultRow {
  id: string;
  commercial_version_id: string;
  type: PriceType;
  payer_organization_id: string;
  beneficiary_organization_id: string;
  amount_minor: string;
  currency: string;
  calculation_mode: string;
  calculation_base_amount_minor: string | null;
  rate_basis_points: number | null;
  visibility_scope: string;
  source_price_item_id: string | null;
  created_at: Date;
}

interface ActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
}

export interface ChangeProposalDto {
  id: string;
  collaborationId: string;
  sourceReviewIssueId: string;
  requestedRequirements: { title: string; detail: string };
  additionalCreatorFee: MoneyDto;
  additionalMcnServiceFee: MoneyDto | null;
  additionalFundingRequired: MoneyDto;
  deadlineExtensionHours: number;
  expiresAt: string;
  status: ProposalStatus;
  version: number;
  effectiveCommercialVersionId: string | null;
  decidedAt: string | null;
}
interface MoneyDto {
  amountMinor: string;
  currency: string;
}
export interface CommercialHistoryDto {
  collaborationId: string;
  currentCommercialVersionId: string;
  versions: Array<{
    id: string;
    version: number;
    hash: string;
    createdAt: string;
    priceItems: PriceItemDto[];
  }>;
  changeProposals: ChangeProposalDto[];
}
interface PriceItemDto {
  id: string;
  type: PriceType;
  payerOrganizationId: string;
  beneficiaryOrganizationId: string;
  amountMinor: string;
  currency: string;
  calculationMode: string;
  calculationBaseAmountMinor: string | null;
  rateBasisPoints: number | null;
  visibilityScope: string;
  sourcePriceItemId: string | null;
}

@Injectable()
export class CommercialChangesService {
  public constructor(private readonly database: DatabaseService) {}

  public async createProposal(
    input: ActionInput & {
      collaborationId: string;
      sourceReviewIssueId: string;
      expectedVersion: number;
      title: string;
      detail: string;
      additionalCreatorFeeAmountMinor: string;
      additionalMcnServiceFeeAmountMinor: string;
      deadlineExtensionHours: number;
      expiresAt: Date;
    },
  ): Promise<ChangeProposalDto> {
    const scope = `change-proposal.create:${input.collaborationId}:${input.sourceReviewIssueId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      sourceReviewIssueId: input.sourceReviewIssueId,
      expectedVersion: input.expectedVersion,
      title: input.title,
      detail: input.detail,
      additionalCreatorFeeAmountMinor: input.additionalCreatorFeeAmountMinor,
      additionalMcnServiceFeeAmountMinor: input.additionalMcnServiceFeeAmountMinor,
      deadlineExtensionHours: input.deadlineExtensionHours,
      expiresAt: input.expiresAt.toISOString(),
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ChangeProposalDto>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      if (input.expiresAt <= new Date()) throw conflict('CHANGE_PROPOSAL_EXPIRY_INVALID', '提案有效期必须在未来');
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireBrand(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertCommercialChangeAllowed(collaboration.status);
      const issue = await reviewIssueForUpdate(tx, input.sourceReviewIssueId);
      if (issue.collaboration_id !== collaboration.id) throw conflict('CHANGE_PROPOSAL_SOURCE_MISMATCH', '新增需求不属于当前合作');
      assertClassifiedNewRequirement(issue.status);
      const existing = await tx.query<QueryResultRow>(
        'SELECT 1 FROM change_proposals WHERE source_review_issue_id = $1 FOR UPDATE',
        [issue.id],
      );
      if (existing.rows[0]) throw conflict('CHANGE_PROPOSAL_ALREADY_EXISTS', '该新增需求已经创建商业变更提案');
      const additionalCreator = BigInt(input.additionalCreatorFeeAmountMinor);
      const additionalMcn = BigInt(input.additionalMcnServiceFeeAmountMinor);
      const proposal = await tx.query<ProposalRow>(
        `INSERT INTO change_proposals
          (id, collaboration_id, source_review_issue_id, created_by_user_id, requested_requirements,
           additional_creator_fee_amount_minor, additional_mcn_service_fee_amount_minor, currency,
           deadline_extension_hours, expires_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::bigint,$7::bigint,$8,$9,$10)
         RETURNING id, collaboration_id, source_review_issue_id, requested_requirements,
           additional_creator_fee_amount_minor::text, additional_mcn_service_fee_amount_minor::text,
           currency, deadline_extension_hours, expires_at, status::text, version,
           effective_commercial_version_id, created_at, decided_at`,
        [
          randomUUID(),
          collaboration.id,
          issue.id,
          input.actor.userId,
          JSON.stringify({ title: input.title, detail: input.detail }),
          additionalCreator.toString(),
          additionalMcn.toString(),
          collaboration.currency,
          input.deadlineExtensionHours,
          input.expiresAt,
        ],
      );
      const row = required(proposal.rows[0], 'CHANGE_PROPOSAL_CREATE_FAILED');
      const response = proposalDto(row, additionalCreator + additionalMcn);
      await writeEvent(tx, input, row.id, row.version, 'commercial.change-proposed', 'commercial.change-proposal.create', {
        collaborationId: collaboration.id,
        sourceReviewIssueId: issue.id,
      }, scope, requestHash, response);
      return response;
    });
  }

  public async acceptProposal(
    input: ActionInput & { proposalId: string; expectedVersion: number; expectedCollaborationVersion: number },
  ): Promise<ChangeProposalDto> {
    const scope = `change-proposal.accept:${input.proposalId}`;
    const requestHash = hashRequest({ proposalId: input.proposalId, expectedVersion: input.expectedVersion, expectedCollaborationVersion: input.expectedCollaborationVersion });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ChangeProposalDto>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      const proposal = await proposalForUpdate(tx, input.proposalId);
      const collaboration = await collaborationForUpdate(tx, proposal.collaboration_id);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(proposal.version, input.expectedVersion);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      if (proposal.expires_at <= new Date()) {
        const expired = await expireProposal(tx, proposal);
        const response = proposalDto(expired, 0n);
        await writeEvent(tx, input, expired.id, expired.version, 'commercial.change-expired', 'commercial.change-proposal.accept', { collaborationId: collaboration.id }, scope, requestHash, response);
        return response;
      }
      assertProposalActionable(proposal.status, proposal.expires_at, new Date());
      const requiredAmount = totalAdditional(proposal);
      const available = await availableEscrow(tx, collaboration.task_id);
      if (available < requiredAmount) {
        const pending = await transitionProposal(tx, proposal.id, 'ACCEPTED_PENDING_FUNDING');
        const response = proposalDto(pending, requiredAmount - available);
        await writeEvent(tx, input, pending.id, pending.version, 'commercial.change-accepted-pending-funding', 'commercial.change-proposal.accept', {
          collaborationId: collaboration.id,
          additionalFundingRequiredAmountMinor: (requiredAmount - available).toString(),
        }, scope, requestHash, response);
        return response;
      }
      const effective = await makeProposalEffective(tx, proposal, collaboration);
      const response = proposalDto(effective, 0n);
      await writeEvent(tx, input, effective.id, effective.version, 'commercial.change-effective', 'commercial.change-proposal.accept', {
        collaborationId: collaboration.id,
        commercialVersionId: effective.effective_commercial_version_id,
      }, scope, requestHash, response);
      return response;
    });
  }

  public async rejectProposal(
    input: ActionInput & { proposalId: string; expectedVersion: number; expectedCollaborationVersion: number },
  ): Promise<ChangeProposalDto> {
    const scope = `change-proposal.reject:${input.proposalId}`;
    const requestHash = hashRequest({ proposalId: input.proposalId, expectedVersion: input.expectedVersion, expectedCollaborationVersion: input.expectedCollaborationVersion });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ChangeProposalDto>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      const proposal = await proposalForUpdate(tx, input.proposalId);
      const collaboration = await collaborationForUpdate(tx, proposal.collaboration_id);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(proposal.version, input.expectedVersion);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      if (proposal.expires_at <= new Date()) {
        const expired = await expireProposal(tx, proposal);
        const response = proposalDto(expired, 0n);
        await writeEvent(tx, input, expired.id, expired.version, 'commercial.change-expired', 'commercial.change-proposal.reject', { collaborationId: collaboration.id }, scope, requestHash, response);
        return response;
      }
      assertProposalActionable(proposal.status, proposal.expires_at, new Date());
      const rejected = await transitionProposal(tx, proposal.id, 'REJECTED');
      const response = proposalDto(rejected, 0n);
      await writeEvent(tx, input, rejected.id, rejected.version, 'commercial.change-rejected', 'commercial.change-proposal.reject', { collaborationId: collaboration.id }, scope, requestHash, response);
      return response;
    });
  }

  public async activateProposal(
    input: ActionInput & { proposalId: string; expectedVersion: number; expectedCollaborationVersion: number },
  ): Promise<ChangeProposalDto> {
    const scope = `change-proposal.activate:${input.proposalId}`;
    const requestHash = hashRequest({ proposalId: input.proposalId, expectedVersion: input.expectedVersion, expectedCollaborationVersion: input.expectedCollaborationVersion });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ChangeProposalDto>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      const proposal = await proposalForUpdate(tx, input.proposalId);
      const collaboration = await collaborationForUpdate(tx, proposal.collaboration_id);
      requireBrand(collaboration, input.context);
      assertExpectedVersion(proposal.version, input.expectedVersion);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      if (proposal.expires_at <= new Date()) {
        const expired = await expireProposal(tx, proposal);
        const response = proposalDto(expired, 0n);
        await writeEvent(tx, input, expired.id, expired.version, 'commercial.change-expired', 'commercial.change-proposal.activate', { collaborationId: collaboration.id }, scope, requestHash, response);
        return response;
      }
      if (proposal.status !== 'ACCEPTED_PENDING_FUNDING') throw conflict('CHANGE_PROPOSAL_STATE_CONFLICT', '提案当前不等待追加资金');
      const requiredAmount = totalAdditional(proposal);
      const available = await availableEscrow(tx, collaboration.task_id);
      const missing = additionalFundingRequired({ ...await escrowForUpdate(tx, collaboration.task_id), reservedAmountMinor: await reservedAmount(tx, collaboration.task_id), requiredAmountMinor: requiredAmount });
      if (missing > 0n) throw conflict('ADDITIONAL_FUNDING_REQUIRED', `仍需追加 ${missing.toString()} 分托管资金`);
      if (available < requiredAmount) throw conflict('ADDITIONAL_FUNDING_REQUIRED', '追加资金尚未到账');
      const effective = await makeProposalEffective(tx, proposal, collaboration);
      const response = proposalDto(effective, 0n);
      await writeEvent(tx, input, effective.id, effective.version, 'commercial.change-effective', 'commercial.change-proposal.activate', { collaborationId: collaboration.id, commercialVersionId: effective.effective_commercial_version_id }, scope, requestHash, response);
      return response;
    });
  }

  public async getHistory(input: { collaborationId: string; context: OrganizationContext }): Promise<CommercialHistoryDto> {
    return this.database.transaction(async (tx) => {
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      await requireParticipant(tx, collaboration, input.context);
      const versions = await tx.query<VersionRow>(
        `SELECT cv.id, cv.version, cv.hash, cv.snapshot, cv.created_at
         FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id
         WHERE ca.collaboration_id = $1 ORDER BY cv.version`,
        [collaboration.id],
      );
      if (!versions.rows[0]) throw new DomainError({ code: 'COMMERCIAL_HISTORY_NOT_FOUND', title: '尚未生成商业版本', status: 404 });
      const allPrices = await tx.query<PriceRow>(
        `SELECT id, commercial_version_id, type::text, payer_organization_id, beneficiary_organization_id,
          amount_minor::text, currency, calculation_mode::text, calculation_base_amount_minor::text,
          rate_basis_points, visibility_scope::text, source_price_item_id, created_at
         FROM price_items WHERE commercial_version_id = ANY($1::uuid[]) ORDER BY created_at, id`,
        [versions.rows.map((version) => version.id)],
      );
      const proposals = await tx.query<ProposalRow>(
        `SELECT id, collaboration_id, source_review_issue_id, requested_requirements,
          additional_creator_fee_amount_minor::text, additional_mcn_service_fee_amount_minor::text,
          currency, deadline_extension_hours, expires_at, status::text, version,
          effective_commercial_version_id, created_at, decided_at
         FROM change_proposals WHERE collaboration_id = $1 ORDER BY created_at, id`,
        [collaboration.id],
      );
      return {
        collaborationId: collaboration.id,
        currentCommercialVersionId: versions.rows.at(-1)?.id ?? '',
        versions: versions.rows.map((version) => ({
          id: version.id,
          version: version.version,
          hash: version.hash,
          createdAt: version.created_at.toISOString(),
          priceItems: allPrices.rows
            .filter((price) => price.commercial_version_id === version.id)
            .map(priceDto)
            .filter((price) => priceVisible(collaboration, price, input.context)),
        })),
        changeProposals: proposals.rows.map((proposal) => proposalDto(proposal, 0n)),
      };
    });
  }
}

async function makeProposalEffective(
  tx: SqlExecutor,
  proposal: ProposalRow,
  collaboration: CollaborationRow,
): Promise<ProposalRow> {
  const finalStage = await finalUnacceptedPaymentStage(tx, collaboration.id);
  const previous = await currentCommercialVersionForUpdate(tx, collaboration.id);
  const previousPrices = await pricesForVersion(tx, previous.id);
  const extras = additionalPrices(proposal, collaboration, previousPrices);
  const snapshot = {
    previousCommercialVersionId: previous.id,
    changeProposal: {
      id: proposal.id,
      sourceReviewIssueId: proposal.source_review_issue_id,
      requestedRequirements: proposal.requested_requirements,
      deadlineExtensionHours: proposal.deadline_extension_hours,
      acceptedAt: new Date().toISOString(),
    },
    priceItems: extras.map((price) => ({ ...price, id: undefined })),
  };
  const versionId = randomUUID();
  const hash = sha256(snapshot);
  const inserted = await tx.query<VersionRow>(
    `INSERT INTO commercial_versions (id, commercial_agreement_id, version, hash, snapshot)
     VALUES ($1, (SELECT id FROM commercial_agreements WHERE collaboration_id = $2 FOR UPDATE), $3, $4, $5::jsonb)
     RETURNING id, version, hash, snapshot, created_at`,
    [versionId, collaboration.id, previous.version + 1, hash, JSON.stringify(snapshot)],
  );
  const version = required(inserted.rows[0], 'COMMERCIAL_VERSION_CREATE_FAILED');
  for (const price of extras) {
    const item = await tx.query<PriceRow>(
      `INSERT INTO price_items
       (id, commercial_version_id, type, payer_organization_id, beneficiary_organization_id, amount_minor,
        currency, calculation_mode, calculation_base_amount_minor, rate_basis_points, visibility_scope,
        refundable, earned_condition, refund_policy, source_price_item_id)
       VALUES ($1,$2,$3::"PriceItemType",$4,$5,$6::bigint,$7,$8::"CommercialCalculationMode",$9::bigint,$10,
        $11::"PriceVisibilityScope",true,'PUBLICATION_VERIFIED','FULLY_REFUNDABLE_UNTIL_EARNED',$12)
       RETURNING id, commercial_version_id, type::text, payer_organization_id, beneficiary_organization_id,
        amount_minor::text, currency, calculation_mode::text, calculation_base_amount_minor::text,
        rate_basis_points, visibility_scope::text, source_price_item_id, created_at`,
      [
        randomUUID(), version.id, price.type, price.payerOrganizationId, price.beneficiaryOrganizationId,
        price.amountMinor, price.currency, price.calculationMode, price.calculationBaseAmountMinor,
        price.rateBasisPoints, price.visibilityScope, price.sourcePriceItemId,
      ],
    );
    const saved = required(item.rows[0], 'PRICE_ITEM_CREATE_FAILED');
    const allocationId = randomUUID();
    await tx.query(
      `INSERT INTO fund_allocations (id, collaboration_id, price_item_id, beneficiary_organization_id, type, amount_minor, currency)
       VALUES ($1,$2,$3,$4,$5::"FundAllocationType",$6::bigint,$7)`,
      [allocationId, collaboration.id, saved.id, saved.beneficiary_organization_id, saved.type === 'MCN_SERVICE_FEE' ? 'MCN_SERVICE_FEE' : 'EXTRA', saved.amount_minor, saved.currency],
    );
    if (finalStage) await tx.query(
      `INSERT INTO payment_stage_allocations (id,payment_stage_id,fund_allocation_id,amount_minor) VALUES ($1,$2,$3,$4::bigint)`,
      [randomUUID(), finalStage, allocationId, saved.amount_minor],
    );
  }
  await tx.query(`UPDATE collaborations SET version = version + 1 WHERE id = $1`, [collaboration.id]);
  const result = await tx.query<ProposalRow>(
    `UPDATE change_proposals SET status = 'EFFECTIVE', version = version + 1, decided_at = CURRENT_TIMESTAMP,
      effective_commercial_version_id = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id, collaboration_id, source_review_issue_id, requested_requirements,
      additional_creator_fee_amount_minor::text, additional_mcn_service_fee_amount_minor::text, currency,
      deadline_extension_hours, expires_at, status::text, version, effective_commercial_version_id, created_at, decided_at`,
    [proposal.id, version.id],
  );
  return required(result.rows[0], 'CHANGE_PROPOSAL_EFFECTIVE_FAILED');
}

async function finalUnacceptedPaymentStage(tx: SqlExecutor, collaborationId: string): Promise<string | null> {
  const stages = await tx.query<{ id: string; status: string; sequence: number } & QueryResultRow>(
    `SELECT id,status::text,sequence FROM payment_stages WHERE collaboration_id=$1 ORDER BY sequence FOR UPDATE`,
    [collaborationId],
  );
  if (!stages.rows.length) return null;
  const first = stages.rows[0]; const final = stages.rows[1];
  if (!first || !final || final.sequence !== 2 || !['PENDING','AWAITING_ACCEPTANCE'].includes(final.status) || ['SETTLED','PARTIALLY_SETTLED','BLOCKED'].includes(first.status))
    throw conflict('PAYMENT_STAGE_CHANGE_NOT_ALLOWED', '多阶段合作只能向尚未验收的最后阶段追加商业变更');
  return final.id;
}

function additionalPrices(proposal: ProposalRow, collaboration: CollaborationRow, prior: PriceRow[]): Array<Omit<PriceItemDto, 'id'>> {
  const prices: Array<Omit<PriceItemDto, 'id'>> = [];
  if (BigInt(proposal.additional_creator_fee_amount_minor) > 0n) {
    prices.push({ type: 'EXTRA', payerOrganizationId: collaboration.owner_organization_id, beneficiaryOrganizationId: collaboration.creator_organization_id, amountMinor: proposal.additional_creator_fee_amount_minor, currency: proposal.currency, calculationMode: 'FIXED', calculationBaseAmountMinor: null, rateBasisPoints: null, visibilityScope: 'ALL_PARTIES', sourcePriceItemId: null });
  }
  if (BigInt(proposal.additional_mcn_service_fee_amount_minor) > 0n) {
    const mcn = prior.find((price) => price.type === 'MCN_SERVICE_FEE' || price.type === 'MCN_COMMISSION');
    if (!mcn) throw conflict('CHANGE_PROPOSAL_MCN_NOT_PARTICIPATING', '追加 MCN 服务费需要现有 MCN 商业关系');
    prices.push({ type: 'MCN_SERVICE_FEE', payerOrganizationId: collaboration.owner_organization_id, beneficiaryOrganizationId: mcn.beneficiary_organization_id, amountMinor: proposal.additional_mcn_service_fee_amount_minor, currency: proposal.currency, calculationMode: 'FIXED', calculationBaseAmountMinor: null, rateBasisPoints: null, visibilityScope: 'ALL_PARTIES', sourcePriceItemId: null });
  }
  return prices;
}

async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> {
  const found = await tx.query<CollaborationRow>(
    `SELECT c.id, c.task_id, c.creator_organization_id, c.status::text, c.version,
      campaign.owner_organization_id, task.currency
     FROM collaborations c JOIN campaigns campaign ON campaign.id = c.campaign_id
     JOIN tasks task ON task.id = c.task_id WHERE c.id = $1 FOR UPDATE`, [id],
  );
  return required(found.rows[0], 'COLLABORATION_NOT_FOUND', 404);
}
async function reviewIssueForUpdate(tx: SqlExecutor, id: string): Promise<ReviewIssueRow> {
  const found = await tx.query<ReviewIssueRow>('SELECT id, collaboration_id, status::text FROM review_issues WHERE id = $1 FOR UPDATE', [id]);
  return required(found.rows[0], 'REVIEW_ISSUE_NOT_FOUND', 404);
}
async function proposalForUpdate(tx: SqlExecutor, id: string): Promise<ProposalRow> {
  const found = await tx.query<ProposalRow>(`SELECT id, collaboration_id, source_review_issue_id, requested_requirements, additional_creator_fee_amount_minor::text, additional_mcn_service_fee_amount_minor::text, currency, deadline_extension_hours, expires_at, status::text, version, effective_commercial_version_id, created_at, decided_at FROM change_proposals WHERE id = $1 FOR UPDATE`, [id]);
  return required(found.rows[0], 'CHANGE_PROPOSAL_NOT_FOUND', 404);
}
async function currentCommercialVersionForUpdate(tx: SqlExecutor, collaborationId: string): Promise<VersionRow> {
  const found = await tx.query<VersionRow>(`SELECT cv.id, cv.version, cv.hash, cv.snapshot, cv.created_at FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1 FOR UPDATE`, [collaborationId]);
  return required(found.rows[0], 'COMMERCIAL_VERSION_NOT_FOUND', 409);
}
async function pricesForVersion(tx: SqlExecutor, versionId: string): Promise<PriceRow[]> {
  const result = await tx.query<PriceRow>(`SELECT id, commercial_version_id, type::text, payer_organization_id, beneficiary_organization_id, amount_minor::text, currency, calculation_mode::text, calculation_base_amount_minor::text, rate_basis_points, visibility_scope::text, source_price_item_id, created_at FROM price_items WHERE commercial_version_id = $1 ORDER BY created_at, id`, [versionId]);
  return result.rows;
}
async function escrowForUpdate(tx: SqlExecutor, taskId: string): Promise<{ fundedAmountMinor: bigint; releasedAmountMinor: bigint; refundedAmountMinor: bigint }> {
  const found = await tx.query<EscrowRow>('SELECT funded_amount_minor::text, released_amount_minor::text, refunded_amount_minor::text, currency FROM escrow_balances WHERE task_id = $1 FOR UPDATE', [taskId]);
  const row = required(found.rows[0], 'ESCROW_NOT_FOUND', 409);
  return { fundedAmountMinor: BigInt(row.funded_amount_minor), releasedAmountMinor: BigInt(row.released_amount_minor), refundedAmountMinor: BigInt(row.refunded_amount_minor) };
}
async function reservedAmount(tx: SqlExecutor, taskId: string): Promise<bigint> {
  const result = await tx.query<AmountRow>(`SELECT COALESCE(SUM(fa.amount_minor),0)::text AS amount_minor FROM fund_allocations fa JOIN collaborations c ON c.id = fa.collaboration_id WHERE c.task_id = $1`, [taskId]);
  return BigInt(required(result.rows[0], 'ESCROW_RESERVATION_CALCULATION_FAILED').amount_minor);
}
async function availableEscrow(tx: SqlExecutor, taskId: string): Promise<bigint> {
  const escrow = await escrowForUpdate(tx, taskId);
  const reserved = await reservedAmount(tx, taskId);
  return escrow.fundedAmountMinor - escrow.releasedAmountMinor - escrow.refundedAmountMinor - reserved;
}
async function transitionProposal(tx: SqlExecutor, id: string, status: ProposalStatus): Promise<ProposalRow> {
  const result = await tx.query<ProposalRow>(`UPDATE change_proposals SET status = $2::"ChangeProposalStatus", version = version + 1, decided_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, collaboration_id, source_review_issue_id, requested_requirements, additional_creator_fee_amount_minor::text, additional_mcn_service_fee_amount_minor::text, currency, deadline_extension_hours, expires_at, status::text, version, effective_commercial_version_id, created_at, decided_at`, [id, status]);
  return required(result.rows[0], 'CHANGE_PROPOSAL_TRANSITION_FAILED');
}
async function expireProposal(tx: SqlExecutor, proposal: ProposalRow): Promise<ProposalRow> {
  if (proposal.status === 'EXPIRED') return proposal;
  return transitionProposal(tx, proposal.id, 'EXPIRED');
}
function totalAdditional(proposal: ProposalRow): bigint { return BigInt(proposal.additional_creator_fee_amount_minor) + BigInt(proposal.additional_mcn_service_fee_amount_minor); }
function proposalDto(row: ProposalRow, additionalFunding: bigint): ChangeProposalDto {
  const requested = row.requested_requirements as { title?: unknown; detail?: unknown };
  return { id: row.id, collaborationId: row.collaboration_id, sourceReviewIssueId: row.source_review_issue_id, requestedRequirements: { title: typeof requested.title === 'string' ? requested.title : '', detail: typeof requested.detail === 'string' ? requested.detail : '' }, additionalCreatorFee: { amountMinor: row.additional_creator_fee_amount_minor, currency: row.currency }, additionalMcnServiceFee: BigInt(row.additional_mcn_service_fee_amount_minor) === 0n ? null : { amountMinor: row.additional_mcn_service_fee_amount_minor, currency: row.currency }, additionalFundingRequired: { amountMinor: additionalFunding.toString(), currency: row.currency }, deadlineExtensionHours: row.deadline_extension_hours, expiresAt: row.expires_at.toISOString(), status: row.status, version: row.version, effectiveCommercialVersionId: row.effective_commercial_version_id, decidedAt: row.decided_at?.toISOString() ?? null };
}
function priceDto(row: PriceRow): PriceItemDto { return { id: row.id, type: row.type, payerOrganizationId: row.payer_organization_id, beneficiaryOrganizationId: row.beneficiary_organization_id, amountMinor: row.amount_minor, currency: row.currency, calculationMode: row.calculation_mode, calculationBaseAmountMinor: row.calculation_base_amount_minor, rateBasisPoints: row.rate_basis_points, visibilityScope: row.visibility_scope, sourcePriceItemId: row.source_price_item_id }; }
function priceVisible(collaboration: CollaborationRow, price: PriceItemDto, context: OrganizationContext): boolean {
  if (context.organizationType === 'PLATFORM' || context.organizationId === collaboration.creator_organization_id) return true;
  if (context.organizationId === collaboration.owner_organization_id) return ['ALL_PARTIES', 'MERCHANT_AND_MCN', 'MERCHANT_ONLY'].includes(price.visibilityScope);
  return price.beneficiaryOrganizationId === context.organizationId || ['ALL_PARTIES', 'MCN_AND_CREATOR'].includes(price.visibilityScope);
}
function assertCommercialChangeAllowed(status: string): void { if (!['IN_PROGRESS', 'CONTENT_SUBMITTED', 'REVISION_REQUIRED'].includes(status)) throw conflict('CHANGE_PROPOSAL_COLLABORATION_STATE_CONFLICT', '当前合作不能创建商业变更'); }
function requireBrand(row: CollaborationRow, context: OrganizationContext): void { if (context.organizationType !== 'BRAND' || context.organizationId !== row.owner_organization_id) throw new DomainError({ code: 'CHANGE_PROPOSAL_ACCESS_DENIED', title: '仅合作商家可创建或生效商业变更', status: 403 }); }
function requireCreator(row: CollaborationRow, context: OrganizationContext): void { if (context.organizationType !== 'CREATOR' || context.organizationId !== row.creator_organization_id) throw new DomainError({ code: 'CHANGE_PROPOSAL_ACCESS_DENIED', title: '仅合作达人可决策商业变更', status: 403 }); }
async function requireParticipant(tx: SqlExecutor, row: CollaborationRow, context: OrganizationContext): Promise<void> {
  if (context.organizationId === row.owner_organization_id || context.organizationId === row.creator_organization_id || context.organizationType === 'PLATFORM') return;
  const found = await tx.query<QueryResultRow>('SELECT 1 FROM collaboration_participants WHERE collaboration_id = $1 AND organization_id = $2 LIMIT 1', [row.id, context.organizationId]);
  if (!found.rows[0]) throw new DomainError({ code: 'COLLABORATION_ACCESS_DENIED', title: '无权查看此合作商业历史', status: 403 });
}
async function writeEvent(tx: SqlExecutor, input: ActionInput, aggregateId: string, aggregateVersion: number, eventType: string, action: string, metadata: object, scope: string, requestHash: string, response: object): Promise<void> {
  await writeEventAuditAndIdempotency(tx, { eventType, aggregateType: 'ChangeProposal', aggregateId, aggregateVersion, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action, metadata, scope, idempotencyKey: input.idempotencyKey, requestHash, response });
}
function sha256(value: unknown): string { return `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`; }
function required<T>(value: T | undefined, code: string, status = 409): T { if (!value) throw new DomainError({ code, title: '操作无法完成', status }); return value; }
function conflict(code: string, title: string): DomainError { return new DomainError({ code, title, status: 409 }); }
