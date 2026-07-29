import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

import { loadRuntimeConfig } from '@creator-collab/shared';

/**
 * The simulated V1 payout provider is deliberately line-oriented. A locked
 * settlement line is paid at most once; failures remain retryable without
 * revisiting completed beneficiaries.
 */
@Injectable()
export class SettlementWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SettlementWorkerService.name);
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
    if (this.running || !this.pool) return;
    this.running = true;
    try {
      for (let count = 0; count < 20; count += 1) {
        const accepted = await this.autoAcceptOne(this.pool);
        if (!accepted) break;
      }
      for (let count = 0; count < 20; count += 1) {
        const processed = await this.processOne(this.pool);
        if (!processed) break;
      }
    } catch (error) {
      this.logger.error('settlement worker pass failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.running = false;
    }
  }

  private async autoAcceptOne(pool: Pool): Promise<boolean> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const found = await client.query<AutoAcceptanceRow>(`SELECT c.id, c.task_id, p.verified_at FROM collaborations c JOIN LATERAL (SELECT verified_at FROM publications WHERE collaboration_id = c.id AND status = 'VERIFIED' ORDER BY created_at DESC LIMIT 1) p ON true LEFT JOIN settlements s ON s.collaboration_id = c.id WHERE c.status = 'AWAITING_ACCEPTANCE' AND p.verified_at <= CURRENT_TIMESTAMP - INTERVAL '72 hours' AND s.id IS NULL AND NOT EXISTS (SELECT 1 FROM payment_stages ps WHERE ps.collaboration_id = c.id) AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.collaboration_id = c.id AND d.status = 'OPEN') ORDER BY p.verified_at FOR UPDATE OF c SKIP LOCKED LIMIT 1`);
      const collaboration = found.rows[0];
      if (!collaboration) { await client.query('COMMIT'); return false; }
      const version = await client.query<CommercialVersionRow>(`SELECT cv.id, cv.version, cv.hash, cv.snapshot FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1 FOR UPDATE`, [collaboration.id]);
      const commercial = version.rows[0];
      const allocations = await client.query<AllocationRow>(`SELECT fa.id, fa.price_item_id, fa.beneficiary_organization_id, fa.type::text AS allocation_type, fa.amount_minor::text, fa.currency, pi.type::text AS price_type, pi.visibility_scope::text AS price_visibility_scope, o.type::text AS organization_type FROM fund_allocations fa JOIN price_items pi ON pi.id = fa.price_item_id JOIN organizations o ON o.id = fa.beneficiary_organization_id WHERE fa.collaboration_id = $1 ORDER BY fa.created_at, fa.id FOR UPDATE`, [collaboration.id]);
      if (!commercial || allocations.rows.length === 0) throw new Error('automatic settlement is missing its frozen commercial snapshot or allocation');
      const settlementId = randomUUID();
      const snapshot = { schemaVersion: 1, automatic: true, commercialVersion: commercial, allocations: allocations.rows.map(allocationSnapshot) };
      await client.query(`INSERT INTO settlements (id, collaboration_id, commercial_version_id, snapshot, accepted_at) VALUES ($1,$2,$3,$4::jsonb,CURRENT_TIMESTAMP)`, [settlementId, collaboration.id, commercial.id, JSON.stringify(snapshot)]);
      for (const group of groupedAllocations(allocations.rows)) {
        await client.query(`INSERT INTO settlement_lines (id, settlement_id, beneficiary_organization_id, type, amount_minor, currency, snapshot) VALUES ($1,$2,$3,$4::"SettlementLineType",$5::bigint,$6,$7::jsonb)`, [randomUUID(), settlementId, group.beneficiaryOrganizationId, group.type, group.amountMinor.toString(), group.currency, JSON.stringify({ allocationIds: group.allocations.map((row) => row.id), allocations: group.allocations.map(allocationSnapshot) })]);
      }
      await client.query(`UPDATE collaborations SET status = 'SETTLING', version = version + 1 WHERE id = $1`, [collaboration.id]);
      await writeOutboxEvent(client, 'result.auto-accepted', 'Settlement', settlementId, 1, { collaborationId: collaboration.id, verifiedAt: collaboration.verified_at.toISOString(), worker: true });
      await client.query('COMMIT'); return true;
    } catch (error) {
      await client.query('ROLLBACK'); throw error;
    } finally { client.release(); }
  }

  private async processOne(pool: Pool): Promise<boolean> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const line = await client.query<SettlementLineRow>(`SELECT sl.id, sl.settlement_id, sl.amount_minor::text, sl.currency, sl.version, c.task_id FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id JOIN collaborations c ON c.id = s.collaboration_id WHERE sl.status IN ('PENDING','FAILED') AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.collaboration_id = c.id AND d.status = 'OPEN') ORDER BY sl.created_at FOR UPDATE OF sl SKIP LOCKED LIMIT 1`);
      const row = line.rows[0];
      if (!row) { await client.query('COMMIT'); return false; }
      const key = `worker:settlement-line:${row.id}:v${row.version}`;
      const escrow = await client.query<EscrowRow>(`SELECT funded_amount_minor::text, released_amount_minor::text, refunded_amount_minor::text, currency FROM escrow_balances WHERE task_id = $1 FOR UPDATE`, [row.task_id]);
      const balance = escrow.rows[0];
      const failed = !balance || balance.currency !== row.currency || BigInt(balance.funded_amount_minor) - BigInt(balance.released_amount_minor) - BigInt(balance.refunded_amount_minor) < BigInt(row.amount_minor);
      if (failed) {
        await client.query(`INSERT INTO settlement_attempts (id, settlement_line_id, idempotency_key, status, failure_code) VALUES ($1,$2,$3,'FAILED','ESCROW_RELEASE_INSUFFICIENT')`, [randomUUID(), row.id, key]);
        await client.query(`UPDATE settlement_lines SET status = 'FAILED', version = version + 1 WHERE id = $1`, [row.id]);
      } else {
        const attempt = randomUUID();
        await client.query(`INSERT INTO settlement_attempts (id, settlement_line_id, idempotency_key, status, provider_reference) VALUES ($1,$2,$3,'SUCCEEDED',$4)`, [attempt, row.id, key, `simulated:${attempt}`]);
        await client.query(`UPDATE escrow_balances SET released_amount_minor = released_amount_minor + $2::bigint, version = version + 1 WHERE task_id = $1`, [row.task_id, row.amount_minor]);
        await client.query(`INSERT INTO escrow_ledger_entries (id, task_id, type, amount_minor, currency) VALUES ($1,$2,'RELEASE_DEBIT',$3::bigint,$4)`, [randomUUID(), row.task_id, row.amount_minor, row.currency]);
        await client.query(`UPDATE settlement_lines SET status = 'COMPLETED', version = version + 1 WHERE id = $1`, [row.id]);
      }
      const statuses = await client.query<{ status: string }>(`SELECT status::text FROM settlement_lines WHERE settlement_id = $1 FOR UPDATE`, [row.settlement_id]);
      const status = statuses.rows.every((item) => item.status === 'COMPLETED') ? 'COMPLETED' : statuses.rows.some((item) => item.status === 'COMPLETED') ? 'PARTIALLY_SETTLED' : 'FAILED';
      await client.query(`UPDATE settlements SET status = $2::"SettlementStatus", version = version + 1 WHERE id = $1`, [row.settlement_id, status]);
      if (status === 'COMPLETED' || status === 'PARTIALLY_SETTLED') await client.query(`UPDATE collaborations SET status = $2::"CollaborationStatus", version = version + 1 WHERE id = (SELECT collaboration_id FROM settlements WHERE id = $1) AND status = 'SETTLING'`, [row.settlement_id, status === 'COMPLETED' ? 'SETTLED' : 'PARTIALLY_SETTLED']);
      await writeOutboxEvent(client, failed ? 'settlement.line-failed' : 'settlement.line-completed', 'SettlementLine', row.id, row.version + 1, { settlementId: row.settlement_id, worker: true });
      await client.query('COMMIT'); return true;
    } catch (error) {
      await client.query('ROLLBACK'); throw error;
    } finally { client.release(); }
  }
}

async function writeOutboxEvent(client: { query: (text: string, values?: unknown[]) => Promise<unknown> }, eventType: string, aggregateType: string, aggregateId: string, aggregateVersion: number, payload: object): Promise<void> {
  const eventId = randomUUID();
  await client.query(`INSERT INTO domain_events (id, event_type, aggregate_type, aggregate_id, aggregate_version, payload, trace_id) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'worker-settlement')`, [eventId, eventType, aggregateType, aggregateId, aggregateVersion, JSON.stringify(payload)]);
  await client.query(`INSERT INTO outbox_events (id, domain_event_id, event_type, aggregate_type, aggregate_id, payload) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`, [randomUUID(), eventId, eventType, aggregateType, aggregateId, JSON.stringify(payload)]);
}

interface SettlementLineRow { id: string; settlement_id: string; amount_minor: string; currency: string; version: number; task_id: string }
interface EscrowRow { funded_amount_minor: string; released_amount_minor: string; refunded_amount_minor: string; currency: string }
interface AutoAcceptanceRow { id: string; task_id: string; verified_at: Date }
interface CommercialVersionRow { id: string; version: number; hash: string; snapshot: unknown }
interface AllocationRow { id: string; price_item_id: string; beneficiary_organization_id: string; allocation_type: string; amount_minor: string; currency: string; price_type: string; price_visibility_scope: string; organization_type: string }

function allocationSnapshot(row: AllocationRow) { return { id: row.id, priceItemId: row.price_item_id, type: row.allocation_type, priceType: row.price_type, priceVisibilityScope: row.price_visibility_scope, beneficiaryOrganizationId: row.beneficiary_organization_id, amountMinor: row.amount_minor, currency: row.currency }; }
function groupedAllocations(rows: AllocationRow[]): Array<{ beneficiaryOrganizationId: string; type: string; currency: string; amountMinor: bigint; allocations: AllocationRow[] }> {
  const grouped = new Map<string, { beneficiaryOrganizationId: string; type: string; currency: string; amountMinor: bigint; allocations: AllocationRow[] }>();
  for (const row of rows) {
    const type = row.organization_type === 'CREATOR' ? 'CREATOR' : row.organization_type === 'MCN' ? 'MCN' : row.organization_type === 'PLATFORM' ? 'PLATFORM' : null;
    if (!type) throw new Error('invalid settlement beneficiary');
    const key = `${row.beneficiary_organization_id}:${row.currency}`;
    const current = grouped.get(key);
    if (current) { current.amountMinor += BigInt(row.amount_minor); current.allocations.push(row); }
    else grouped.set(key, { beneficiaryOrganizationId: row.beneficiary_organization_id, type, currency: row.currency, amountMinor: BigInt(row.amount_minor), allocations: [row] });
  }
  return [...grouped.values()];
}
