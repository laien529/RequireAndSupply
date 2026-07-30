import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import { assertExpectedVersion, hashRequest, readIdempotency, writeEventAuditAndIdempotency } from '../organizations/organizations.service.js';
import { acceptanceWindowMs } from './publications.policy.js';

interface ActionInput { actor: RequestActor; context: OrganizationContext; traceId: string; idempotencyKey: string }
interface CollaborationRow extends QueryResultRow { id: string; task_id: string; creator_organization_id: string; owner_organization_id: string; status: string; version: number }
interface StageRow extends QueryResultRow { id: string; collaboration_id: string; type: 'CONTENT_APPROVED' | 'RESULT_ACCEPTED'; status: string; triggered_at: Date | null; accepted_at: Date | null; version: number; snapshot: unknown }
interface AllocationRow extends QueryResultRow { id: string; fund_allocation_id: string; amount_minor: string; currency: string; beneficiary_organization_id: string; allocation_type: string; price_item_id: string; price_type: string; price_visibility_scope: string; organization_type: string }
interface SettlementRow extends QueryResultRow { id: string; payment_stage_id: string; status: string; version: number; snapshot: unknown; accepted_at: Date }
interface LineRow extends QueryResultRow { id: string; payment_stage_settlement_id: string; beneficiary_organization_id: string; type: string; amount_minor: string; currency: string; status: string; version: number; task_id: string; collaboration_id: string; stage_type: string; stage_sequence: number }

export interface PaymentStageDto { id: string; type: string; status: string; triggeredAt: string | null; acceptedAt: string | null; version: number; settlementId: string | null }
export interface PaymentStageSettlementDto { id: string; paymentStageId: string; status: string; version: number; acceptedAt: string; lines: PaymentStageSettlementLineDto[] }
export interface PaymentStageSettlementLineDto { id: string; beneficiaryOrganizationId: string; type: string; amountMinor: string; currency: string; status: string; version: number }

@Injectable()
export class PaymentStagesService {
  public constructor(private readonly database: DatabaseService) {}

  public async list(input: { collaborationId: string; context: OrganizationContext }): Promise<PaymentStageDto[]> {
    return this.database.transaction(async (tx) => {
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      await requireParticipant(tx, collaboration, input.context);
      const rows = await tx.query<StageRow & { settlement_id: string | null }>(
        `SELECT ps.id,ps.collaboration_id,ps.type::text,ps.status::text,ps.triggered_at,ps.accepted_at,ps.version,ps.snapshot,pss.id AS settlement_id
         FROM payment_stages ps LEFT JOIN payment_stage_settlements pss ON pss.payment_stage_id=ps.id
         WHERE ps.collaboration_id=$1 ORDER BY ps.sequence FOR UPDATE OF ps`, [collaboration.id],
      );
      return rows.rows.map(stageDto);
    });
  }

  public async accept(input: ActionInput & { collaborationId: string; paymentStageId: string; expectedCollaborationVersion: number; expectedStageVersion: number }): Promise<PaymentStageSettlementDto> {
    return this.acceptStage(input, 'merchant');
  }

  public async autoAccept(input: ActionInput & { collaborationId: string; paymentStageId: string; expectedCollaborationVersion: number; expectedStageVersion: number }): Promise<PaymentStageSettlementDto> {
    return this.acceptStage(input, 'automatic');
  }

  private async acceptStage(input: ActionInput & { collaborationId: string; paymentStageId: string; expectedCollaborationVersion: number; expectedStageVersion: number }, mode: 'merchant' | 'automatic'): Promise<PaymentStageSettlementDto> {
    const scope = `payment-stage.accept:${mode}:${input.paymentStageId}`;
    const requestHash = hashRequest({ collaborationId: input.collaborationId, paymentStageId: input.paymentStageId, expectedCollaborationVersion: input.expectedCollaborationVersion, expectedStageVersion: input.expectedStageVersion });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<PaymentStageSettlementDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      if (mode === 'merchant') requireBrand(collaboration, input.context); else requirePlatform(input.context);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      const stage = await stageForUpdate(tx, input.paymentStageId, collaboration.id);
      assertExpectedVersion(stage.version, input.expectedStageVersion);
      if (stage.status !== 'AWAITING_ACCEPTANCE' || !stage.triggered_at) throw conflict('PAYMENT_STAGE_ACCEPTANCE_STATE_CONFLICT', '当前付款阶段尚未等待验收');
      if (stage.type === 'RESULT_ACCEPTED') await assertFirstStageSettled(tx, collaboration.id);
      await assertNoOpenDispute(tx, collaboration.id);
      if (mode === 'automatic' && Date.now() < stage.triggered_at.valueOf() + acceptanceWindowMs) throw conflict('PAYMENT_STAGE_AUTO_ACCEPTANCE_NOT_DUE', '尚未达到阶段自动验收时间');
      const settlement = await createStageSettlement(tx, stage, new Date());
      await tx.query(`UPDATE payment_stages SET status='SETTLING', accepted_at=CURRENT_TIMESTAMP, version=version+1 WHERE id=$1`, [stage.id]);
      const response = await settlementDto(tx, settlement);
      await event(tx, input, stage.id, stage.version + 1, mode === 'merchant' ? 'payment-stage.accepted' : 'payment-stage.auto-accepted', `payment-stage.${mode}-accept`, { collaborationId: collaboration.id, settlementId: settlement.id, stageType: stage.type }, scope, requestHash, response);
      return response;
    });
  }

  public async executeLine(input: ActionInput & { lineId: string; expectedVersion: number; simulateFailure: boolean }): Promise<PaymentStageSettlementLineDto> {
    const scope = `payment-stage.line.execute:${input.lineId}`;
    const requestHash = hashRequest({ lineId: input.lineId, expectedVersion: input.expectedVersion, simulateFailure: input.simulateFailure });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<PaymentStageSettlementLineDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      requirePlatform(input.context);
      const line = await stageLineForUpdate(tx, input.lineId);
      assertExpectedVersion(line.version, input.expectedVersion);
      await assertNoOpenDispute(tx, line.collaboration_id);
      if (line.status !== 'PENDING' && line.status !== 'FAILED') throw conflict('PAYMENT_STAGE_SETTLEMENT_LINE_STATE_CONFLICT', '阶段结算行当前不能执行');
      const attemptId = randomUUID();
      if (input.simulateFailure) {
        await tx.query(`INSERT INTO payment_stage_settlement_attempts (id,payment_stage_settlement_line_id,idempotency_key,status,failure_code) VALUES ($1,$2,$3,'FAILED','SIMULATED_PROVIDER_FAILURE')`, [attemptId,line.id,input.idempotencyKey]);
        await tx.query(`UPDATE payment_stage_settlement_lines SET status='FAILED',version=version+1 WHERE id=$1`, [line.id]);
      } else {
        const escrow = await tx.query<{ funded_amount_minor: string; released_amount_minor: string; refunded_amount_minor: string; currency: string }>(`SELECT funded_amount_minor::text,released_amount_minor::text,refunded_amount_minor::text,currency FROM escrow_balances WHERE task_id=$1 FOR UPDATE`, [line.task_id]);
        const balance = required(escrow.rows[0], 'ESCROW_NOT_FOUND', 409);
        const available = BigInt(balance.funded_amount_minor) - BigInt(balance.released_amount_minor) - BigInt(balance.refunded_amount_minor);
        if (balance.currency !== line.currency || available < BigInt(line.amount_minor)) throw conflict('ESCROW_RELEASE_INSUFFICIENT', '托管可释放资金不足');
        await tx.query(`INSERT INTO payment_stage_settlement_attempts (id,payment_stage_settlement_line_id,idempotency_key,status,provider_reference) VALUES ($1,$2,$3,'SUCCEEDED',$4)`, [attemptId,line.id,input.idempotencyKey,`simulated:${attemptId}`]);
        await tx.query(`UPDATE escrow_balances SET released_amount_minor=released_amount_minor+$2::bigint,version=version+1 WHERE task_id=$1`, [line.task_id,line.amount_minor]);
        await tx.query(`INSERT INTO escrow_ledger_entries (id,task_id,type,amount_minor,currency) VALUES ($1,$2,'RELEASE_DEBIT',$3::bigint,$4)`, [randomUUID(),line.task_id,line.amount_minor,line.currency]);
        await tx.query(`UPDATE payment_stage_settlement_lines SET status='COMPLETED',version=version+1 WHERE id=$1`, [line.id]);
      }
      const settlement = await refreshStageSettlement(tx, line.payment_stage_settlement_id);
      const stage = await stageForSettlementUpdate(tx, settlement.id);
      const nextStatus = settlement.status === 'COMPLETED' ? 'SETTLED' : settlement.status === 'PARTIALLY_SETTLED' ? 'PARTIALLY_SETTLED' : 'SETTLING';
      await tx.query(`UPDATE payment_stages SET status=$2::"PaymentStageStatus",version=version+1 WHERE id=$1`, [stage.id,nextStatus]);
      if (stage.stage_sequence === 1 && nextStatus === 'SETTLED') await tx.query(`UPDATE payment_stages SET status='AWAITING_ACCEPTANCE',version=version+1 WHERE collaboration_id=$1 AND type='RESULT_ACCEPTED' AND status='PENDING' AND triggered_at IS NOT NULL`, [line.collaboration_id]);
      if (stage.stage_sequence === 2 && (nextStatus === 'SETTLED' || nextStatus === 'PARTIALLY_SETTLED')) await tx.query(`UPDATE collaborations SET status=$2::"CollaborationStatus",version=version+1 WHERE id=$1 AND status='AWAITING_ACCEPTANCE'`, [line.collaboration_id,nextStatus === 'SETTLED' ? 'SETTLED' : 'PARTIALLY_SETTLED']);
      const current = await stageLineForUpdate(tx, line.id);
      const response = lineDto(current);
      await event(tx, input, current.id, current.version, input.simulateFailure ? 'payment-stage.line-failed' : 'payment-stage.line-completed', 'payment-stage.line.execute', { paymentStageSettlementId: current.payment_stage_settlement_id, attemptId, stageType: current.stage_type }, scope, requestHash, response);
      return response;
    });
  }
}

async function createStageSettlement(tx: SqlExecutor, stage: StageRow, acceptedAt: Date): Promise<SettlementRow> {
  const existing = await tx.query<SettlementRow>(`SELECT id,payment_stage_id,status::text,version,snapshot,accepted_at FROM payment_stage_settlements WHERE payment_stage_id=$1 FOR UPDATE`, [stage.id]);
  if (existing.rows[0]) return existing.rows[0];
  const allocations = await tx.query<AllocationRow>(`SELECT psa.id,psa.fund_allocation_id,psa.amount_minor::text,fa.currency,fa.beneficiary_organization_id,fa.type::text AS allocation_type,fa.price_item_id,pi.type::text AS price_type,pi.visibility_scope::text AS price_visibility_scope,o.type::text AS organization_type FROM payment_stage_allocations psa JOIN fund_allocations fa ON fa.id=psa.fund_allocation_id JOIN price_items pi ON pi.id=fa.price_item_id JOIN organizations o ON o.id=fa.beneficiary_organization_id WHERE psa.payment_stage_id=$1 AND psa.amount_minor>0 ORDER BY psa.id FOR UPDATE`, [stage.id]);
  if (!allocations.rows.length) throw conflict('PAYMENT_STAGE_ALLOCATION_NOT_FOUND', '付款阶段没有可结算的冻结分配');
  const id = randomUUID(); const snapshot = { schemaVersion: 1, paymentStage: stage.snapshot, allocations: allocations.rows.map(allocationSnapshot) };
  const inserted = await tx.query<SettlementRow>(`INSERT INTO payment_stage_settlements (id,payment_stage_id,snapshot,accepted_at) VALUES ($1,$2,$3::jsonb,$4) RETURNING id,payment_stage_id,status::text,version,snapshot,accepted_at`, [id,stage.id,JSON.stringify(snapshot),acceptedAt]);
  for (const group of groupAllocations(allocations.rows)) await tx.query(`INSERT INTO payment_stage_settlement_lines (id,payment_stage_settlement_id,beneficiary_organization_id,type,amount_minor,currency,snapshot) VALUES ($1,$2,$3,$4::"SettlementLineType",$5::bigint,$6,$7::jsonb)`, [randomUUID(),id,group.beneficiaryOrganizationId,group.type,group.amountMinor.toString(),group.currency,JSON.stringify({ allocationIds: group.allocations.map((row) => row.id), allocations: group.allocations.map(allocationSnapshot) })]);
  return required(inserted.rows[0], 'PAYMENT_STAGE_SETTLEMENT_CREATE_FAILED');
}

async function refreshStageSettlement(tx: SqlExecutor, settlementId: string): Promise<SettlementRow> {
  const lines = await tx.query<{ status: string } & QueryResultRow>(`SELECT status::text FROM payment_stage_settlement_lines WHERE payment_stage_settlement_id=$1 FOR UPDATE`, [settlementId]);
  const statuses = lines.rows.map((row) => row.status);
  const status = statuses.every((value) => value === 'COMPLETED') ? 'COMPLETED' : statuses.some((value) => value === 'COMPLETED') ? 'PARTIALLY_SETTLED' : statuses.some((value) => value === 'BLOCKED') ? 'BLOCKED' : statuses.some((value) => value === 'PENDING') ? 'PENDING' : 'FAILED';
  const row = await tx.query<SettlementRow>(`UPDATE payment_stage_settlements SET status=$2::"SettlementStatus",version=version+1 WHERE id=$1 RETURNING id,payment_stage_id,status::text,version,snapshot,accepted_at`, [settlementId,status]);
  return required(row.rows[0], 'PAYMENT_STAGE_SETTLEMENT_NOT_FOUND', 404);
}

async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> { const result = await tx.query<CollaborationRow>(`SELECT c.id,c.task_id,c.creator_organization_id,c.status::text,c.version,campaign.owner_organization_id FROM collaborations c JOIN campaigns campaign ON campaign.id=c.campaign_id WHERE c.id=$1 FOR UPDATE`, [id]); return required(result.rows[0], 'COLLABORATION_NOT_FOUND', 404); }
async function stageForUpdate(tx: SqlExecutor, id: string, collaborationId: string): Promise<StageRow> { const result = await tx.query<StageRow>(`SELECT id,collaboration_id,type::text,status::text,triggered_at,accepted_at,version,snapshot FROM payment_stages WHERE id=$1 AND collaboration_id=$2 FOR UPDATE`, [id,collaborationId]); return required(result.rows[0], 'PAYMENT_STAGE_NOT_FOUND', 404); }
async function stageForSettlementUpdate(tx: SqlExecutor, settlementId: string): Promise<StageRow & { stage_sequence: number }> { const result = await tx.query<StageRow & { stage_sequence: number }>(`SELECT ps.id,ps.collaboration_id,ps.type::text,ps.status::text,ps.triggered_at,ps.accepted_at,ps.version,ps.snapshot,ps.sequence AS stage_sequence FROM payment_stages ps JOIN payment_stage_settlements pss ON pss.payment_stage_id=ps.id WHERE pss.id=$1 FOR UPDATE`, [settlementId]); return required(result.rows[0], 'PAYMENT_STAGE_NOT_FOUND', 404); }
async function stageLineForUpdate(tx: SqlExecutor, id: string): Promise<LineRow> { const result = await tx.query<LineRow>(`SELECT pssl.id,pssl.payment_stage_settlement_id,pssl.beneficiary_organization_id,pssl.type::text,pssl.amount_minor::text,pssl.currency,pssl.status::text,pssl.version,c.task_id,c.id AS collaboration_id,ps.type::text AS stage_type,ps.sequence AS stage_sequence FROM payment_stage_settlement_lines pssl JOIN payment_stage_settlements pss ON pss.id=pssl.payment_stage_settlement_id JOIN payment_stages ps ON ps.id=pss.payment_stage_id JOIN collaborations c ON c.id=ps.collaboration_id WHERE pssl.id=$1 FOR UPDATE`, [id]); return required(result.rows[0], 'PAYMENT_STAGE_SETTLEMENT_LINE_NOT_FOUND', 404); }
async function assertNoOpenDispute(tx: SqlExecutor, collaborationId: string): Promise<void> { const result = await tx.query<QueryResultRow>(`SELECT id FROM disputes WHERE collaboration_id=$1 AND status='OPEN' FOR KEY SHARE`, [collaborationId]); if (result.rows[0]) throw conflict('DISPUTE_SETTLEMENT_BLOCKED', '争议处理期间不能验收或执行阶段结算'); }
async function assertFirstStageSettled(tx: SqlExecutor, collaborationId: string): Promise<void> { const result = await tx.query<QueryResultRow>(`SELECT id FROM payment_stages WHERE collaboration_id=$1 AND type='CONTENT_APPROVED' AND status='SETTLED' FOR KEY SHARE`, [collaborationId]); if (!result.rows[0]) throw conflict('PAYMENT_STAGE_SEQUENCE_CONFLICT', '第一阶段尚未完成结算'); }
async function requireParticipant(tx: SqlExecutor, collaboration: CollaborationRow, context: OrganizationContext): Promise<void> { if (context.organizationType === 'PLATFORM' || context.organizationId === collaboration.owner_organization_id || context.organizationId === collaboration.creator_organization_id) return; const row = await tx.query<QueryResultRow>(`SELECT id FROM collaboration_participants WHERE collaboration_id=$1 AND organization_id=$2`, [collaboration.id,context.organizationId]); if (!row.rows[0]) throw new DomainError({ code: 'PAYMENT_STAGE_ACCESS_DENIED', title: '无权查看付款阶段', status: 403 }); }
function requireBrand(collaboration: CollaborationRow, context: OrganizationContext): void { if (context.organizationId !== collaboration.owner_organization_id) throw new DomainError({ code: 'PAYMENT_STAGE_ACCEPT_ACCESS_DENIED', title: '仅合作商家可验收付款阶段', status: 403 }); }
function requirePlatform(context: OrganizationContext): void { if (context.organizationType !== 'PLATFORM') throw new DomainError({ code: 'PLATFORM_SETTLEMENT_REQUIRED', title: '仅平台可执行阶段结算', status: 403 }); }
function allocationSnapshot(row: AllocationRow) { return { id: row.id, fundAllocationId: row.fund_allocation_id, priceItemId: row.price_item_id, type: row.allocation_type, priceType: row.price_type, priceVisibilityScope: row.price_visibility_scope, beneficiaryOrganizationId: row.beneficiary_organization_id, amountMinor: row.amount_minor, currency: row.currency }; }
function groupAllocations(rows: AllocationRow[]): Array<{ beneficiaryOrganizationId: string; type: string; currency: string; amountMinor: bigint; allocations: AllocationRow[] }> { const groups = new Map<string, { beneficiaryOrganizationId: string; type: string; currency: string; amountMinor: bigint; allocations: AllocationRow[] }>(); for (const row of rows) { const type = row.organization_type === 'CREATOR' ? 'CREATOR' : row.organization_type === 'MCN' ? 'MCN' : row.organization_type === 'PLATFORM' ? 'PLATFORM' : null; if (!type) throw new Error('invalid payment-stage beneficiary'); const key = `${row.beneficiary_organization_id}:${row.currency}`; const existing = groups.get(key); if (existing) { existing.amountMinor += BigInt(row.amount_minor); existing.allocations.push(row); } else groups.set(key, { beneficiaryOrganizationId: row.beneficiary_organization_id, type, currency: row.currency, amountMinor: BigInt(row.amount_minor), allocations: [row] }); } return [...groups.values()]; }
async function settlementDto(tx: SqlExecutor, settlement: SettlementRow): Promise<PaymentStageSettlementDto> { const lines = await tx.query<LineRow>(`SELECT pssl.id,pssl.payment_stage_settlement_id,pssl.beneficiary_organization_id,pssl.type::text,pssl.amount_minor::text,pssl.currency,pssl.status::text,pssl.version,c.task_id,c.id AS collaboration_id,ps.type::text AS stage_type,ps.sequence AS stage_sequence FROM payment_stage_settlement_lines pssl JOIN payment_stage_settlements pss ON pss.id=pssl.payment_stage_settlement_id JOIN payment_stages ps ON ps.id=pss.payment_stage_id JOIN collaborations c ON c.id=ps.collaboration_id WHERE pssl.payment_stage_settlement_id=$1 ORDER BY pssl.created_at,pssl.id`, [settlement.id]); return { id: settlement.id, paymentStageId: settlement.payment_stage_id, status: settlement.status, version: settlement.version, acceptedAt: settlement.accepted_at.toISOString(), lines: lines.rows.map(lineDto) }; }
function stageDto(row: StageRow & { settlement_id: string | null }): PaymentStageDto { return { id: row.id, type: row.type, status: row.status, triggeredAt: row.triggered_at?.toISOString() ?? null, acceptedAt: row.accepted_at?.toISOString() ?? null, version: row.version, settlementId: row.settlement_id }; }
function lineDto(row: LineRow): PaymentStageSettlementLineDto { return { id: row.id, beneficiaryOrganizationId: row.beneficiary_organization_id, type: row.type, amountMinor: row.amount_minor, currency: row.currency, status: row.status, version: row.version }; }
async function event(tx: SqlExecutor, input: ActionInput, aggregateId: string, aggregateVersion: number, eventType: string, action: string, metadata: object, scope: string, requestHash: string, response: object): Promise<void> { await writeEventAuditAndIdempotency(tx, { eventType, aggregateType: 'PaymentStage', aggregateId, aggregateVersion, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action, metadata, scope, idempotencyKey: input.idempotencyKey, requestHash, response }); }
function required<T>(value: T | undefined, code: string, status = 500): T { if (!value) throw new DomainError({ code, title: '请求处理失败', status }); return value; }
function conflict(code: string, title: string): DomainError { return new DomainError({ code, title, status: 409 }); }
