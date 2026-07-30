import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { createLogRecord, loadRuntimeConfig } from '@creator-collab/shared';

const consumers = [
  'inbox-projection',
  'campaign-progress-projection',
  'credit-metrics-projection',
  'marketplace-task-search-projection',
] as const;
export const outboxBatchSize = 20;
interface OutboxRow extends QueryResultRow {
  id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  occurred_at: Date;
  attempts: number;
}

@Injectable()
export class OutboxConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxConsumerService.name);
  private readonly workerId = `outbox:${randomUUID()}`;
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
  public async runOnce(): Promise<void> {
    if (this.running || !this.pool) return;
    this.running = true;
    let count = 0;
    try {
      for (; count < outboxBatchSize; count += 1) {
        const event = await claim(this.pool, this.workerId);
        if (!event) break;
        await this.consume(event);
      }
      if (count)
        this.logger.log(
          JSON.stringify(
            createLogRecord(
              'outbox.batch.completed',
              { traceId: 'worker-outbox' },
              { count, workerId: this.workerId },
            ),
          ),
        );
    } finally {
      this.running = false;
    }
  }
  private async consume(event: OutboxRow): Promise<void> {
    if (!this.pool) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      await processOnce(client, consumers[0], event, projectInbox);
      await processOnce(client, consumers[1], event, projectProgress);
      await processOnce(client, consumers[2], event, projectCredit);
      await processOnce(client, consumers[3], event, projectMarketplaceTaskSearch);
      await client.query(
        `UPDATE outbox_events SET published_at=CURRENT_TIMESTAMP,locked_at=NULL,locked_by=NULL,last_error=NULL,last_error_at=NULL WHERE id=$1 AND published_at IS NULL`,
        [event.id],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      const message = error instanceof Error ? error.message.slice(0, 1000) : 'unknown error';
      const seconds = outboxRetryDelaySeconds(event.attempts);
      await this.pool.query(
        `UPDATE outbox_events SET available_at=CURRENT_TIMESTAMP+($2::text||' seconds')::interval,locked_at=NULL,locked_by=NULL,last_error=$3,last_error_at=CURRENT_TIMESTAMP WHERE id=$1 AND published_at IS NULL`,
        [event.id, seconds, message],
      );
      this.logger.error(
        JSON.stringify(
          createLogRecord(
            'outbox.event.failed',
            { traceId: 'worker-outbox' },
            {
              eventId: event.id,
              attempts: event.attempts,
              retryAfterSeconds: seconds,
              error: message,
            },
          ),
        ),
      );
    } finally {
      client.release();
    }
  }
}

async function claim(pool: Pool, workerId: string): Promise<OutboxRow | undefined> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query<OutboxRow>(
      `SELECT id,event_type,aggregate_type,aggregate_id,occurred_at,attempts FROM outbox_events WHERE published_at IS NULL AND available_at<=CURRENT_TIMESTAMP AND (locked_at IS NULL OR locked_at<CURRENT_TIMESTAMP-INTERVAL '120 seconds') ORDER BY occurred_at,id FOR UPDATE SKIP LOCKED LIMIT 1`,
    );
    const row = found.rows[0];
    if (!row) {
      await client.query('COMMIT');
      return undefined;
    }
    const claimed = await client.query<OutboxRow>(
      `UPDATE outbox_events SET attempts=attempts+1,locked_at=CURRENT_TIMESTAMP,locked_by=$2 WHERE id=$1 RETURNING id,event_type,aggregate_type,aggregate_id,occurred_at,attempts`,
      [row.id, workerId],
    );
    await client.query('COMMIT');
    return claimed.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
async function processOnce(
  client: PoolClient,
  consumer: string,
  event: OutboxRow,
  projection: (c: PoolClient, e: OutboxRow) => Promise<void>,
): Promise<void> {
  const inserted = await client.query(
    `INSERT INTO processed_events(id,consumer_name,event_id) VALUES($1,$2,$3) ON CONFLICT(consumer_name,event_id) DO NOTHING RETURNING id`,
    [randomUUID(), consumer, event.id],
  );
  if (inserted.rows[0]) await projection(client, event);
}
async function projectInbox(client: PoolClient, event: OutboxRow): Promise<void> {
  for (const userId of await usersFor(client, event)) {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO notifications(id,outbox_event_id,user_id,type,title,payload) VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT(outbox_event_id,user_id,type) DO NOTHING RETURNING id`,
      [
        randomUUID(),
        event.id,
        userId,
        event.event_type,
        title(event.event_type),
        JSON.stringify({
          aggregateType: event.aggregate_type,
          aggregateId: event.aggregate_id,
          occurredAt: event.occurred_at.toISOString(),
        }),
      ],
    );
    if (inserted.rows[0]) {
      await client.query(
        `INSERT INTO user_inbox_entries(id,user_id,notification_id) VALUES($1,$2,$3)`,
        [randomUUID(), userId, inserted.rows[0].id],
      );
      await scheduleDelivery(client, inserted.rows[0].id, userId);
    }
  }
}
async function scheduleDelivery(
  client: PoolClient,
  notificationId: string,
  userId: string,
): Promise<void> {
  const preference = (
    await client.query<{
      email: string;
      email_enabled: boolean;
      push_enabled: boolean;
      push_endpoint: string | null;
    }>(
      `SELECT u.email,COALESCE(p.email_enabled,true) email_enabled,COALESCE(p.push_enabled,false) push_enabled,p.push_endpoint FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE u.id=$1`,
      [userId],
    )
  ).rows[0];
  if (!preference) return;
  const channels: Array<[string, string]> = preference.email_enabled
    ? [['EMAIL', preference.email]]
    : [];
  if (preference.push_enabled && preference.push_endpoint)
    channels.push(['PUSH', preference.push_endpoint]);
  for (const [channel, destination] of channels)
    await client.query(
      `INSERT INTO notification_delivery_jobs(id,notification_id,channel,destination) VALUES($1,$2,$3,$4) ON CONFLICT(notification_id,channel) DO NOTHING`,
      [randomUUID(), notificationId, channel, destination],
    );
}
async function projectProgress(client: PoolClient, event: OutboxRow): Promise<void> {
  const campaignId = await campaignFor(client, event);
  if (!campaignId) return;
  const row = (
    await client.query<{
      tasks: string;
      recruiting: string;
      full: string;
      collaborations: string;
      active: string;
      settled: string;
      disputed: string;
    }>(
      `SELECT (SELECT count(*) FROM tasks WHERE campaign_id=$1)::text tasks,(SELECT count(*) FROM tasks WHERE campaign_id=$1 AND status='RECRUITING')::text recruiting,(SELECT count(*) FROM tasks WHERE campaign_id=$1 AND status='FULL')::text full,(SELECT count(*) FROM collaborations WHERE campaign_id=$1)::text collaborations,(SELECT count(*) FROM collaborations WHERE campaign_id=$1 AND status IN('IN_PROGRESS','CONTENT_SUBMITTED','REVISION_REQUIRED','APPROVED_TO_PUBLISH','PUBLISHED','VERIFYING','AWAITING_ACCEPTANCE','SETTLING'))::text active,(SELECT count(*) FROM collaborations WHERE campaign_id=$1 AND status IN('SETTLED','PARTIALLY_SETTLED'))::text settled,(SELECT count(*) FROM collaborations WHERE campaign_id=$1 AND status='DISPUTED')::text disputed`,
      [campaignId],
    )
  ).rows[0];
  if (!row) return;
  await client.query(
    `INSERT INTO campaign_progress_projections(campaign_id,task_count,recruiting_task_count,full_task_count,collaboration_count,active_collaboration_count,settled_collaboration_count,disputed_collaboration_count,last_event_occurred_at) VALUES($1,$2::int,$3::int,$4::int,$5::int,$6::int,$7::int,$8::int,$9) ON CONFLICT(campaign_id) DO UPDATE SET task_count=EXCLUDED.task_count,recruiting_task_count=EXCLUDED.recruiting_task_count,full_task_count=EXCLUDED.full_task_count,collaboration_count=EXCLUDED.collaboration_count,active_collaboration_count=EXCLUDED.active_collaboration_count,settled_collaboration_count=EXCLUDED.settled_collaboration_count,disputed_collaboration_count=EXCLUDED.disputed_collaboration_count,last_event_occurred_at=GREATEST(campaign_progress_projections.last_event_occurred_at,EXCLUDED.last_event_occurred_at),version=campaign_progress_projections.version+1,updated_at=CURRENT_TIMESTAMP`,
    [
      campaignId,
      row.tasks,
      row.recruiting,
      row.full,
      row.collaborations,
      row.active,
      row.settled,
      row.disputed,
      event.occurred_at,
    ],
  );
}
async function projectCredit(client: PoolClient, event: OutboxRow): Promise<void> {
  for (const organizationId of await organizationsFor(client, event)) {
    const row = (
      await client.query<{ completed: string; disputed: string; verified: string }>(
        `SELECT (SELECT count(DISTINCT c.id) FROM collaboration_participants cp JOIN collaborations c ON c.id=cp.collaboration_id WHERE cp.organization_id=$1 AND c.status IN('SETTLED','PARTIALLY_SETTLED'))::text completed,(SELECT count(DISTINCT c.id) FROM collaboration_participants cp JOIN collaborations c ON c.id=cp.collaboration_id WHERE cp.organization_id=$1 AND c.status='DISPUTED')::text disputed,(SELECT count(DISTINCT p.id) FROM collaboration_participants cp JOIN publications p ON p.collaboration_id=cp.collaboration_id WHERE cp.organization_id=$1 AND p.status='VERIFIED')::text verified`,
        [organizationId],
      )
    ).rows[0];
    if (!row) continue;
    const score = Math.max(
      0,
      Math.min(
        1000,
        500 + Number(row.completed) * 50 + Number(row.verified) * 20 - Number(row.disputed) * 80,
      ),
    );
    await client.query(
      `INSERT INTO organization_credit_metrics(organization_id,completed_collaboration_count,disputed_collaboration_count,verified_publication_count,score,last_event_occurred_at) VALUES($1,$2::int,$3::int,$4::int,$5,$6) ON CONFLICT(organization_id) DO UPDATE SET completed_collaboration_count=EXCLUDED.completed_collaboration_count,disputed_collaboration_count=EXCLUDED.disputed_collaboration_count,verified_publication_count=EXCLUDED.verified_publication_count,score=EXCLUDED.score,last_event_occurred_at=GREATEST(organization_credit_metrics.last_event_occurred_at,EXCLUDED.last_event_occurred_at),version=organization_credit_metrics.version+1,updated_at=CURRENT_TIMESTAMP`,
      [organizationId, row.completed, row.disputed, row.verified, score, event.occurred_at],
    );
  }
}
async function projectMarketplaceTaskSearch(client: PoolClient, event: OutboxRow): Promise<void> {
  for (const taskId of await tasksFor(client, event)) {
    const row = (
      await client.query<{
        task_id: string;
        campaign_id: string;
        title: string;
        creator_fee_amount_minor: string;
        currency: string;
        capacity: number;
        available_slots: number;
        requirements: unknown;
        is_recruiting: boolean;
        is_escrow_funded: boolean;
      }>(
        `SELECT t.id task_id,t.campaign_id,t.title,t.creator_fee_amount_minor::text,t.currency,t.capacity,
          GREATEST(t.capacity-selected.selected_count,0) available_slots,
          COALESCE(jsonb_agg(jsonb_build_object('type',r.type::text,'title',r.title,'detail',r.detail,'required',r.required) ORDER BY r.sort_order) FILTER (WHERE r.id IS NOT NULL),'[]'::jsonb) requirements,
          t.status='RECRUITING' is_recruiting,
          COALESCE(e.funded_amount_minor>e.released_amount_minor+e.refunded_amount_minor,false) is_escrow_funded
         FROM tasks t
         LEFT JOIN escrow_balances e ON e.task_id=t.id
         LEFT JOIN LATERAL (SELECT COUNT(*)::int selected_count FROM collaborations c WHERE c.task_id=t.id AND c.status IN ('SELECTED','IN_PROGRESS')) selected ON true
         LEFT JOIN task_requirements r ON r.task_id=t.id
         WHERE t.id=$1
         GROUP BY t.id,e.funded_amount_minor,e.released_amount_minor,e.refunded_amount_minor,selected.selected_count`,
        [taskId],
      )
    ).rows[0];
    if (!row) continue;
    await client.query(
      `INSERT INTO marketplace_task_search_projections(task_id,campaign_id,title,creator_fee_amount_minor,currency,capacity,available_slots,requirements,is_recruiting,is_escrow_funded,last_event_occurred_at)
       VALUES($1,$2,$3,$4::bigint,$5,$6,$7,$8::jsonb,$9,$10,$11)
       ON CONFLICT(task_id) DO UPDATE SET campaign_id=EXCLUDED.campaign_id,title=EXCLUDED.title,creator_fee_amount_minor=EXCLUDED.creator_fee_amount_minor,currency=EXCLUDED.currency,capacity=EXCLUDED.capacity,available_slots=EXCLUDED.available_slots,requirements=EXCLUDED.requirements,is_recruiting=EXCLUDED.is_recruiting,is_escrow_funded=EXCLUDED.is_escrow_funded,last_event_occurred_at=GREATEST(marketplace_task_search_projections.last_event_occurred_at,EXCLUDED.last_event_occurred_at),version=marketplace_task_search_projections.version+1,updated_at=CURRENT_TIMESTAMP`,
      [
        row.task_id,
        row.campaign_id,
        row.title,
        row.creator_fee_amount_minor,
        row.currency,
        row.capacity,
        row.available_slots,
        JSON.stringify(row.requirements),
        row.is_recruiting,
        row.is_escrow_funded,
        event.occurred_at,
      ],
    );
  }
}
async function campaignFor(client: PoolClient, event: OutboxRow): Promise<string | undefined> {
  const sql =
    event.aggregate_type === 'Campaign'
      ? 'SELECT id FROM campaigns WHERE id=$1'
      : event.aggregate_type === 'Task'
        ? 'SELECT campaign_id id FROM tasks WHERE id=$1'
        : `SELECT c.campaign_id id FROM collaborations c WHERE c.id=COALESCE((SELECT collaboration_id FROM disputes WHERE id=$1),(SELECT collaboration_id FROM publications WHERE id=$1),(SELECT s.collaboration_id FROM settlement_lines sl JOIN settlements s ON s.id=sl.settlement_id WHERE sl.id=$1),$1::uuid)`;
  return (await client.query<{ id: string }>(sql, [event.aggregate_id])).rows[0]?.id;
}
async function tasksFor(client: PoolClient, event: OutboxRow): Promise<string[]> {
  let sql: string;
  switch (event.aggregate_type) {
    case 'Task':
      sql = 'SELECT id FROM tasks WHERE id=$1';
      break;
    case 'Campaign':
      sql = 'SELECT id FROM tasks WHERE campaign_id=$1';
      break;
    case 'FundingOrder':
      sql = 'SELECT task_id id FROM funding_orders WHERE id=$1';
      break;
    case 'Application':
      sql = 'SELECT task_id id FROM applications WHERE id=$1';
      break;
    case 'Invitation':
      sql = 'SELECT task_id id FROM invitations WHERE id=$1';
      break;
    case 'Collaboration':
      sql = 'SELECT task_id id FROM collaborations WHERE id=$1';
      break;
    case 'Publication':
      sql = 'SELECT c.task_id id FROM publications p JOIN collaborations c ON c.id=p.collaboration_id WHERE p.id=$1';
      break;
    case 'Dispute':
      sql = 'SELECT c.task_id id FROM disputes d JOIN collaborations c ON c.id=d.collaboration_id WHERE d.id=$1';
      break;
    case 'Settlement':
      sql = 'SELECT c.task_id id FROM settlements s JOIN collaborations c ON c.id=s.collaboration_id WHERE s.id=$1';
      break;
    case 'SettlementLine':
      sql = 'SELECT c.task_id id FROM settlement_lines sl JOIN settlements s ON s.id=sl.settlement_id JOIN collaborations c ON c.id=s.collaboration_id WHERE sl.id=$1';
      break;
    case 'ChangeProposal':
      sql = 'SELECT c.task_id id FROM change_proposals cp JOIN collaborations c ON c.id=cp.collaboration_id WHERE cp.id=$1';
      break;
    default:
      return [];
  }
  return (await client.query<{ id: string }>(sql, [event.aggregate_id])).rows.map((row) => row.id);
}
async function organizationsFor(client: PoolClient, event: OutboxRow): Promise<string[]> {
  const campaign = await campaignFor(client, event);
  if (campaign)
    return (
      await client.query<{ id: string }>(
        `SELECT DISTINCT organization_id id FROM campaign_participants WHERE campaign_id=$1 UNION SELECT DISTINCT cp.organization_id id FROM collaboration_participants cp JOIN collaborations c ON c.id=cp.collaboration_id WHERE c.campaign_id=$1`,
        [campaign],
      )
    ).rows.map((x) => x.id);
  if (event.aggregate_type === 'Organization') return [event.aggregate_id];
  return [];
}
async function usersFor(client: PoolClient, event: OutboxRow): Promise<string[]> {
  const organizations = await organizationsFor(client, event);
  if (!organizations.length) return [];
  return (
    await client.query<{ id: string }>(
      'SELECT DISTINCT user_id id FROM memberships WHERE organization_id=ANY($1::uuid[]) AND status=$2',
      [organizations, 'ACTIVE'],
    )
  ).rows.map((x) => x.id);
}
export function outboxRetryDelaySeconds(attempts: number): number {
  return Math.min(300, 2 ** Math.min(attempts, 8));
}
function title(type: string): string {
  return (
    {
      'publication.verified': '发布结果已通过平台验证',
      'result.accepted': '合作结果已验收',
      'result.auto-accepted': '合作结果已自动验收',
      'settlement.line-completed': '结算款项已处理',
      'dispute.opened': '合作已进入争议处理',
      'commercial.change-proposed': '有新的商业变更待处理',
    }[type] ?? `合作动态：${type}`
  );
}
