import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { loadRuntimeConfig } from '@creator-collab/shared';

const actionableOfferStatuses = "('MERCHANT_PROPOSED','CREATOR_COUNTERED','MERCHANT_ACCEPTED')";

/** Bounded zero-money cleanup for never-accepted Phase 14 selections. */
@Injectable()
export class NegotiationExpiryWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NegotiationExpiryWorkerService.name);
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
      for (let index = 0; index < 20 && await this.expireOneOffer(this.pool); index += 1);
      for (let index = 0; index < 20 && await this.expireOneSelection(this.pool); index += 1);
    } catch (error) {
      this.logger.error('negotiation expiry worker pass failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.running = false;
    }
  }
  private async expireOneOffer(pool: Pool): Promise<boolean> {
    return withTransaction(pool, async (client) => {
      const found = await client.query<{ offer_id: string; collaboration_id: string }>(
        `SELECT o.id offer_id,c.id collaboration_id FROM commercial_offers o
         JOIN collaborations c ON c.id=o.collaboration_id
         WHERE o.status IN ${actionableOfferStatuses} AND o.expires_at<=CURRENT_TIMESTAMP
           AND c.status='SELECTED'
         ORDER BY o.expires_at,o.id FOR UPDATE OF o,c SKIP LOCKED LIMIT 1`,
      );
      const row = found.rows[0];
      if (!row) return false;
      await client.query(`UPDATE commercial_offers SET status='EXPIRED',decided_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=$1`, [row.offer_id]);
      const release = await close(client, row.collaboration_id, 'OFFER_EXPIRED', row.offer_id);
      await outbox(client, 'negotiation.offer-expired', 'Collaboration', row.collaboration_id, release.collaborationVersion, { offerId: row.offer_id, releaseId: release.id, worker: true });
      return true;
    });
  }
  private async expireOneSelection(pool: Pool): Promise<boolean> {
    return withTransaction(pool, async (client) => {
      const found = await client.query<{ collaboration_id: string }>(
        `SELECT c.id collaboration_id FROM collaborations c
         WHERE c.status='SELECTED' AND c.selection_expires_at<=CURRENT_TIMESTAMP
           AND NOT EXISTS (SELECT 1 FROM commercial_offers o WHERE o.collaboration_id=c.id AND o.status IN ${actionableOfferStatuses})
         ORDER BY c.selection_expires_at,c.id FOR UPDATE SKIP LOCKED LIMIT 1`,
      );
      const row = found.rows[0];
      if (!row) return false;
      const release = await close(client, row.collaboration_id, 'SELECTION_EXPIRED');
      await outbox(client, 'negotiation.selection-expired', 'Collaboration', row.collaboration_id, release.collaborationVersion, { releaseId: release.id, worker: true });
      return true;
    });
  }
}

async function close(client: PoolClient, collaborationId: string, reason: string, offerId?: string): Promise<{ id: string; collaborationVersion: number }> {
  const collaboration = (await client.query<{ id: string; task_id: string; creator_organization_id: string; status: string; version: number }>(`SELECT id,task_id,creator_organization_id,status::text,version FROM collaborations WHERE id=$1 FOR UPDATE`, [collaborationId])).rows[0];
  if (!collaboration || collaboration.status !== 'SELECTED') throw new Error('negotiation is not closable');
  const facts = await client.query(`SELECT 1 FROM fund_allocations WHERE collaboration_id=$1 UNION ALL SELECT 1 FROM payment_stages WHERE collaboration_id=$1 UNION ALL SELECT 1 FROM settlements WHERE collaboration_id=$1 LIMIT 1`, [collaboration.id]);
  if (facts.rows[0]) throw new Error('negotiation release has financial facts');
  const application = (await client.query<{ id: string; status: string; version: number }>(`SELECT id,status::text,version FROM applications WHERE task_id=$1 AND creator_organization_id=$2 FOR UPDATE`, [collaboration.task_id, collaboration.creator_organization_id])).rows[0];
  if (!application || application.status !== 'SELECTED') throw new Error('negotiation release application state invalid');
  const task = (await client.query<{ id: string; capacity: number; status: string; version: number }>(`SELECT id,capacity,status::text,version FROM tasks WHERE id=$1 FOR UPDATE`, [collaboration.task_id])).rows[0];
  if (!task) throw new Error('task not found');
  const releaseId = randomUUID();
  await client.query(`INSERT INTO collaboration_selection_releases (id,collaboration_id,application_id,task_id,commercial_offer_id,reason,collaboration_version_before,application_version_before,task_version_before,released_by_worker) VALUES ($1,$2,$3,$4,$5,$6::"CollaborationSelectionReleaseReason",$7,$8,$9,true)`, [releaseId,collaboration.id,application.id,task.id,offerId??null,reason,collaboration.version,application.version,task.version]);
  const next = (await client.query<{ version: number }>(`UPDATE collaborations SET status='NEGOTIATION_CLOSED',version=version+1 WHERE id=$1 RETURNING version`, [collaboration.id])).rows[0];
  await client.query(`UPDATE applications SET status='APPLIED',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1`, [application.id]);
  const selected = Number((await client.query<{ count: string }>(`SELECT COUNT(*)::text count FROM collaborations WHERE task_id=$1 AND status IN ('SELECTED','IN_PROGRESS')`, [task.id])).rows[0]?.count ?? '0');
  const status = task.status === 'CLOSED' ? 'CLOSED' : selected >= task.capacity ? 'FULL' : 'RECRUITING';
  await client.query(`UPDATE tasks SET status=$2::"TaskStatus",version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1`, [task.id,status]);
  if (!next) throw new Error('negotiation close failed');
  return { id: releaseId, collaborationVersion: next.version };
}

async function withTransaction(pool: Pool, operation: (client: PoolClient) => Promise<boolean>): Promise<boolean> {
  const client = await pool.connect();
  try { await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
async function outbox(client: PoolClient,eventType:string,aggregateType:string,aggregateId:string,aggregateVersion:number,payload:object):Promise<void>{const eventId=randomUUID();await client.query(`INSERT INTO domain_events (id,event_type,aggregate_type,aggregate_id,aggregate_version,payload,trace_id) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'worker-negotiation-expiry')`,[eventId,eventType,aggregateType,aggregateId,aggregateVersion,JSON.stringify(payload)]);await client.query(`INSERT INTO outbox_events (id,domain_event_id,event_type,aggregate_type,aggregate_id,payload) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,[randomUUID(),eventId,eventType,aggregateType,aggregateId,JSON.stringify(payload)]);}
