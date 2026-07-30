import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { createLogRecord, loadRuntimeConfig, type RuntimeConfig } from '@creator-collab/shared';

export const notificationDeliveryBatchSize = 20;

interface DeliveryJob extends QueryResultRow {
  id: string;
  channel: 'EMAIL' | 'PUSH';
  destination: string;
  attempts: number;
  type: string;
  title: string;
  payload: unknown;
}

interface DeliveryReceipt {
  providerReference: string;
}

interface NotificationAdapter {
  send(job: DeliveryJob): Promise<DeliveryReceipt>;
}

class ProviderDeliveryAdapter implements NotificationAdapter {
  public constructor(
    private readonly channel: 'EMAIL' | 'PUSH',
    private readonly providerUrl: string | undefined,
  ) {}

  public async send(job: DeliveryJob): Promise<DeliveryReceipt> {
    this.assertDestination(job.destination);
    if (!this.providerUrl)
      return { providerReference: `simulated-${this.channel.toLowerCase()}:${job.id}` };
    const response = await fetch(this.providerUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': `notification-delivery:${job.id}`,
      },
      body: JSON.stringify({
        deliveryJobId: job.id,
        channel: this.channel,
        destination: job.destination,
        type: job.type,
        title: job.title,
        payload: job.payload,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`PROVIDER_HTTP_${response.status}`);
    return {
      providerReference:
        response.headers.get('x-provider-message-id') ??
        `provider-${this.channel.toLowerCase()}:${job.id}`,
    };
  }

  private assertDestination(destination: string): void {
    if (this.channel === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination))
      throw new Error('INVALID_EMAIL_DESTINATION');
    if (this.channel === 'PUSH') {
      try {
        if (new URL(destination).protocol !== 'https:') throw new Error('not https');
      } catch {
        throw new Error('INVALID_PUSH_DESTINATION');
      }
    }
  }
}

export function notificationDeliveryRetryDelaySeconds(attempts: number): number {
  return Math.min(3_600, 2 ** Math.min(attempts, 12));
}

@Injectable()
export class NotificationDeliveryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationDeliveryService.name);
  private readonly workerId = `notification-delivery:${randomUUID()}`;
  private pool?: Pool;
  private timer?: NodeJS.Timeout;
  private running = false;
  private adapters?: Map<DeliveryJob['channel'], NotificationAdapter>;

  public onModuleInit(): void {
    const config = loadRuntimeConfig();
    this.pool = new Pool({ connectionString: config.DATABASE_URL, max: 8 });
    this.adapters = adapters(config);
    this.timer = setInterval(() => void this.runOnce(), 1_000);
    void this.runOnce();
  }

  public async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.pool?.end();
  }

  public async runOnce(): Promise<void> {
    if (this.running || !this.pool || !this.adapters) return;
    this.running = true;
    let count = 0;
    try {
      for (; count < notificationDeliveryBatchSize; count += 1) {
        const job = await claimDelivery(this.pool, this.workerId);
        if (!job) break;
        await this.deliver(job);
      }
      if (count)
        this.logger.log(
          JSON.stringify(
            createLogRecord(
              'notification.delivery.batch.completed',
              { traceId: 'worker-notification-delivery' },
              { count, workerId: this.workerId },
            ),
          ),
        );
    } finally {
      this.running = false;
    }
  }

  private async deliver(job: DeliveryJob): Promise<void> {
    if (!this.pool || !this.adapters) return;
    try {
      const receipt = await this.adapters.get(job.channel)?.send(job);
      if (!receipt) throw new Error('UNSUPPORTED_NOTIFICATION_CHANNEL');
      await recordDelivered(this.pool, job, receipt);
      this.logger.log(
        JSON.stringify(
          createLogRecord(
            'notification.delivery.delivered',
            { traceId: 'worker-notification-delivery' },
            {
              deliveryJobId: job.id,
              channel: job.channel,
              attempt: job.attempts,
              providerReference: receipt.providerReference,
            },
          ),
        ),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 1000) : 'unknown error';
      const retryAfterSeconds = notificationDeliveryRetryDelaySeconds(job.attempts);
      await recordFailed(this.pool, job, message, retryAfterSeconds);
      this.logger.error(
        JSON.stringify(
          createLogRecord(
            'notification.delivery.failed',
            { traceId: 'worker-notification-delivery' },
            {
              deliveryJobId: job.id,
              channel: job.channel,
              attempt: job.attempts,
              retryAfterSeconds,
              error: message,
            },
          ),
        ),
      );
    }
  }
}

function adapters(config: RuntimeConfig): Map<DeliveryJob['channel'], NotificationAdapter> {
  return new Map([
    ['EMAIL', new ProviderDeliveryAdapter('EMAIL', config.NOTIFICATION_EMAIL_PROVIDER_URL)],
    ['PUSH', new ProviderDeliveryAdapter('PUSH', config.NOTIFICATION_PUSH_PROVIDER_URL)],
  ]);
}

async function claimDelivery(pool: Pool, workerId: string): Promise<DeliveryJob | undefined> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query<DeliveryJob>(
      `SELECT j.id,j.channel,j.destination,j.attempts,n.type,n.title,n.payload FROM notification_delivery_jobs j JOIN notifications n ON n.id=j.notification_id WHERE j.status IN ('PENDING','RETRY_SCHEDULED') AND j.available_at<=CURRENT_TIMESTAMP AND (j.locked_at IS NULL OR j.locked_at<CURRENT_TIMESTAMP-INTERVAL '120 seconds') ORDER BY j.available_at,j.created_at FOR UPDATE SKIP LOCKED LIMIT 1`,
    );
    const job = found.rows[0];
    if (!job) {
      await client.query('COMMIT');
      return undefined;
    }
    const claimed = await client.query<DeliveryJob>(
      `UPDATE notification_delivery_jobs SET attempts=attempts+1,locked_at=CURRENT_TIMESTAMP,locked_by=$2,version=version+1 WHERE id=$1 RETURNING id,channel,destination,attempts`,
      [job.id, workerId],
    );
    await client.query('COMMIT');
    return { ...job, ...claimed.rows[0]! };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function recordDelivered(
  pool: Pool,
  job: DeliveryJob,
  receipt: DeliveryReceipt,
): Promise<void> {
  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO notification_delivery_attempts(id,delivery_job_id,attempt_number,status,provider_reference) VALUES($1,$2,$3,'DELIVERED',$4) ON CONFLICT(delivery_job_id,attempt_number) DO NOTHING`,
      [randomUUID(), job.id, job.attempts, receipt.providerReference],
    );
    await client.query(
      `UPDATE notification_delivery_jobs SET status='DELIVERED',delivered_at=COALESCE(delivered_at,CURRENT_TIMESTAMP),locked_at=NULL,locked_by=NULL,version=version+1 WHERE id=$1`,
      [job.id],
    );
  });
}

async function recordFailed(
  pool: Pool,
  job: DeliveryJob,
  message: string,
  retryAfterSeconds: number,
): Promise<void> {
  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO notification_delivery_attempts(id,delivery_job_id,attempt_number,status,failure_code,failure_detail) VALUES($1,$2,$3,'FAILED',$4,$5) ON CONFLICT(delivery_job_id,attempt_number) DO NOTHING`,
      [randomUUID(), job.id, job.attempts, failureCode(message), message],
    );
    await client.query(
      `UPDATE notification_delivery_jobs SET status='RETRY_SCHEDULED',available_at=CURRENT_TIMESTAMP+($2::text||' seconds')::interval,locked_at=NULL,locked_by=NULL,version=version+1 WHERE id=$1 AND status<>'DELIVERED'`,
      [job.id, retryAfterSeconds],
    );
  });
}

function failureCode(message: string): string {
  return (
    message
      .replace(/[^A-Z0-9_]/gi, '_')
      .slice(0, 80)
      .toUpperCase() || 'DELIVERY_FAILED'
  );
}
async function withTransaction(
  pool: Pool,
  operation: (client: PoolClient) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    await operation(client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
