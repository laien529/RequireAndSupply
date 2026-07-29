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
import {
  assertAcceptanceState,
  assertAutoAcceptanceDue,
  assertPublicationSubmissionState,
  assertVerificationState,
  deriveSettlementStatus,
} from './publications.policy.js';
import { assertPublicHttpsUrl } from './public-url.policy.js';

interface ActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
}
interface CollaborationRow extends QueryResultRow {
  id: string;
  task_id: string;
  creator_organization_id: string;
  owner_organization_id: string;
  status: string;
  version: number;
  currency: string;
}
interface PublicationRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  status: string;
  version: number;
  verified_at: Date | null;
  publication_url: string;
  evidence: unknown;
  created_at: Date;
}
interface VersionRow extends QueryResultRow {
  id: string;
  version: number;
  hash: string;
  snapshot: unknown;
}
interface AllocationRow extends QueryResultRow {
  id: string;
  price_item_id: string;
  beneficiary_organization_id: string;
  allocation_type: string;
  amount_minor: string;
  currency: string;
  price_type: string;
  price_visibility_scope: string;
  organization_type: string;
}
interface SettlementRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  commercial_version_id: string;
  status: string;
  snapshot: unknown;
  accepted_at: Date;
  version: number;
  created_at: Date;
}
interface LineRow extends QueryResultRow {
  id: string;
  settlement_id: string;
  beneficiary_organization_id: string;
  type: string;
  amount_minor: string;
  currency: string;
  status: string;
  snapshot: unknown;
  version: number;
  task_id: string;
  settlement_status: string;
}
interface EscrowRow extends QueryResultRow {
  funded_amount_minor: string;
  released_amount_minor: string;
  refunded_amount_minor: string;
  currency: string;
}

export interface PublicationDto {
  id: string;
  collaborationId: string;
  status: string;
  version: number;
  verifiedAt: string | null;
}
export interface SettlementDto {
  id: string;
  collaborationId: string;
  commercialVersionId: string;
  status: string;
  version: number;
  acceptedAt: string;
  lines: SettlementLineDto[];
}
export interface SettlementLineDto {
  id: string;
  beneficiaryOrganizationId: string;
  type: string;
  amountMinor: string;
  currency: string;
  status: string;
  version: number;
}

@Injectable()
export class PublicationsService {
  public constructor(private readonly database: DatabaseService) {}

  public async submit(
    input: ActionInput & {
      collaborationId: string;
      expectedVersion: number;
      publicationUrl: string;
      evidence: Record<string, unknown>;
    },
  ): Promise<PublicationDto> {
    assertPublicHttpsUrl(input.publicationUrl);
    const scope = `publication.submit:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
      publicationUrl: input.publicationUrl,
      evidence: input.evidence,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<PublicationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertPublicationSubmissionState(collaboration.status);
      const saved = await tx.query<PublicationRow>(
        `INSERT INTO publications (id, collaboration_id, submitted_by_user_id, publication_url, evidence) VALUES ($1,$2,$3,$4,$5::jsonb) RETURNING id, collaboration_id, status::text, version, verified_at, publication_url, evidence, created_at`,
        [
          randomUUID(),
          collaboration.id,
          input.actor.userId,
          input.publicationUrl,
          JSON.stringify(input.evidence),
        ],
      );
      await tx.query(
        `UPDATE collaborations SET status = 'PUBLISHED', version = version + 1 WHERE id = $1`,
        [collaboration.id],
      );
      const publication = required(saved.rows[0], 'PUBLICATION_CREATE_FAILED');
      await tx.query(`INSERT INTO publication_url_check_jobs (id, publication_id) VALUES ($1,$2)`, [
        randomUUID(),
        publication.id,
      ]);
      const response = publicationDto(publication);
      await event(
        tx,
        input,
        publication.id,
        publication.version,
        'publication.submitted',
        'publication.submit',
        { collaborationId: collaboration.id },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async getUrlChecks(input: { publicationId: string; context: OrganizationContext }) {
    return this.database.transaction(async (tx) => {
      const publication = await publicationForUpdate(tx, input.publicationId);
      const collaboration = await collaborationForUpdate(tx, publication.collaboration_id);
      await assertPublicationUrlCheckReader(tx, collaboration, input.context);
      const rows = await tx.query<QueryResultRow>(
        `SELECT id,result,final_url,http_status,failure_code,checked_at FROM publication_url_checks WHERE publication_id=$1 ORDER BY checked_at DESC`,
        [publication.id],
      );
      return {
        publicationId: publication.id,
        checks: rows.rows.map((row) => ({
          id: row.id,
          result: row.result,
          finalUrl: row.final_url,
          httpStatus: row.http_status,
          failureCode: row.failure_code,
          checkedAt: row.checked_at.toISOString(),
        })),
      };
    });
  }

  public async verify(
    input: ActionInput & {
      publicationId: string;
      expectedPublicationVersion: number;
      expectedCollaborationVersion: number;
      passed: boolean;
      checkType: string;
      evidence: Record<string, unknown>;
    },
  ): Promise<PublicationDto> {
    const scope = `publication.verify:${input.publicationId}`;
    const requestHash = hashRequest({
      publicationId: input.publicationId,
      expectedPublicationVersion: input.expectedPublicationVersion,
      expectedCollaborationVersion: input.expectedCollaborationVersion,
      passed: input.passed,
      checkType: input.checkType,
      evidence: input.evidence,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<PublicationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      requirePlatform(input.context);
      const publication = await publicationForUpdate(tx, input.publicationId);
      const collaboration = await collaborationForUpdate(tx, publication.collaboration_id);
      assertExpectedVersion(publication.version, input.expectedPublicationVersion);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      assertVerificationState(collaboration.status);
      if (publication.status !== 'SUBMITTED')
        throw conflict('PUBLICATION_STATE_CONFLICT', '发布凭证已经被验证');
      await tx.query(
        `INSERT INTO publication_checks (id, publication_id, checked_by_user_id, check_type, result, evidence) VALUES ($1,$2,$3,$4,$5::"PublicationCheckResult",$6::jsonb)`,
        [
          randomUUID(),
          publication.id,
          input.actor.userId,
          input.checkType,
          input.passed ? 'PASSED' : 'FAILED',
          JSON.stringify(input.evidence),
        ],
      );
      const updated = await tx.query<PublicationRow>(
        `UPDATE publications SET status = $2::"PublicationStatus", version = version + 1, verified_at = CASE WHEN $2 = 'VERIFIED' THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = $1 RETURNING id, collaboration_id, status::text, version, verified_at, publication_url, evidence, created_at`,
        [publication.id, input.passed ? 'VERIFIED' : 'FAILED'],
      );
      await tx.query(
        `UPDATE collaborations SET status = $2::"CollaborationStatus", version = version + 1 WHERE id = $1`,
        [collaboration.id, input.passed ? 'AWAITING_ACCEPTANCE' : 'APPROVED_TO_PUBLISH'],
      );
      if (input.passed) {
        await tx.query(
          `UPDATE payment_stages SET triggered_at = CURRENT_TIMESTAMP, version = version + 1
           WHERE collaboration_id = $1 AND type = 'RESULT_ACCEPTED' AND status = 'PENDING'`,
          [collaboration.id],
        );
      }
      const result = required(updated.rows[0], 'PUBLICATION_VERIFY_FAILED');
      const response = publicationDto(result);
      await event(
        tx,
        input,
        result.id,
        result.version,
        input.passed ? 'publication.verified' : 'publication.failed',
        'publication.verify',
        { collaborationId: collaboration.id, checkType: input.checkType },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async acceptResult(
    input: ActionInput & { collaborationId: string; expectedVersion: number },
  ): Promise<SettlementDto> {
    return this.accept(input, 'merchant');
  }

  public async autoAcceptResult(
    input: ActionInput & { collaborationId: string; expectedVersion: number },
  ): Promise<SettlementDto> {
    return this.accept(input, 'automatic');
  }

  private async accept(
    input: ActionInput & { collaborationId: string; expectedVersion: number },
    mode: 'merchant' | 'automatic',
  ): Promise<SettlementDto> {
    const scope = `result.accept:${mode}:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<SettlementDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      if (mode === 'merchant') requireBrand(collaboration, input.context);
      else requirePlatform(input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertAcceptanceState(collaboration.status);
      await assertNoOpenDispute(tx, collaboration.id);
      const staged = await tx.query<QueryResultRow>(
        `SELECT id FROM payment_stages WHERE collaboration_id = $1 FOR KEY SHARE`,
        [collaboration.id],
      );
      if (staged.rows[0])
        throw conflict('PAYMENT_STAGE_ACCEPTANCE_REQUIRED', '多阶段合作必须验收对应付款阶段');
      const publication = await latestVerifiedPublicationForUpdate(tx, collaboration.id);
      if (mode === 'automatic') assertAutoAcceptanceDue(publication.verified_at, new Date());
      const settlement = await createSettlement(
        tx,
        collaboration,
        publication.verified_at ?? new Date(),
      );
      await tx.query(
        `UPDATE collaborations SET status = 'SETTLING', version = version + 1 WHERE id = $1`,
        [collaboration.id],
      );
      const response = await settlementDto(tx, settlement);
      await event(
        tx,
        input,
        settlement.id,
        settlement.version,
        mode === 'merchant' ? 'result.accepted' : 'result.auto-accepted',
        `result.${mode}-accept`,
        { collaborationId: collaboration.id, publicationId: publication.id },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async executeSettlementLine(
    input: ActionInput & { lineId: string; expectedVersion: number; simulateFailure: boolean },
  ): Promise<SettlementLineDto> {
    const scope = `settlement.line.execute:${input.lineId}`;
    const requestHash = hashRequest({
      lineId: input.lineId,
      expectedVersion: input.expectedVersion,
      simulateFailure: input.simulateFailure,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<SettlementLineDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      requirePlatform(input.context);
      const line = await settlementLineForUpdate(tx, input.lineId);
      assertExpectedVersion(line.version, input.expectedVersion);
      await assertNoOpenDisputeForSettlementLine(tx, line.id);
      if (line.status !== 'PENDING' && line.status !== 'FAILED')
        throw conflict('SETTLEMENT_LINE_STATE_CONFLICT', '结算行当前不能执行');
      const attemptId = randomUUID();
      if (input.simulateFailure) {
        await tx.query(
          `INSERT INTO settlement_attempts (id, settlement_line_id, idempotency_key, status, failure_code) VALUES ($1,$2,$3,'FAILED','SIMULATED_PROVIDER_FAILURE')`,
          [attemptId, line.id, input.idempotencyKey],
        );
        await tx.query(
          `UPDATE settlement_lines SET status = 'FAILED', version = version + 1 WHERE id = $1`,
          [line.id],
        );
      } else {
        const escrow = await escrowForUpdate(tx, line.task_id);
        const available =
          BigInt(escrow.funded_amount_minor) -
          BigInt(escrow.released_amount_minor) -
          BigInt(escrow.refunded_amount_minor);
        if (escrow.currency !== line.currency || available < BigInt(line.amount_minor))
          throw conflict('ESCROW_RELEASE_INSUFFICIENT', '托管可释放资金不足');
        await tx.query(
          `INSERT INTO settlement_attempts (id, settlement_line_id, idempotency_key, status, provider_reference) VALUES ($1,$2,$3,'SUCCEEDED',$4)`,
          [attemptId, line.id, input.idempotencyKey, `simulated:${attemptId}`],
        );
        await tx.query(
          `UPDATE escrow_balances SET released_amount_minor = released_amount_minor + $2::bigint, version = version + 1 WHERE task_id = $1`,
          [line.task_id, line.amount_minor],
        );
        await tx.query(
          `INSERT INTO escrow_ledger_entries (id, task_id, type, amount_minor, currency) VALUES ($1,$2,'RELEASE_DEBIT',$3::bigint,$4)`,
          [randomUUID(), line.task_id, line.amount_minor, line.currency],
        );
        await tx.query(
          `UPDATE settlement_lines SET status = 'COMPLETED', version = version + 1 WHERE id = $1`,
          [line.id],
        );
      }
      const statuses = await tx.query<{ status: string } & QueryResultRow>(
        `SELECT status::text FROM settlement_lines WHERE settlement_id = $1 FOR UPDATE`,
        [line.settlement_id],
      );
      const status = deriveSettlementStatus(statuses.rows.map((row) => row.status));
      await tx.query(
        `UPDATE settlements SET status = $2::"SettlementStatus", version = version + 1 WHERE id = $1`,
        [line.settlement_id, status],
      );
      if (status === 'COMPLETED' || status === 'PARTIALLY_SETTLED')
        await tx.query(
          `UPDATE collaborations SET status = $2::"CollaborationStatus", version = version + 1 WHERE id = (SELECT collaboration_id FROM settlements WHERE id = $1) AND status = 'SETTLING'`,
          [line.settlement_id, status === 'COMPLETED' ? 'SETTLED' : 'PARTIALLY_SETTLED'],
        );
      const current = await settlementLineForUpdate(tx, line.id);
      const response = lineDto(current);
      await event(
        tx,
        input,
        current.id,
        current.version,
        input.simulateFailure ? 'settlement.line-failed' : 'settlement.line-completed',
        'settlement.line.execute',
        { settlementId: current.settlement_id, attemptId },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async getSettlement(input: {
    settlementId: string;
    context: OrganizationContext;
  }): Promise<SettlementDto> {
    return this.database.transaction(async (tx) => {
      const settlement = await settlementForUpdate(tx, input.settlementId);
      const collaboration = await collaborationForUpdate(tx, settlement.collaboration_id);
      assertSettlementReader(collaboration, input.context);
      const dto = await settlementDto(tx, settlement);
      return {
        ...dto,
        lines: dto.lines.filter((line) =>
          lineVisible(line, input.context, collaboration.owner_organization_id),
        ),
      };
    });
  }

  public async getMcnIncome(input: {
    context: OrganizationContext;
  }): Promise<{ organizationId: string; lines: SettlementLineDto[]; totalAmountMinor: string }> {
    if (input.context.organizationType !== 'MCN')
      throw new DomainError({
        code: 'MCN_INCOME_ACCESS_DENIED',
        title: '仅 MCN 可查询本组织收益',
        status: 403,
      });
    return this.database.transaction(async (tx) => {
      const rows = await tx.query<LineRow>(
        `SELECT sl.id, sl.settlement_id, sl.beneficiary_organization_id, sl.type::text, sl.amount_minor::text, sl.currency, sl.status::text, sl.snapshot, sl.version, c.task_id, s.status::text AS settlement_status FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id JOIN collaborations c ON c.id = s.collaboration_id WHERE sl.beneficiary_organization_id = $1 ORDER BY sl.created_at`,
        [input.context.organizationId],
      );
      return {
        organizationId: input.context.organizationId,
        lines: rows.rows.map(lineDto),
        totalAmountMinor: rows.rows
          .reduce((sum, line) => sum + BigInt(line.amount_minor), 0n)
          .toString(),
      };
    });
  }
}

async function createSettlement(
  tx: SqlExecutor,
  collaboration: CollaborationRow,
  acceptedAt: Date,
): Promise<SettlementRow> {
  const existing = await tx.query<SettlementRow>(
    `SELECT id, collaboration_id, commercial_version_id, status::text, snapshot, accepted_at, version, created_at FROM settlements WHERE collaboration_id = $1 FOR UPDATE`,
    [collaboration.id],
  );
  if (existing.rows[0]) return existing.rows[0];
  const version = await currentCommercialVersionForUpdate(tx, collaboration.id);
  const allocations = await tx.query<AllocationRow>(
    `SELECT fa.id, fa.price_item_id, fa.beneficiary_organization_id, fa.type::text AS allocation_type, fa.amount_minor::text, fa.currency, pi.type::text AS price_type, pi.visibility_scope::text AS price_visibility_scope, o.type::text AS organization_type FROM fund_allocations fa JOIN price_items pi ON pi.id = fa.price_item_id JOIN organizations o ON o.id = fa.beneficiary_organization_id WHERE fa.collaboration_id = $1 ORDER BY fa.created_at, fa.id FOR UPDATE`,
    [collaboration.id],
  );
  if (allocations.rows.length === 0)
    throw conflict('SETTLEMENT_ALLOCATION_NOT_FOUND', '没有可结算的冻结资金分配');
  const settlementId = randomUUID();
  const snapshot = {
    schemaVersion: 1,
    commercialVersion: {
      id: version.id,
      version: version.version,
      hash: version.hash,
      snapshot: version.snapshot,
    },
    allocations: allocations.rows.map(allocationSnapshot),
  };
  const inserted = await tx.query<SettlementRow>(
    `INSERT INTO settlements (id, collaboration_id, commercial_version_id, snapshot, accepted_at) VALUES ($1,$2,$3,$4::jsonb,$5) RETURNING id, collaboration_id, commercial_version_id, status::text, snapshot, accepted_at, version, created_at`,
    [settlementId, collaboration.id, version.id, JSON.stringify(snapshot), acceptedAt],
  );
  for (const group of groupAllocations(allocations.rows)) {
    await tx.query(
      `INSERT INTO settlement_lines (id, settlement_id, beneficiary_organization_id, type, amount_minor, currency, snapshot) VALUES ($1,$2,$3,$4::"SettlementLineType",$5::bigint,$6,$7::jsonb)`,
      [
        randomUUID(),
        settlementId,
        group.beneficiaryOrganizationId,
        group.type,
        group.amountMinor.toString(),
        group.currency,
        JSON.stringify({
          allocationIds: group.allocations.map((row) => row.id),
          allocations: group.allocations.map(allocationSnapshot),
        }),
      ],
    );
  }
  return required(inserted.rows[0], 'SETTLEMENT_CREATE_FAILED');
}

function groupAllocations(rows: AllocationRow[]): Array<{
  beneficiaryOrganizationId: string;
  type: string;
  currency: string;
  amountMinor: bigint;
  allocations: AllocationRow[];
}> {
  const groups = new Map<
    string,
    {
      beneficiaryOrganizationId: string;
      type: string;
      currency: string;
      amountMinor: bigint;
      allocations: AllocationRow[];
    }
  >();
  for (const row of rows) {
    const type =
      row.organization_type === 'CREATOR'
        ? 'CREATOR'
        : row.organization_type === 'MCN'
          ? 'MCN'
          : row.organization_type === 'PLATFORM'
            ? 'PLATFORM'
            : null;
    if (!type) throw conflict('SETTLEMENT_BENEFICIARY_INVALID', '结算受益组织类型无效');
    const key = `${row.beneficiary_organization_id}:${row.currency}`;
    const current = groups.get(key);
    if (current) {
      current.amountMinor += BigInt(row.amount_minor);
      current.allocations.push(row);
    } else
      groups.set(key, {
        beneficiaryOrganizationId: row.beneficiary_organization_id,
        type,
        currency: row.currency,
        amountMinor: BigInt(row.amount_minor),
        allocations: [row],
      });
  }
  return [...groups.values()];
}

function allocationSnapshot(row: AllocationRow) {
  return {
    id: row.id,
    priceItemId: row.price_item_id,
    type: row.allocation_type,
    priceType: row.price_type,
    priceVisibilityScope: row.price_visibility_scope,
    beneficiaryOrganizationId: row.beneficiary_organization_id,
    amountMinor: row.amount_minor,
    currency: row.currency,
  };
}
async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> {
  const result = await tx.query<CollaborationRow>(
    `SELECT c.id, c.task_id, c.creator_organization_id, c.status::text, c.version, campaign.owner_organization_id, task.currency FROM collaborations c JOIN campaigns campaign ON campaign.id = c.campaign_id JOIN tasks task ON task.id = c.task_id WHERE c.id = $1 FOR UPDATE`,
    [id],
  );
  return required(result.rows[0], 'COLLABORATION_NOT_FOUND', 404);
}
async function publicationForUpdate(tx: SqlExecutor, id: string): Promise<PublicationRow> {
  const result = await tx.query<PublicationRow>(
    `SELECT id, collaboration_id, status::text, version, verified_at, publication_url, evidence, created_at FROM publications WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return required(result.rows[0], 'PUBLICATION_NOT_FOUND', 404);
}
async function latestVerifiedPublicationForUpdate(
  tx: SqlExecutor,
  collaborationId: string,
): Promise<PublicationRow> {
  const result = await tx.query<PublicationRow>(
    `SELECT id, collaboration_id, status::text, version, verified_at, publication_url, evidence, created_at FROM publications WHERE collaboration_id = $1 AND status = 'VERIFIED' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [collaborationId],
  );
  return required(result.rows[0], 'PUBLICATION_NOT_VERIFIED', 409);
}
async function currentCommercialVersionForUpdate(
  tx: SqlExecutor,
  collaborationId: string,
): Promise<VersionRow> {
  const result = await tx.query<VersionRow>(
    `SELECT cv.id, cv.version, cv.hash, cv.snapshot FROM commercial_agreements ca JOIN commercial_versions cv ON cv.commercial_agreement_id = ca.id WHERE ca.collaboration_id = $1 ORDER BY cv.version DESC LIMIT 1 FOR UPDATE`,
    [collaborationId],
  );
  return required(result.rows[0], 'COMMERCIAL_VERSION_NOT_FOUND', 409);
}
async function settlementForUpdate(tx: SqlExecutor, id: string): Promise<SettlementRow> {
  const result = await tx.query<SettlementRow>(
    `SELECT id, collaboration_id, commercial_version_id, status::text, snapshot, accepted_at, version, created_at FROM settlements WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return required(result.rows[0], 'SETTLEMENT_NOT_FOUND', 404);
}
async function settlementLineForUpdate(tx: SqlExecutor, id: string): Promise<LineRow> {
  const result = await tx.query<LineRow>(
    `SELECT sl.id, sl.settlement_id, sl.beneficiary_organization_id, sl.type::text, sl.amount_minor::text, sl.currency, sl.status::text, sl.snapshot, sl.version, c.task_id, s.status::text AS settlement_status FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id JOIN collaborations c ON c.id = s.collaboration_id WHERE sl.id = $1 FOR UPDATE`,
    [id],
  );
  return required(result.rows[0], 'SETTLEMENT_LINE_NOT_FOUND', 404);
}
async function escrowForUpdate(tx: SqlExecutor, taskId: string): Promise<EscrowRow> {
  const result = await tx.query<EscrowRow>(
    `SELECT funded_amount_minor::text, released_amount_minor::text, refunded_amount_minor::text, currency FROM escrow_balances WHERE task_id = $1 FOR UPDATE`,
    [taskId],
  );
  return required(result.rows[0], 'ESCROW_NOT_FOUND', 409);
}
async function assertNoOpenDispute(tx: SqlExecutor, collaborationId: string): Promise<void> {
  const result = await tx.query<QueryResultRow>(
    `SELECT id FROM disputes WHERE collaboration_id = $1 AND status = 'OPEN' FOR KEY SHARE`,
    [collaborationId],
  );
  if (result.rows[0])
    throw conflict('DISPUTE_SETTLEMENT_BLOCKED', '争议处理期间不能自动验收或创建结算');
}
async function assertNoOpenDisputeForSettlementLine(
  tx: SqlExecutor,
  lineId: string,
): Promise<void> {
  const result = await tx.query<QueryResultRow>(
    `SELECT d.id FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id JOIN disputes d ON d.collaboration_id = s.collaboration_id WHERE sl.id = $1 AND d.status = 'OPEN' FOR KEY SHARE OF d`,
    [lineId],
  );
  if (result.rows[0]) throw conflict('DISPUTE_SETTLEMENT_BLOCKED', '争议处理期间不能执行结算行');
}
async function settlementDto(tx: SqlExecutor, settlement: SettlementRow): Promise<SettlementDto> {
  const lines = await tx.query<LineRow>(
    `SELECT sl.id, sl.settlement_id, sl.beneficiary_organization_id, sl.type::text, sl.amount_minor::text, sl.currency, sl.status::text, sl.snapshot, sl.version, c.task_id, s.status::text AS settlement_status FROM settlement_lines sl JOIN settlements s ON s.id = sl.settlement_id JOIN collaborations c ON c.id = s.collaboration_id WHERE sl.settlement_id = $1 ORDER BY sl.created_at, sl.id`,
    [settlement.id],
  );
  return {
    id: settlement.id,
    collaborationId: settlement.collaboration_id,
    commercialVersionId: settlement.commercial_version_id,
    status: settlement.status,
    version: settlement.version,
    acceptedAt: settlement.accepted_at.toISOString(),
    lines: lines.rows.map(lineDto),
  };
}
function publicationDto(row: PublicationRow): PublicationDto {
  return {
    id: row.id,
    collaborationId: row.collaboration_id,
    status: row.status,
    version: row.version,
    verifiedAt: row.verified_at?.toISOString() ?? null,
  };
}
function lineDto(row: LineRow): SettlementLineDto {
  return {
    id: row.id,
    beneficiaryOrganizationId: row.beneficiary_organization_id,
    type: row.type,
    amountMinor: row.amount_minor,
    currency: row.currency,
    status: row.status,
    version: row.version,
  };
}
function lineVisible(
  line: SettlementLineDto,
  context: OrganizationContext,
  brandId: string,
): boolean {
  return (
    context.organizationType === 'PLATFORM' ||
    line.beneficiaryOrganizationId === context.organizationId ||
    (context.organizationType === 'BRAND' &&
      context.organizationId === brandId &&
      line.type !== 'MCN')
  );
}
async function assertPublicationUrlCheckReader(
  tx: SqlExecutor,
  row: CollaborationRow,
  context: OrganizationContext,
): Promise<void> {
  if (
    context.organizationType === 'PLATFORM' ||
    (context.organizationType === 'BRAND' &&
      context.organizationId === row.owner_organization_id) ||
    (context.organizationType === 'CREATOR' &&
      context.organizationId === row.creator_organization_id)
  )
    return;
  const participant = await tx.query<QueryResultRow>(
    `SELECT 1 FROM collaboration_participants WHERE collaboration_id=$1 AND organization_id=$2`,
    [row.id, context.organizationId],
  );
  if (!participant.rows[0])
    throw new DomainError({
      code: 'PUBLICATION_CHECK_ACCESS_DENIED',
      title: '无权查看发布链接检查',
      status: 403,
    });
}
function assertSettlementReader(row: CollaborationRow, context: OrganizationContext): void {
  if (
    context.organizationType === 'PLATFORM' ||
    (context.organizationType === 'BRAND' &&
      context.organizationId === row.owner_organization_id) ||
    (context.organizationType === 'CREATOR' &&
      context.organizationId === row.creator_organization_id) ||
    context.organizationType === 'MCN'
  )
    return;
  throw new DomainError({ code: 'SETTLEMENT_ACCESS_DENIED', title: '无权查看结算', status: 403 });
}
function requireCreator(row: CollaborationRow, context: OrganizationContext): void {
  if (
    context.organizationType !== 'CREATOR' ||
    context.organizationId !== row.creator_organization_id
  )
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '仅合作达人可提交发布凭证',
      status: 403,
    });
}
function requireBrand(row: CollaborationRow, context: OrganizationContext): void {
  if (context.organizationType !== 'BRAND' || context.organizationId !== row.owner_organization_id)
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '仅项目商家可验收结果',
      status: 403,
    });
}
function requirePlatform(context: OrganizationContext): void {
  if (context.organizationType !== 'PLATFORM')
    throw new DomainError({
      code: 'PLATFORM_ACCESS_REQUIRED',
      title: '仅平台可执行此操作',
      status: 403,
    });
}
async function event(
  tx: SqlExecutor,
  input: ActionInput,
  aggregateId: string,
  aggregateVersion: number,
  eventType: string,
  action: string,
  metadata: object,
  scope: string,
  requestHash: string,
  response: object,
): Promise<void> {
  await writeEventAuditAndIdempotency(tx, {
    eventType,
    aggregateType: eventType.startsWith('publication.')
      ? 'Publication'
      : eventType.startsWith('settlement.')
        ? 'SettlementLine'
        : 'Settlement',
    aggregateId,
    aggregateVersion,
    actorUserId: input.actor.userId,
    organizationId: input.context.organizationId,
    traceId: input.traceId,
    action,
    metadata,
    scope,
    idempotencyKey: input.idempotencyKey,
    requestHash,
    response,
  });
}
function required<T>(value: T | undefined, code: string, status = 500): T {
  if (!value) throw new DomainError({ code, title: '请求处理失败', status });
  return value;
}
function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
