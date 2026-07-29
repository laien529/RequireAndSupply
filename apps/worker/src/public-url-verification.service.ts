import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { Pool, type QueryResultRow } from 'pg';
import { createLogRecord, loadRuntimeConfig } from '@creator-collab/shared';

export const publicUrlCheckBatchSize = 20;
export function publicUrlCheckRetryDelaySeconds(attempts: number): number {
  return Math.min(3_600, 2 ** Math.min(attempts, 12));
}

interface Job extends QueryResultRow {
  id: string;
  publication_id: string;
  publication_url: string;
  attempts: number;
}
interface Check {
  result: 'AVAILABLE' | 'UNAVAILABLE' | 'RETRYABLE_FAILURE';
  finalUrl?: string;
  httpStatus?: number;
  failureCode?: string;
}

@Injectable()
export class PublicUrlVerificationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PublicUrlVerificationService.name);
  private readonly workerId = `public-url-check:${randomUUID()}`;
  private pool?: Pool;
  private timer?: NodeJS.Timeout;
  private running = false;
  public onModuleInit(): void {
    this.pool = new Pool({ connectionString: loadRuntimeConfig().DATABASE_URL, max: 8 });
    this.timer = setInterval(() => void this.runOnce(), 1_000);
    void this.runOnce();
  }
  public async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.pool?.end();
  }
  private async runOnce(): Promise<void> {
    if (this.running || !this.pool) return;
    this.running = true;
    try {
      for (let count = 0; count < publicUrlCheckBatchSize; count += 1) {
        const job = await claim(this.pool, this.workerId);
        if (!job) break;
        await this.check(job);
      }
    } finally {
      this.running = false;
    }
  }
  private async check(job: Job): Promise<void> {
    if (!this.pool) return;
    const check = await inspectPublicUrl(job.publication_url);
    await persist(this.pool, job, check);
    this.logger.log(
      JSON.stringify(
        createLogRecord(
          'publication.url.checked',
          { traceId: 'worker-public-url' },
          {
            publicationId: job.publication_id,
            attempt: job.attempts,
            result: check.result,
            httpStatus: check.httpStatus ?? null,
            failureCode: check.failureCode ?? null,
          },
        ),
      ),
    );
  }
}

async function claim(pool: Pool, workerId: string): Promise<Job | undefined> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query<Job>(
      `SELECT j.id,j.publication_id,p.publication_url,j.attempts FROM publication_url_check_jobs j JOIN publications p ON p.id=j.publication_id WHERE j.status IN ('PENDING','RETRY_SCHEDULED') AND j.available_at<=CURRENT_TIMESTAMP AND (j.locked_at IS NULL OR j.locked_at<CURRENT_TIMESTAMP-INTERVAL '120 seconds') AND p.status='SUBMITTED' ORDER BY j.available_at,j.created_at FOR UPDATE SKIP LOCKED LIMIT 1`,
    );
    const job = found.rows[0];
    if (!job) {
      await client.query('COMMIT');
      return undefined;
    }
    const updated = await client.query<Job>(
      `UPDATE publication_url_check_jobs SET attempts=attempts+1,locked_at=CURRENT_TIMESTAMP,locked_by=$2,version=version+1 WHERE id=$1 RETURNING id,publication_id,attempts`,
      [job.id, workerId],
    );
    await client.query('COMMIT');
    return { ...job, ...updated.rows[0]! };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function persist(pool: Pool, job: Job, check: Check): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    await client.query(
      `INSERT INTO publication_url_checks(id,publication_id,result,final_url,http_status,failure_code) VALUES($1,$2,$3,$4,$5,$6)`,
      [
        randomUUID(),
        job.publication_id,
        check.result,
        check.finalUrl ?? null,
        check.httpStatus ?? null,
        check.failureCode ?? null,
      ],
    );
    if (check.result === 'RETRYABLE_FAILURE') {
      await client.query(
        `UPDATE publication_url_check_jobs SET status='RETRY_SCHEDULED',available_at=CURRENT_TIMESTAMP+($2::text||' seconds')::interval,locked_at=NULL,locked_by=NULL,version=version+1 WHERE id=$1`,
        [job.id, publicUrlCheckRetryDelaySeconds(job.attempts)],
      );
    } else
      await client.query(
        `UPDATE publication_url_check_jobs SET status='COMPLETED',locked_at=NULL,locked_by=NULL,version=version+1 WHERE id=$1`,
        [job.id],
      );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function inspectPublicUrl(raw: string): Promise<Check> {
  try {
    let url = new URL(raw);
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      await assertResolvablePublicHost(url);
      const response = await fetch(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      const status = response.status;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (status >= 300 && status < 400 && location) {
        url = new URL(location, url);
        if (url.protocol !== 'https:')
          return { result: 'UNAVAILABLE', failureCode: 'REDIRECT_NOT_HTTPS' };
        continue;
      }
      if (status >= 200 && status < 300)
        return { result: 'AVAILABLE', finalUrl: url.toString(), httpStatus: status };
      if (status >= 500)
        return { result: 'RETRYABLE_FAILURE', httpStatus: status, failureCode: `HTTP_${status}` };
      return { result: 'UNAVAILABLE', httpStatus: status, failureCode: `HTTP_${status}` };
    }
    return { result: 'UNAVAILABLE', failureCode: 'TOO_MANY_REDIRECTS' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN';
    const terminal = message.startsWith('UNSAFE_') || message === 'INVALID_URL';
    return {
      result: terminal ? 'UNAVAILABLE' : 'RETRYABLE_FAILURE',
      failureCode:
        message
          .replace(/[^A-Z0-9_]/gi, '_')
          .slice(0, 80)
          .toUpperCase() || 'URL_CHECK_FAILED',
    };
  }
}

async function assertResolvablePublicHost(url: URL): Promise<void> {
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('INVALID_URL');
  const records = await lookup(url.hostname, { all: true, verbatim: true });
  if (!records.length || records.some((record) => !isPublicAddress(record.address)))
    throw new Error('UNSAFE_URL_TARGET');
}
function isPublicAddress(value: string): boolean {
  if (isIP(value) === 4) {
    const [a, b = -1] = value.split('.').map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const normalized = value.toLowerCase();
  return (
    normalized !== '::1' &&
    !normalized.startsWith('fc') &&
    !normalized.startsWith('fd') &&
    !normalized.startsWith('fe80:')
  );
}
