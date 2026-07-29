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
import { SimulatedPaymentProvider } from './simulated-payment.provider.js';
import {
  assertTaskClosureCollaborationStatus,
  deriveRefundableAmount,
} from './task-escrow-refunds.policy.js';

type ActionInput = {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
};
interface TaskRow extends QueryResultRow {
  id: string;
  version: number;
  status: string;
  owner_organization_id: string;
  currency: string;
}
interface BalanceRow extends QueryResultRow {
  funded_amount_minor: string;
  released_amount_minor: string;
  refunded_amount_minor: string;
  currency: string;
}
interface FundingRow extends QueryResultRow {
  id: string;
  payer_organization_id: string;
  amount_minor: string;
  currency: string;
  provider: string;
  provider_order_reference: string;
}
interface RefundRow extends QueryResultRow {
  id: string;
  task_id: string;
  funding_order_id: string;
  payer_organization_id: string;
  amount_minor: string;
  currency: string;
  provider: string;
  provider_refund_reference: string;
  status: string;
  version: number;
  created_by_user_id: string;
  completed_at: Date | null;
  created_at: Date;
}

export interface TaskEscrowRefundDto {
  id: string;
  fundingOrderId: string;
  amountMinor: string;
  currency: string;
  provider: string;
  providerRefundReference: string;
  status: string;
  version: number;
  completedAt: string | null;
}
export interface TaskClosureDto {
  taskId: string;
  taskStatus: string;
  taskVersion: number;
  refundableAmountMinor: string;
  currency: string;
  refunds: TaskEscrowRefundDto[];
}

@Injectable()
export class TaskEscrowRefundsService {
  public constructor(
    private readonly database: DatabaseService,
    private readonly provider: SimulatedPaymentProvider,
  ) {}

  public async closeTaskAndRequestRefunds(
    input: ActionInput & { taskId: string; expectedVersion: number },
  ): Promise<TaskClosureDto> {
    const scope = `task.close-and-refund:${input.taskId}`;
    const requestHash = hashRequest({
      taskId: input.taskId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<TaskClosureDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const task = await taskForUpdate(tx, input.taskId);
      if (
        input.context.organizationType !== 'BRAND' ||
        task.owner_organization_id !== input.context.organizationId
      )
        throw forbidden('仅任务所属商家可关闭任务并发起退款');
      assertExpectedVersion(task.version, input.expectedVersion);
      if (task.status === 'CLOSED') throw conflict('TASK_ALREADY_CLOSED', '任务已经关闭');
      await assertNoOutstandingObligations(tx, task.id);
      const balanceResult = await tx.query<BalanceRow>(
        `SELECT funded_amount_minor::text,released_amount_minor::text,refunded_amount_minor::text,currency FROM escrow_balances WHERE task_id=$1 FOR UPDATE`,
        [task.id],
      );
      const balance = balanceResult.rows[0];
      const refundable = balance
        ? deriveRefundableAmount(
            BigInt(balance.funded_amount_minor),
            BigInt(balance.released_amount_minor),
            BigInt(balance.refunded_amount_minor),
          )
        : 0n;
      if (balance && balance.currency !== task.currency)
        throw conflict('ESCROW_CURRENCY_MISMATCH', '任务与托管余额币种不一致');
      const refunds =
        refundable > 0n
          ? await createSourceRefunds(tx, task, input, refundable, balance!.currency, (refundId) =>
              this.provider.createRefundReference(refundId),
            )
          : [];
      const closed = await tx.query<TaskRow>(
        `UPDATE tasks SET status='CLOSED',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id,version,status::text,currency`,
        [task.id],
      );
      const next = required(closed.rows[0], 'TASK_CLOSE_FAILED');
      const response: TaskClosureDto = {
        taskId: next.id,
        taskStatus: next.status,
        taskVersion: next.version,
        refundableAmountMinor: refundable.toString(),
        currency: next.currency,
        refunds: refunds.map(refundDto),
      };
      await writeEventAuditAndIdempotency(tx, {
        eventType: 'task.closed-refund-requested',
        aggregateType: 'Task',
        aggregateId: task.id,
        aggregateVersion: next.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'task.close-and-refund',
        metadata: {
          refundableAmountMinor: refundable.toString(),
          refundIds: refunds.map((refund) => refund.id),
        },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }

  public async receiveRefundCallback(input: {
    rawPayload: string;
    signature?: string;
    providerEventId: string;
    providerRefundReference: string;
    status: 'SUCCEEDED' | 'FAILED';
    occurredAt: Date;
    traceId: string;
  }): Promise<{ accepted: true; refundStatus: string }> {
    if (!this.provider.verifyCallback(input.rawPayload, input.signature))
      throw new DomainError({
        code: 'PAYMENT_CALLBACK_SIGNATURE_INVALID',
        title: '支付回调签名无效',
        status: 401,
      });
    return this.database.transaction(async (tx) => {
      const duplicate = await tx.query<{ status: string } & QueryResultRow>(
        `SELECT r.status::text FROM task_escrow_refund_attempts a JOIN task_escrow_refunds r ON r.id=a.task_escrow_refund_id WHERE a.provider_event_id=$1`,
        [input.providerEventId],
      );
      if (duplicate.rows[0])
        return { accepted: true as const, refundStatus: duplicate.rows[0].status };
      const found = await tx.query<RefundRow>(
        `SELECT id,task_id,funding_order_id,payer_organization_id,amount_minor::text,currency,provider,provider_refund_reference,status::text,version,created_by_user_id,completed_at,created_at FROM task_escrow_refunds WHERE provider_refund_reference=$1 FOR UPDATE`,
        [input.providerRefundReference],
      );
      const refund = required(found.rows[0], 'TASK_ESCROW_REFUND_NOT_FOUND', 404);
      if (refund.status === 'SUCCEEDED')
        throw conflict('TASK_ESCROW_REFUND_ALREADY_COMPLETED', '退款已经完成');
      if (!['PENDING', 'PROCESSING', 'FAILED'].includes(refund.status))
        throw conflict('TASK_ESCROW_REFUND_STATE_CONFLICT', '退款当前状态不能处理回调');
      if (input.status === 'SUCCEEDED') {
        const balance = await tx.query<BalanceRow>(
          `SELECT funded_amount_minor::text,released_amount_minor::text,refunded_amount_minor::text,currency FROM escrow_balances WHERE task_id=$1 FOR UPDATE`,
          [refund.task_id],
        );
        const escrow = required(balance.rows[0], 'ESCROW_NOT_FOUND');
        const available = deriveRefundableAmount(
          BigInt(escrow.funded_amount_minor),
          BigInt(escrow.released_amount_minor),
          BigInt(escrow.refunded_amount_minor),
        );
        if (escrow.currency !== refund.currency || available < BigInt(refund.amount_minor))
          throw conflict('TASK_ESCROW_REFUND_INSUFFICIENT', '托管可退款余额不足');
        await tx.query(
          `INSERT INTO task_escrow_refund_attempts (id,task_escrow_refund_id,idempotency_key,provider_event_id,status,provider_reference,payload,occurred_at) VALUES ($1,$2,$3,$4,'SUCCEEDED',$5,$6::jsonb,$7)`,
          [
            randomUUID(),
            refund.id,
            `refund-callback:${input.providerEventId}`,
            input.providerEventId,
            input.providerRefundReference,
            input.rawPayload,
            input.occurredAt,
          ],
        );
        await tx.query(
          `UPDATE escrow_balances SET refunded_amount_minor=refunded_amount_minor+$2::bigint,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE task_id=$1`,
          [refund.task_id, refund.amount_minor],
        );
        await tx.query(
          `INSERT INTO escrow_ledger_entries (id,task_id,task_escrow_refund_id,type,amount_minor,currency) VALUES ($1,$2,$3,'REFUND_DEBIT',$4::bigint,$5)`,
          [randomUUID(), refund.task_id, refund.id, refund.amount_minor, refund.currency],
        );
        await tx.query(
          `UPDATE task_escrow_refunds SET status='SUCCEEDED',completed_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=$1`,
          [refund.id],
        );
      } else {
        await tx.query(
          `INSERT INTO task_escrow_refund_attempts (id,task_escrow_refund_id,idempotency_key,provider_event_id,status,failure_code,payload,occurred_at) VALUES ($1,$2,$3,$4,'FAILED','PROVIDER_REJECTED',$5::jsonb,$6)`,
          [
            randomUUID(),
            refund.id,
            `refund-callback:${input.providerEventId}`,
            input.providerEventId,
            input.rawPayload,
            input.occurredAt,
          ],
        );
        await tx.query(
          `UPDATE task_escrow_refunds SET status='FAILED',version=version+1 WHERE id=$1`,
          [refund.id],
        );
      }
      const updated = await tx.query<RefundRow>(
        `SELECT id,task_id,funding_order_id,payer_organization_id,amount_minor::text,currency,provider,provider_refund_reference,status::text,version,created_by_user_id,completed_at,created_at FROM task_escrow_refunds WHERE id=$1`,
        [refund.id],
      );
      const result = required(updated.rows[0], 'TASK_ESCROW_REFUND_NOT_FOUND');
      await writeEventAuditAndIdempotency(tx, {
        eventType:
          input.status === 'SUCCEEDED'
            ? 'task-escrow-refund.completed'
            : 'task-escrow-refund.failed',
        aggregateType: 'TaskEscrowRefund',
        aggregateId: refund.id,
        aggregateVersion: result.version,
        actorUserId: refund.created_by_user_id,
        organizationId: refund.payer_organization_id,
        traceId: input.traceId,
        action:
          input.status === 'SUCCEEDED'
            ? 'payment.refund-callback.succeeded'
            : 'payment.refund-callback.failed',
        metadata: {
          providerEventId: input.providerEventId,
          taskId: refund.task_id,
          fundingOrderId: refund.funding_order_id,
        },
        scope: `payment.refund-callback:${input.providerEventId}`,
        idempotencyKey: input.providerEventId,
        requestHash: hashRequest({ providerEventId: input.providerEventId }),
        response: { accepted: true, refundStatus: result.status },
      });
      return { accepted: true as const, refundStatus: result.status };
    });
  }
}

async function taskForUpdate(tx: SqlExecutor, taskId: string): Promise<TaskRow> {
  const found = await tx.query<TaskRow>(
    `SELECT t.id,t.version,t.status::text,t.currency,c.owner_organization_id FROM tasks t JOIN campaigns c ON c.id=t.campaign_id WHERE t.id=$1 FOR UPDATE`,
    [taskId],
  );
  return required(found.rows[0], 'TASK_NOT_FOUND', 404);
}
async function assertNoOutstandingObligations(tx: SqlExecutor, taskId: string): Promise<void> {
  const collaborations = await tx.query(
    `SELECT status::text FROM collaborations WHERE task_id=$1 FOR KEY SHARE`,
    [taskId],
  );
  for (const row of collaborations.rows) assertTaskClosureCollaborationStatus(row.status);
  const outstanding = await tx.query(
    `SELECT 1 FROM settlement_lines sl JOIN settlements s ON s.id=sl.settlement_id JOIN collaborations c ON c.id=s.collaboration_id WHERE c.task_id=$1 AND sl.status <> 'COMPLETED' UNION ALL SELECT 1 FROM payment_stage_settlement_lines sl JOIN payment_stage_settlements ss ON ss.id=sl.payment_stage_settlement_id JOIN payment_stages ps ON ps.id=ss.payment_stage_id WHERE ps.collaboration_id IN (SELECT id FROM collaborations WHERE task_id=$1) AND sl.status <> 'COMPLETED' UNION ALL SELECT 1 FROM payment_stages ps JOIN collaborations c ON c.id=ps.collaboration_id WHERE c.task_id=$1 AND ps.status <> 'SETTLED' LIMIT 1`,
    [taskId],
  );
  if (outstanding.rows[0])
    throw conflict('TASK_CLOSE_FINANCIAL_OBLIGATION_OUTSTANDING', '仍有未完成的结算或付款阶段');
}
async function createSourceRefunds(
  tx: SqlExecutor,
  task: TaskRow,
  input: ActionInput,
  refundable: bigint,
  currency: string,
  refundReference: (refundId: string) => string,
): Promise<RefundRow[]> {
  const funding = await tx.query<FundingRow>(
    `SELECT id,payer_organization_id,amount_minor::text,currency,provider,provider_order_reference FROM funding_orders WHERE task_id=$1 AND status='ESCROWED' ORDER BY created_at,id FOR UPDATE`,
    [task.id],
  );
  let remaining = refundable;
  const refunds: RefundRow[] = [];
  for (const source of funding.rows) {
    if (remaining <= 0n) break;
    if (source.currency !== currency)
      throw conflict('ESCROW_CURRENCY_MISMATCH', '资金订单币种与托管余额不一致');
    const amount =
      BigInt(source.amount_minor) < remaining ? BigInt(source.amount_minor) : remaining;
    const id = randomUUID();
    const inserted = await tx.query<RefundRow>(
      `INSERT INTO task_escrow_refunds (id,task_id,funding_order_id,payer_organization_id,amount_minor,currency,provider,provider_refund_reference,created_by_user_id) VALUES ($1,$2,$3,$4,$5::bigint,$6,$7,$8,$9) RETURNING id,task_id,funding_order_id,payer_organization_id,amount_minor::text,currency,provider,provider_refund_reference,status::text,version,created_by_user_id,completed_at,created_at`,
      [
        id,
        task.id,
        source.id,
        source.payer_organization_id,
        amount.toString(),
        currency,
        source.provider,
        refundReference(id),
        input.actor.userId,
      ],
    );
    refunds.push(required(inserted.rows[0], 'TASK_ESCROW_REFUND_CREATE_FAILED'));
    remaining -= amount;
  }
  if (remaining !== 0n)
    throw conflict('TASK_ESCROW_REFUND_SOURCE_INSUFFICIENT', '原始支付来源不足以覆盖可退款托管');
  return refunds;
}
function refundDto(row: RefundRow): TaskEscrowRefundDto {
  return {
    id: row.id,
    fundingOrderId: row.funding_order_id,
    amountMinor: row.amount_minor,
    currency: row.currency,
    provider: row.provider,
    providerRefundReference: row.provider_refund_reference,
    status: row.status,
    version: row.version,
    completedAt: row.completed_at?.toISOString() ?? null,
  };
}
function required<T>(value: T | undefined, code: string, status = 409): T {
  if (!value) throw new DomainError({ code, title: '请求处理失败', status });
  return value;
}
function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
function forbidden(title: string): DomainError {
  return new DomainError({ code: 'TASK_CLOSE_ACCESS_DENIED', title, status: 403 });
}
