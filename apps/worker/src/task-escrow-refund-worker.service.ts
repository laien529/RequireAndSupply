import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { loadRuntimeConfig } from '@creator-collab/shared';

/**
 * Dispatches only immutable Task refund instructions. Provider completion is
 * still received by the signed API callback; no worker ever writes REFUND_DEBIT.
 */
@Injectable()
export class TaskEscrowRefundWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TaskEscrowRefundWorkerService.name);
  private pool?: Pool;
  private timer?: NodeJS.Timeout;
  private running = false;

  public onModuleInit(): void {
    this.pool = new Pool({ connectionString: loadRuntimeConfig().DATABASE_URL });
    this.timer = setInterval(() => void this.runOnce(), 30_000);
    void this.runOnce();
  }
  public async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.pool?.end();
  }
  private async runOnce(): Promise<void> {
    if (!this.pool || this.running) return;
    this.running = true;
    try {
      for (let index = 0; index < 20 && (await this.timeoutOne(this.pool)); index += 1);
      for (let index = 0; index < 20 && (await this.dispatchOne(this.pool)); index += 1);
    } catch (error) {
      this.logger.error(
        'task escrow refund worker pass failed',
        error instanceof Error ? error.stack : undefined,
      );
    } finally {
      this.running = false;
    }
  }
  private async timeoutOne(pool: Pool): Promise<boolean> {
    return transaction(pool, async (client) => {
      const found = await client.query<RefundRow>(
        `SELECT id,task_id,version FROM task_escrow_refunds WHERE status='PROCESSING' AND (SELECT MAX(occurred_at) FROM task_escrow_refund_attempts WHERE task_escrow_refund_id=task_escrow_refunds.id AND status='DISPATCHED') <= CURRENT_TIMESTAMP - INTERVAL '5 minutes' ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`,
      );
      const row = found.rows[0];
      if (!row) return false;
      await client.query(
        `INSERT INTO task_escrow_refund_attempts (id,task_escrow_refund_id,idempotency_key,status,failure_code,payload,occurred_at) VALUES ($1,$2,$3,'TIMED_OUT','PROVIDER_CALLBACK_TIMEOUT','{}'::jsonb,CURRENT_TIMESTAMP)`,
        [randomUUID(), row.id, `worker:task-refund-timeout:${row.id}:v${row.version}`],
      );
      await client.query(
        `UPDATE task_escrow_refunds SET status='FAILED',version=version+1 WHERE id=$1`,
        [row.id],
      );
      await outbox(
        client,
        'task-escrow-refund.timed-out',
        'TaskEscrowRefund',
        row.id,
        row.version + 1,
        { taskId: row.task_id, worker: true },
      );
      return true;
    });
  }
  private async dispatchOne(pool: Pool): Promise<boolean> {
    return transaction(pool, async (client) => {
      const found = await client.query<RefundRow>(
        `SELECT id,task_id,provider_refund_reference,version FROM task_escrow_refunds WHERE status IN ('PENDING','FAILED') ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`,
      );
      const row = found.rows[0];
      if (!row) return false;
      const key = `worker:task-refund-dispatch:${row.id}:v${row.version}`;
      await client.query(
        `INSERT INTO task_escrow_refund_attempts (id,task_escrow_refund_id,idempotency_key,status,provider_reference,payload,occurred_at) VALUES ($1,$2,$3,'DISPATCHED',$4,$5::jsonb,CURRENT_TIMESTAMP)`,
        [
          randomUUID(),
          row.id,
          key,
          row.provider_refund_reference,
          JSON.stringify({ providerRefundReference: row.provider_refund_reference }),
        ],
      );
      await client.query(
        `UPDATE task_escrow_refunds SET status='PROCESSING',version=version+1 WHERE id=$1`,
        [row.id],
      );
      await outbox(
        client,
        'task-escrow-refund.dispatched',
        'TaskEscrowRefund',
        row.id,
        row.version + 1,
        {
          taskId: row.task_id,
          providerRefundReference: row.provider_refund_reference,
          worker: true,
        },
      );
      return true;
    });
  }
}
interface RefundRow {
  id: string;
  task_id: string;
  provider_refund_reference: string;
  version: number;
}
async function transaction(
  pool: Pool,
  operation: (client: PoolClient) => Promise<boolean>,
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
async function outbox(
  client: PoolClient,
  eventType: string,
  aggregateType: string,
  aggregateId: string,
  aggregateVersion: number,
  payload: object,
): Promise<void> {
  const eventId = randomUUID();
  await client.query(
    `INSERT INTO domain_events (id,event_type,aggregate_type,aggregate_id,aggregate_version,payload,trace_id) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'worker-task-refund')`,
    [eventId, eventType, aggregateType, aggregateId, aggregateVersion, JSON.stringify(payload)],
  );
  await client.query(
    `INSERT INTO outbox_events (id,domain_event_id,event_type,aggregate_type,aggregate_id,payload) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
    [randomUUID(), eventId, eventType, aggregateType, aggregateId, JSON.stringify(payload)],
  );
}
