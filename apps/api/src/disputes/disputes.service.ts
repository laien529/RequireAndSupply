import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import { assertExpectedVersion, hashRequest, readIdempotency, writeEventAuditAndIdempotency } from '../organizations/organizations.service.js';
import { assertDisputeOpenable, assertOpenDispute, deriveBlockedSettlementStatus } from './disputes.policy.js';

interface ActionInput { actor: RequestActor; context: OrganizationContext; traceId: string; idempotencyKey: string }
interface CollaborationRow extends QueryResultRow { id: string; task_id: string; creator_organization_id: string; owner_organization_id: string; status: string; version: number }
interface DisputeRow extends QueryResultRow { id: string; collaboration_id: string; opened_by_user_id: string; opened_by_organization_id: string; reason_code: string; statement: unknown; collaboration_status_before_open: string; status: string; version: number; resolved_at: Date | null; created_at: Date }
interface SettlementRow extends QueryResultRow { id: string; collaboration_id: string; status: string; version: number }
interface LineRow extends QueryResultRow { id: string; settlement_id: string; status: string; version: number }
interface BlockRow extends QueryResultRow { id: string; settlement_line_id: string; blocked_from_status: string }
interface DecisionRow extends QueryResultRow { id: string; dispute_id: string; type: string; rationale: string; facts: unknown; created_at: Date }
interface PriceRow extends QueryResultRow { id: string; commercial_version_id: string; payer_organization_id: string; beneficiary_organization_id: string; amount_minor: string; currency: string; calculation_mode: string; calculation_base_amount_minor: string | null; rate_basis_points: number | null; visibility_scope: string; refundable: boolean; earned_condition: string; refund_policy: string }
interface CommercialVersionRow extends QueryResultRow { id: string; version: number; hash: string; snapshot: unknown }
interface EscrowRow extends QueryResultRow { funded_amount_minor: string; released_amount_minor: string; refunded_amount_minor: string; currency: string }
interface AdjustmentRow extends QueryResultRow { id: string; source_price_item_id: string; reversal_price_item_id: string; payment_stage_id: string | null; amount_minor: string; currency: string; created_at: Date }

export interface DisputeDto { id: string; collaborationId: string; reasonCode: string; status: string; version: number; blockedSettlementLineCount: number; createdAt: string; resolvedAt: string | null }
export interface EvidenceDto { id: string; disputeId: string; type: string; createdAt: string }
export interface ArbitrationDto { id: string; disputeId: string; type: string; disputeStatus: string; version: number; adjustmentAmountMinor?: string }

@Injectable()
export class DisputesService {
  public constructor(private readonly database: DatabaseService) {}

  public async openDispute(input: ActionInput & { collaborationId: string; expectedVersion: number; reasonCode: string; statement: Record<string, unknown> }): Promise<DisputeDto> {
    const scope = `dispute.open:${input.collaborationId}`;
    const requestHash = hashRequest({ collaborationId: input.collaborationId, expectedVersion: input.expectedVersion, reasonCode: input.reasonCode, statement: input.statement });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<DisputeDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      await requireDisputeParticipant(tx, collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion); assertDisputeOpenable(collaboration.status);
      const active = await tx.query<DisputeRow>(`SELECT id, collaboration_id, opened_by_user_id, opened_by_organization_id, reason_code, statement, collaboration_status_before_open::text, status::text, version, resolved_at, created_at FROM disputes WHERE collaboration_id = $1 AND status = 'OPEN' FOR UPDATE`, [collaboration.id]);
      if (active.rows[0]) throw conflict('DISPUTE_ALREADY_OPEN', '该合作已有进行中的争议');
      const inserted = await tx.query<DisputeRow>(`INSERT INTO disputes (id, collaboration_id, opened_by_user_id, opened_by_organization_id, reason_code, statement, collaboration_status_before_open) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::"CollaborationStatus") RETURNING id, collaboration_id, opened_by_user_id, opened_by_organization_id, reason_code, statement, collaboration_status_before_open::text, status::text, version, resolved_at, created_at`, [randomUUID(), collaboration.id, input.actor.userId, input.context.organizationId, input.reasonCode, JSON.stringify(input.statement), collaboration.status]);
      const dispute = required(inserted.rows[0], 'DISPUTE_CREATE_FAILED');
      await tx.query(`UPDATE collaborations SET status = 'DISPUTED', version = version + 1 WHERE id = $1`, [collaboration.id]);
      const blocked = await blockUnfinishedLines(tx, dispute.id, collaboration.id) + await blockUnfinishedPaymentStages(tx, dispute.id, collaboration.id);
      const response = disputeDto(dispute, blocked);
      await event(tx, input, dispute.id, dispute.version, 'dispute.opened', 'dispute.open', { collaborationId: collaboration.id, reasonCode: input.reasonCode, blockedSettlementLineCount: blocked }, scope, requestHash, response);
      return response;
    });
  }

  public async submitEvidence(input: ActionInput & { disputeId: string; type: string; content: Record<string, unknown> }): Promise<EvidenceDto> {
    const scope = `dispute.evidence.submit:${input.disputeId}`;
    const requestHash = hashRequest({ disputeId: input.disputeId, type: input.type, content: input.content });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<EvidenceDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const dispute = await disputeForUpdate(tx, input.disputeId); assertOpenDispute(dispute.status);
      const collaboration = await collaborationForUpdate(tx, dispute.collaboration_id); await requireDisputeParticipant(tx, collaboration, input.context);
      const inserted = await tx.query<{ id: string; dispute_id: string; type: string; created_at: Date } & QueryResultRow>(`INSERT INTO dispute_evidences (id, dispute_id, submitted_by_user_id, submitted_by_organization_id, type, content) VALUES ($1,$2,$3,$4,$5::"DisputeEvidenceType",$6::jsonb) RETURNING id, dispute_id, type::text, created_at`, [randomUUID(), dispute.id, input.actor.userId, input.context.organizationId, input.type, JSON.stringify(input.content)]);
      const row = required(inserted.rows[0], 'DISPUTE_EVIDENCE_CREATE_FAILED'); const response: EvidenceDto = { id: row.id, disputeId: row.dispute_id, type: row.type, createdAt: row.created_at.toISOString() };
      await event(tx, input, dispute.id, dispute.version, 'dispute.evidence-submitted', 'dispute.evidence.submit', { evidenceId: row.id, evidenceType: row.type }, scope, requestHash, response);
      return response;
    });
  }

  public async releaseSettlement(input: ActionInput & { disputeId: string; expectedVersion: number; rationale: string; facts: Record<string, unknown> }): Promise<ArbitrationDto> {
    const scope = `dispute.arbitration.release:${input.disputeId}`;
    const requestHash = hashRequest({ disputeId: input.disputeId, expectedVersion: input.expectedVersion, rationale: input.rationale, facts: input.facts });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ArbitrationDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      requirePlatform(input.context); const dispute = await disputeForUpdate(tx, input.disputeId); assertExpectedVersion(dispute.version, input.expectedVersion); assertOpenDispute(dispute.status);
      const collaboration = await collaborationForUpdate(tx, dispute.collaboration_id);
      const decision = await createDecision(tx, dispute.id, input.actor.userId, 'RELEASE_SETTLEMENT', input.rationale, input.facts);
      await releaseBlockedLines(tx, dispute.id, decision.id);
      await releaseBlockedPaymentStages(tx, dispute.id, decision.id);
      await tx.query(`UPDATE collaborations SET status = $2::"CollaborationStatus", version = version + 1 WHERE id = $1`, [collaboration.id, dispute.collaboration_status_before_open]);
      const updated = await resolveDispute(tx, dispute.id, 'RESOLVED_RELEASED');
      const response: ArbitrationDto = { id: decision.id, disputeId: dispute.id, type: decision.type, disputeStatus: updated.status, version: updated.version };
      await event(tx, input, dispute.id, updated.version, 'dispute.settlement-released', 'dispute.arbitration.release-settlement', { decisionId: decision.id, collaborationId: collaboration.id }, scope, requestHash, response);
      return response;
    });
  }

  public async awardMerchantRefund(input: ActionInput & { disputeId: string; expectedVersion: number; sourcePriceItemId: string; paymentStageId?: string; amountMinor: string; rationale: string; facts: Record<string, unknown> }): Promise<ArbitrationDto> {
    const scope = `dispute.arbitration.merchant-refund:${input.disputeId}`;
    const requestHash = hashRequest({ disputeId: input.disputeId, expectedVersion: input.expectedVersion, sourcePriceItemId: input.sourcePriceItemId, paymentStageId: input.paymentStageId ?? null, amountMinor: input.amountMinor, rationale: input.rationale, facts: input.facts });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ArbitrationDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      requirePlatform(input.context); const dispute = await disputeForUpdate(tx, input.disputeId); assertExpectedVersion(dispute.version, input.expectedVersion); assertOpenDispute(dispute.status);
      const collaboration = await collaborationForUpdate(tx, dispute.collaboration_id);
      const staged = await tx.query<QueryResultRow>(`SELECT id FROM payment_stages WHERE collaboration_id=$1 FOR KEY SHARE`, [collaboration.id]);
      if (Boolean(staged.rows[0]) !== Boolean(input.paymentStageId)) throw conflict('DISPUTE_PAYMENT_STAGE_REQUIRED', '多阶段合作退款必须指定付款阶段，单阶段合作不得指定付款阶段');
      const settlement = input.paymentStageId ? null : await settlementForUpdate(tx, collaboration.id);
      const source = await sourcePriceItemForUpdate(tx, input.sourcePriceItemId, collaboration.id);
      if (source.payer_organization_id !== collaboration.owner_organization_id) throw conflict('DISPUTE_REFUND_PAYER_INVALID', '仲裁退款的来源项目付款方必须是合作商家');
      const previous = await adjustmentsForSourceForUpdate(tx, source.id, input.paymentStageId);
      const requested = BigInt(input.amountMinor); const adjusted = previous.reduce((sum, row) => sum + BigInt(row.amount_minor), 0n);
      if (input.paymentStageId) await assertStageHasNoCompletedPayout(tx, input.paymentStageId);
      const sourceLimit = input.paymentStageId ? await stagedSourceLimit(tx, input.paymentStageId, source.id, collaboration.id) : BigInt(source.amount_minor);
      if (requested <= 0n || adjusted + requested > sourceLimit) throw conflict('DISPUTE_ADJUSTMENT_EXCEEDS_SOURCE', '仲裁调整不能超过来源价格项在该阶段的冻结金额');
      const escrow = await escrowForUpdate(tx, collaboration.task_id);
      const available = BigInt(escrow.funded_amount_minor) - BigInt(escrow.released_amount_minor) - BigInt(escrow.refunded_amount_minor);
      if (escrow.currency !== source.currency || requested > available) throw conflict('ESCROW_REFUND_INSUFFICIENT', '托管可退款资金不足');
      const decision = await createDecision(tx, dispute.id, input.actor.userId, 'MERCHANT_REFUND', input.rationale, input.facts);
      const adjustmentVersion = await createAdjustmentCommercialVersion(tx, collaboration.id, source, decision.id, input.amountMinor);
      const reversalPriceItemId = randomUUID();
      await tx.query(`INSERT INTO price_items (id, commercial_version_id, type, payer_organization_id, beneficiary_organization_id, amount_minor, currency, calculation_mode, calculation_base_amount_minor, rate_basis_points, visibility_scope, refundable, earned_condition, refund_policy, source_price_item_id) VALUES ($1,$2,'REVERSAL',$3,$4,$5::bigint,$6,'DERIVED',$7::bigint,NULL,'ALL_PARTIES',false,'RESULT_ACCEPTED','ARBITRATION_DECIDES',$8)`, [reversalPriceItemId, adjustmentVersion.id, source.beneficiary_organization_id, source.payer_organization_id, input.amountMinor, source.currency, source.amount_minor, source.id]);
      const adjustmentId = randomUUID();
      await tx.query(`INSERT INTO financial_adjustments (id, dispute_id, arbitration_decision_id, type, source_price_item_id, reversal_price_item_id, payer_organization_id, beneficiary_organization_id, amount_minor, currency, payment_stage_id) VALUES ($1,$2,$3,'MERCHANT_REFUND',$4,$5,$6,$7,$8::bigint,$9,$10)`, [adjustmentId, dispute.id, decision.id, source.id, reversalPriceItemId, source.beneficiary_organization_id, source.payer_organization_id, input.amountMinor, source.currency, input.paymentStageId ?? null]);
      await tx.query(`UPDATE escrow_balances SET refunded_amount_minor = refunded_amount_minor + $2::bigint, version = version + 1 WHERE task_id = $1`, [collaboration.task_id, input.amountMinor]);
      await tx.query(`INSERT INTO escrow_ledger_entries (id, task_id, financial_adjustment_id, type, amount_minor, currency) VALUES ($1,$2,$3,'REFUND_DEBIT',$4::bigint,$5)`, [randomUUID(), collaboration.task_id, adjustmentId, input.amountMinor, source.currency]);
      if (settlement) await refreshSettlementStatus(tx, settlement.id);
      const updated = await resolveDispute(tx, dispute.id, 'RESOLVED_REFUNDED');
      const response: ArbitrationDto = { id: decision.id, disputeId: dispute.id, type: decision.type, disputeStatus: updated.status, version: updated.version, adjustmentAmountMinor: input.amountMinor };
      await event(tx, input, dispute.id, updated.version, 'dispute.merchant-refund-awarded', 'dispute.arbitration.award-merchant-refund', { decisionId: decision.id, adjustmentId, sourcePriceItemId: source.id, paymentStageId: input.paymentStageId ?? null, reversalPriceItemId }, scope, requestHash, response);
      return response;
    });
  }

  public async getCase(input: { disputeId: string; context: OrganizationContext }): Promise<Record<string, unknown>> {
    return this.database.transaction(async (tx) => {
      const dispute = await disputeForUpdate(tx, input.disputeId); const collaboration = await collaborationForUpdate(tx, dispute.collaboration_id);
      if (input.context.organizationType !== 'PLATFORM') await requireDisputeParticipant(tx, collaboration, input.context);
      const [evidences, decision, adjustments, blocks] = await Promise.all([
        tx.query<QueryResultRow>(`SELECT id, type::text, content, created_at FROM dispute_evidences WHERE dispute_id = $1 ORDER BY created_at, id`, [dispute.id]),
        tx.query<QueryResultRow>(`SELECT id, type::text, rationale, facts, created_at FROM arbitration_decisions WHERE dispute_id = $1`, [dispute.id]),
        tx.query<AdjustmentRow>(`SELECT id, source_price_item_id, reversal_price_item_id, amount_minor::text, currency, created_at FROM financial_adjustments WHERE dispute_id = $1 ORDER BY created_at, id`, [dispute.id]),
        tx.query<QueryResultRow>(`SELECT b.id, b.settlement_line_id, b.blocked_from_status::text, r.id AS release_id FROM dispute_settlement_blocks b LEFT JOIN dispute_settlement_releases r ON r.dispute_settlement_block_id = b.id WHERE b.dispute_id = $1 ORDER BY b.created_at`, [dispute.id]),
      ]);
      return { dispute: disputeDto(dispute, blocks.rows.length), evidences: evidences.rows.map(dateJson), decision: decision.rows[0] ? dateJson(decision.rows[0]) : null, adjustments: adjustments.rows.map((row) => ({ id: row.id, sourcePriceItemId: row.source_price_item_id, reversalPriceItemId: row.reversal_price_item_id, amountMinor: row.amount_minor, currency: row.currency, createdAt: row.created_at.toISOString() })), blocks: blocks.rows.map(dateJson) };
    });
  }

  public async getOperationalCases(context: OrganizationContext): Promise<Record<string, unknown>[]> {
    requirePlatform(context);
    const result = await this.database.query<QueryResultRow>(`SELECT d.id, d.collaboration_id, d.reason_code, d.status::text, d.version, d.created_at, count(b.id)::int AS blocked_settlement_line_count FROM disputes d LEFT JOIN dispute_settlement_blocks b ON b.dispute_id = d.id GROUP BY d.id ORDER BY (d.status = 'OPEN') DESC, d.created_at DESC LIMIT 200`);
    return result.rows.map(dateJson);
  }

  public async searchTransactions(context: OrganizationContext, query: string): Promise<Record<string, unknown>[]> {
    requirePlatform(context); const like = `%${query}%`;
    const result = await this.database.query<QueryResultRow>(`SELECT 'SETTLEMENT_LINE' AS kind, sl.id, s.collaboration_id, sl.amount_minor::text AS amount_minor, sl.currency, sl.status::text AS status, sl.created_at FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id WHERE sl.id::text ILIKE $1 OR s.id::text ILIKE $1 OR s.collaboration_id::text ILIKE $1 UNION ALL SELECT 'FINANCIAL_ADJUSTMENT' AS kind, fa.id, d.collaboration_id, fa.amount_minor::text AS amount_minor, fa.currency, 'MERCHANT_REFUND' AS status, fa.created_at FROM financial_adjustments fa JOIN disputes d ON d.id = fa.dispute_id WHERE fa.id::text ILIKE $1 OR fa.source_price_item_id::text ILIKE $1 ORDER BY created_at DESC LIMIT 200`, [like]);
    return result.rows.map(dateJson);
  }

  public async getOperationLogs(context: OrganizationContext, targetId?: string): Promise<Record<string, unknown>[]> {
    requirePlatform(context);
    const result = targetId ? await this.database.query<QueryResultRow>(`SELECT id, actor_user_id, organization_id, action, target_type, target_id, metadata, trace_id, occurred_at FROM operation_logs WHERE target_id = $1 ORDER BY occurred_at DESC LIMIT 200`, [targetId]) : await this.database.query<QueryResultRow>(`SELECT id, actor_user_id, organization_id, action, target_type, target_id, metadata, trace_id, occurred_at FROM operation_logs ORDER BY occurred_at DESC LIMIT 200`);
    return result.rows.map(dateJson);
  }
}

async function blockUnfinishedLines(tx: SqlExecutor, disputeId: string, collaborationId: string): Promise<number> { const settlement = await tx.query<SettlementRow>(`SELECT id, collaboration_id, status::text, version FROM settlements WHERE collaboration_id = $1 FOR UPDATE`, [collaborationId]); const row = settlement.rows[0]; if (!row) return 0; const lines = await tx.query<LineRow>(`SELECT id, settlement_id, status::text, version FROM settlement_lines WHERE settlement_id = $1 AND status IN ('PENDING','FAILED') FOR UPDATE`, [row.id]); for (const line of lines.rows) { await tx.query(`INSERT INTO dispute_settlement_blocks (id, dispute_id, settlement_line_id, blocked_from_status) VALUES ($1,$2,$3,$4::"SettlementLineStatus")`, [randomUUID(), disputeId, line.id, line.status]); await tx.query(`UPDATE settlement_lines SET status = 'BLOCKED', version = version + 1 WHERE id = $1`, [line.id]); } await refreshSettlementStatus(tx, row.id); return lines.rows.length; }
async function releaseBlockedLines(tx: SqlExecutor, disputeId: string, decisionId: string): Promise<void> { const blocks = await tx.query<BlockRow>(`SELECT id, settlement_line_id, blocked_from_status::text FROM dispute_settlement_blocks WHERE dispute_id = $1 FOR UPDATE`, [disputeId]); const settlementIds = new Set<string>(); for (const block of blocks.rows) { const line = await tx.query<LineRow>(`SELECT id, settlement_id, status::text, version FROM settlement_lines WHERE id = $1 FOR UPDATE`, [block.settlement_line_id]); const row = required(line.rows[0], 'SETTLEMENT_LINE_NOT_FOUND', 404); if (row.status !== 'BLOCKED') throw conflict('DISPUTE_BLOCK_STATE_CONFLICT', '结算行不再处于争议阻断状态'); await tx.query(`INSERT INTO dispute_settlement_releases (id, dispute_settlement_block_id, arbitration_decision_id) VALUES ($1,$2,$3)`, [randomUUID(), block.id, decisionId]); await tx.query(`UPDATE settlement_lines SET status = $2::"SettlementLineStatus", version = version + 1 WHERE id = $1`, [row.id, block.blocked_from_status]); settlementIds.add(row.settlement_id); } for (const settlementId of settlementIds) await refreshSettlementStatus(tx, settlementId); }
async function refreshSettlementStatus(tx: SqlExecutor, settlementId: string): Promise<void> { const lines = await tx.query<LineRow>(`SELECT id, settlement_id, status::text, version FROM settlement_lines WHERE settlement_id = $1 FOR UPDATE`, [settlementId]); await tx.query(`UPDATE settlements SET status = $2::"SettlementStatus", version = version + 1 WHERE id = $1`, [settlementId, deriveBlockedSettlementStatus(lines.rows.map((line) => line.status))]); }
async function blockUnfinishedPaymentStages(tx: SqlExecutor, disputeId: string, collaborationId: string): Promise<number> {
  const stages = await tx.query<QueryResultRow>(`SELECT id,status::text FROM payment_stages WHERE collaboration_id=$1 AND status IN ('PENDING','AWAITING_ACCEPTANCE','SETTLING','PARTIALLY_SETTLED') FOR UPDATE`, [collaborationId]);
  let blocked = 0;
  for (const stage of stages.rows) {
    const lines = await tx.query<QueryResultRow>(`SELECT pssl.id,pssl.status::text,pssl.payment_stage_settlement_id FROM payment_stage_settlement_lines pssl JOIN payment_stage_settlements pss ON pss.id=pssl.payment_stage_settlement_id WHERE pss.payment_stage_id=$1 AND pssl.status IN ('PENDING','FAILED') FOR UPDATE`, [stage.id]);
    for (const line of lines.rows) {
      await tx.query(`INSERT INTO dispute_payment_stage_settlement_blocks (id,dispute_id,payment_stage_settlement_line_id,blocked_from_status) VALUES ($1,$2,$3,$4::"SettlementLineStatus")`, [randomUUID(),disputeId,line.id,line.status]);
      await tx.query(`UPDATE payment_stage_settlement_lines SET status='BLOCKED',version=version+1 WHERE id=$1`, [line.id]);
      await tx.query(`UPDATE payment_stage_settlements SET status='BLOCKED',version=version+1 WHERE id=$1`, [line.payment_stage_settlement_id]);
      blocked += 1;
    }
    await tx.query(`INSERT INTO dispute_payment_stage_blocks (id,dispute_id,payment_stage_id,blocked_from_status) VALUES ($1,$2,$3,$4::"PaymentStageStatus")`, [randomUUID(),disputeId,stage.id,stage.status]);
    await tx.query(`UPDATE payment_stages SET status='BLOCKED',version=version+1 WHERE id=$1`, [stage.id]);
    blocked += 1;
  }
  return blocked;
}
async function releaseBlockedPaymentStages(tx: SqlExecutor, disputeId: string, decisionId: string): Promise<void> {
  const lineBlocks = await tx.query<QueryResultRow>(`SELECT id,payment_stage_settlement_line_id,blocked_from_status::text FROM dispute_payment_stage_settlement_blocks WHERE dispute_id=$1 FOR UPDATE`, [disputeId]);
  for (const block of lineBlocks.rows) {
    const line = await tx.query<QueryResultRow>(`SELECT id,status::text,payment_stage_settlement_id FROM payment_stage_settlement_lines WHERE id=$1 FOR UPDATE`, [block.payment_stage_settlement_line_id]); const row = required(line.rows[0], 'PAYMENT_STAGE_SETTLEMENT_LINE_NOT_FOUND', 404);
    if (row.status !== 'BLOCKED') throw conflict('DISPUTE_BLOCK_STATE_CONFLICT', '阶段结算行不再处于争议阻断状态');
    await tx.query(`INSERT INTO dispute_payment_stage_settlement_releases (id,dispute_payment_stage_settlement_block_id,arbitration_decision_id) VALUES ($1,$2,$3)`, [randomUUID(),block.id,decisionId]);
    await tx.query(`UPDATE payment_stage_settlement_lines SET status=$2::"SettlementLineStatus",version=version+1 WHERE id=$1`, [row.id,block.blocked_from_status]);
    const lines = await tx.query<QueryResultRow>(`SELECT status::text FROM payment_stage_settlement_lines WHERE payment_stage_settlement_id=$1 FOR UPDATE`, [row.payment_stage_settlement_id]);
    await tx.query(`UPDATE payment_stage_settlements SET status=$2::"SettlementStatus",version=version+1 WHERE id=$1`, [row.payment_stage_settlement_id, deriveBlockedSettlementStatus(lines.rows.map((entry) => entry.status))]);
  }
  const stageBlocks = await tx.query<QueryResultRow>(`SELECT id,payment_stage_id,blocked_from_status::text FROM dispute_payment_stage_blocks WHERE dispute_id=$1 FOR UPDATE`, [disputeId]);
  for (const block of stageBlocks.rows) {
    const stage = await tx.query<QueryResultRow>(`SELECT id,status::text FROM payment_stages WHERE id=$1 FOR UPDATE`, [block.payment_stage_id]); const row = required(stage.rows[0], 'PAYMENT_STAGE_NOT_FOUND', 404);
    if (row.status !== 'BLOCKED') throw conflict('DISPUTE_BLOCK_STATE_CONFLICT', '付款阶段不再处于争议阻断状态');
    await tx.query(`INSERT INTO dispute_payment_stage_releases (id,dispute_payment_stage_block_id,arbitration_decision_id) VALUES ($1,$2,$3)`, [randomUUID(),block.id,decisionId]);
    await tx.query(`UPDATE payment_stages SET status=$2::"PaymentStageStatus",version=version+1 WHERE id=$1`, [row.id,block.blocked_from_status]);
  }
}
async function createDecision(tx: SqlExecutor, disputeId: string, actorUserId: string, type: string, rationale: string, facts: Record<string, unknown>): Promise<DecisionRow> { const result = await tx.query<DecisionRow>(`INSERT INTO arbitration_decisions (id, dispute_id, decided_by_user_id, type, rationale, facts) VALUES ($1,$2,$3,$4::"DisputeDecisionType",$5,$6::jsonb) RETURNING id, dispute_id, type::text, rationale, facts, created_at`, [randomUUID(), disputeId, actorUserId, type, rationale, JSON.stringify(facts)]); return required(result.rows[0], 'ARBITRATION_DECISION_CREATE_FAILED'); }
async function resolveDispute(tx: SqlExecutor, disputeId: string, status: string): Promise<DisputeRow> { const result = await tx.query<DisputeRow>(`UPDATE disputes SET status = $2::"DisputeStatus", version = version + 1, resolved_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id, collaboration_id, opened_by_user_id, opened_by_organization_id, reason_code, statement, collaboration_status_before_open::text, status::text, version, resolved_at, created_at`, [disputeId, status]); return required(result.rows[0], 'DISPUTE_RESOLVE_FAILED'); }
async function createAdjustmentCommercialVersion(tx: SqlExecutor, collaborationId: string, source: PriceRow, decisionId: string, amountMinor: string): Promise<CommercialVersionRow> { const current = await tx.query<CommercialVersionRow>(`SELECT cv.id, cv.version, cv.hash, cv.snapshot FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1 FOR UPDATE`, [collaborationId]); const version = required(current.rows[0], 'COMMERCIAL_VERSION_NOT_FOUND', 409); const snapshot = { schemaVersion: 1, kind: 'DISPUTE_FINANCIAL_ADJUSTMENT', priorCommercialVersion: { id: version.id, version: version.version, hash: version.hash, snapshot: version.snapshot }, arbitrationDecisionId: decisionId, sourcePriceItemId: source.id, adjustmentAmountMinor: amountMinor, currency: source.currency }; const hash = hashRequest(snapshot); const inserted = await tx.query<CommercialVersionRow>(`INSERT INTO commercial_versions (id, commercial_agreement_id, version, hash, snapshot) SELECT $1, ca.id, $2, $3, $4::jsonb FROM commercial_agreements ca WHERE ca.collaboration_id = $5 RETURNING id, version, hash, snapshot`, [randomUUID(), version.version + 1, hash, JSON.stringify(snapshot), collaborationId]); return required(inserted.rows[0], 'DISPUTE_COMMERCIAL_VERSION_CREATE_FAILED'); }
async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> { const result = await tx.query<CollaborationRow>(`SELECT c.id, c.task_id, c.creator_organization_id, c.status::text, c.version, campaign.owner_organization_id FROM collaborations c JOIN campaigns campaign ON campaign.id = c.campaign_id WHERE c.id = $1 FOR UPDATE`, [id]); return required(result.rows[0], 'COLLABORATION_NOT_FOUND', 404); }
async function disputeForUpdate(tx: SqlExecutor, id: string): Promise<DisputeRow> { const result = await tx.query<DisputeRow>(`SELECT id, collaboration_id, opened_by_user_id, opened_by_organization_id, reason_code, statement, collaboration_status_before_open::text, status::text, version, resolved_at, created_at FROM disputes WHERE id = $1 FOR UPDATE`, [id]); return required(result.rows[0], 'DISPUTE_NOT_FOUND', 404); }
async function settlementForUpdate(tx: SqlExecutor, collaborationId: string): Promise<SettlementRow> { const result = await tx.query<SettlementRow>(`SELECT id, collaboration_id, status::text, version FROM settlements WHERE collaboration_id = $1 FOR UPDATE`, [collaborationId]); return required(result.rows[0], 'SETTLEMENT_NOT_FOUND', 409); }
async function sourcePriceItemForUpdate(tx: SqlExecutor, priceItemId: string, collaborationId: string): Promise<PriceRow> { const result = await tx.query<PriceRow>(`SELECT pi.id, pi.commercial_version_id, pi.payer_organization_id, pi.beneficiary_organization_id, pi.amount_minor::text, pi.currency, pi.calculation_mode::text, pi.calculation_base_amount_minor::text, pi.rate_basis_points, pi.visibility_scope::text, pi.refundable, pi.earned_condition::text, pi.refund_policy::text FROM price_items pi JOIN commercial_versions cv ON cv.id = pi.commercial_version_id JOIN commercial_agreements ca ON ca.id = cv.commercial_agreement_id WHERE pi.id = $1 AND ca.collaboration_id = $2 FOR UPDATE`, [priceItemId, collaborationId]); return required(result.rows[0], 'PRICE_ITEM_NOT_FOUND', 404); }
async function adjustmentsForSourceForUpdate(tx: SqlExecutor, sourcePriceItemId: string, paymentStageId?: string): Promise<AdjustmentRow[]> { const result = await tx.query<AdjustmentRow>(`SELECT id, source_price_item_id, reversal_price_item_id, payment_stage_id, amount_minor::text, currency, created_at FROM financial_adjustments WHERE source_price_item_id = $1 AND payment_stage_id IS NOT DISTINCT FROM $2::uuid FOR UPDATE`, [sourcePriceItemId, paymentStageId ?? null]); return result.rows; }
async function stagedSourceLimit(tx: SqlExecutor, paymentStageId: string, priceItemId: string, collaborationId: string): Promise<bigint> { const result = await tx.query<{ amount_minor: string } & QueryResultRow>(`SELECT psa.amount_minor::text FROM payment_stage_allocations psa JOIN payment_stages ps ON ps.id=psa.payment_stage_id JOIN fund_allocations fa ON fa.id=psa.fund_allocation_id WHERE psa.payment_stage_id=$1 AND ps.collaboration_id=$2 AND fa.price_item_id=$3 FOR UPDATE OF psa`, [paymentStageId, collaborationId, priceItemId]); const amount = result.rows.reduce((sum, row) => sum + BigInt(row.amount_minor), 0n); if (amount <= 0n) throw conflict('PAYMENT_STAGE_ALLOCATION_NOT_FOUND', '来源价格项不属于该付款阶段'); return amount; }
async function assertStageHasNoCompletedPayout(tx: SqlExecutor, paymentStageId: string): Promise<void> { const result = await tx.query<QueryResultRow>(`SELECT pssl.id FROM payment_stage_settlement_lines pssl JOIN payment_stage_settlements pss ON pss.id=pssl.payment_stage_settlement_id WHERE pss.payment_stage_id=$1 AND pssl.status='COMPLETED' FOR KEY SHARE`, [paymentStageId]); if (result.rows[0]) throw conflict('PAYMENT_STAGE_REFUND_RELEASED', '付款阶段已有已完成放款，不能执行未付款阶段退款'); }
async function escrowForUpdate(tx: SqlExecutor, taskId: string): Promise<EscrowRow> { const result = await tx.query<EscrowRow>(`SELECT funded_amount_minor::text, released_amount_minor::text, refunded_amount_minor::text, currency FROM escrow_balances WHERE task_id = $1 FOR UPDATE`, [taskId]); return required(result.rows[0], 'ESCROW_NOT_FOUND', 409); }
async function requireDisputeParticipant(tx: SqlExecutor, collaboration: CollaborationRow, context: OrganizationContext): Promise<void> { if ((context.organizationType === 'BRAND' && context.organizationId === collaboration.owner_organization_id) || (context.organizationType === 'CREATOR' && context.organizationId === collaboration.creator_organization_id)) return; const participant = await tx.query<QueryResultRow>(`SELECT id FROM collaboration_participants WHERE collaboration_id = $1 AND organization_id = $2`, [collaboration.id, context.organizationId]); if (participant.rows[0]) return; throw new DomainError({ code: 'DISPUTE_ACCESS_DENIED', title: '当前组织不是该合作争议参与方', status: 403 }); }
function requirePlatform(context: OrganizationContext): void { if (context.organizationType !== 'PLATFORM') throw new DomainError({ code: 'PLATFORM_ARBITRATION_REQUIRED', title: '仅平台仲裁角色可执行该操作', status: 403 }); }
function disputeDto(row: DisputeRow, blockedSettlementLineCount: number): DisputeDto { return { id: row.id, collaborationId: row.collaboration_id, reasonCode: row.reason_code, status: row.status, version: row.version, blockedSettlementLineCount, createdAt: row.created_at.toISOString(), resolvedAt: row.resolved_at?.toISOString() ?? null }; }
function dateJson(row: QueryResultRow): Record<string, unknown> { return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value])); }
async function event(tx: SqlExecutor, input: ActionInput, aggregateId: string, aggregateVersion: number, eventType: string, action: string, metadata: object, scope: string, requestHash: string, response: object): Promise<void> { await writeEventAuditAndIdempotency(tx, { eventType, aggregateType: 'Dispute', aggregateId, aggregateVersion, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action, metadata, scope, idempotencyKey: input.idempotencyKey, requestHash, response }); }
function required<T>(value: T | undefined, code: string, status = 500): T { if (!value) throw new DomainError({ code, title: '请求处理失败', status }); return value; }
function conflict(code: string, title: string): DomainError { return new DomainError({ code, title, status: 409 }); }
