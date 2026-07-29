import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import type { SqlExecutor } from '../database/database.service.js';
import { assertNegotiationReleasable } from './negotiation-release.policy.js';

export type NegotiationReleaseReason =
  | 'OFFER_EXPIRED'
  | 'SELECTION_EXPIRED'
  | 'CREATOR_DECLINED'
  | 'MERCHANT_REJECTED_COUNTEROFFER'
  | 'MCN_TERM_REJECTED';

export interface NegotiationReleaseDto {
  id: string;
  collaborationId: string;
  applicationId: string;
  taskId: string;
  reason: NegotiationReleaseReason;
  collaborationVersion: number;
  applicationVersion: number;
  taskVersion: number;
  taskStatus: string;
  releasedAt: string;
}

interface CollaborationRow extends QueryResultRow {
  id: string;
  task_id: string;
  creator_organization_id: string;
  status: string;
  version: number;
}
interface ApplicationRow extends QueryResultRow { id: string; status: string; version: number }
interface TaskRow extends QueryResultRow { id: string; capacity: number; status: string; version: number }

// The only Phase 15 path that returns an unaccepted selection to the marketplace.
// It deliberately has no input for money, CommercialVersion, allocation or settlement.
export async function closeSelectedNegotiation(
  tx: SqlExecutor,
  input: {
    collaborationId: string;
    reason: NegotiationReleaseReason;
    commercialOfferId?: string;
    releasedByUserId?: string;
    releasedByWorker: boolean;
  },
): Promise<NegotiationReleaseDto> {
  const collaboration = await queryOne<CollaborationRow>(
    tx,
    `SELECT id,task_id,creator_organization_id,status::text,version
     FROM collaborations WHERE id=$1 FOR UPDATE`,
    [input.collaborationId],
    'COLLABORATION_NOT_FOUND',
    404,
  );
  const fundedFacts = await tx.query<{ has_facts: boolean } & QueryResultRow>(
    `SELECT EXISTS(SELECT 1 FROM fund_allocations WHERE collaboration_id=$1)
         OR EXISTS(SELECT 1 FROM payment_stages WHERE collaboration_id=$1)
         OR EXISTS(SELECT 1 FROM settlements WHERE collaboration_id=$1) AS has_facts`,
    [collaboration.id],
  );
  if (input.commercialOfferId) {
    const offer = await tx.query<QueryResultRow>(
      'SELECT id FROM commercial_offers WHERE id=$1 AND collaboration_id=$2 FOR KEY SHARE',
      [input.commercialOfferId, collaboration.id],
    );
    if (!offer.rows[0]) throw conflict('COMMERCIAL_OFFER_NOT_FOUND', '报价不属于该合作');
  }
  const application = await queryOne<ApplicationRow>(
    tx,
    `SELECT id,status::text,version FROM applications
     WHERE task_id=$1 AND creator_organization_id=$2 FOR UPDATE`,
    [collaboration.task_id, collaboration.creator_organization_id],
    'APPLICATION_NOT_FOUND',
    409,
  );
  assertNegotiationReleasable({
    collaborationStatus: collaboration.status,
    applicationStatus: application.status,
    hasFinancialFacts: fundedFacts.rows[0]?.has_facts ?? false,
  });
  const task = await queryOne<TaskRow>(
    tx,
    'SELECT id,capacity,status::text,version FROM tasks WHERE id=$1 FOR UPDATE',
    [collaboration.task_id],
    'TASK_NOT_FOUND',
    404,
  );
  const existing = await tx.query<QueryResultRow>(
    'SELECT id FROM collaboration_selection_releases WHERE collaboration_id=$1 FOR UPDATE',
    [collaboration.id],
  );
  if (existing.rows[0]) throw conflict('NEGOTIATION_ALREADY_CLOSED', '该选择已关闭');

  const releaseId = randomUUID();
  const released = await tx.query<{ released_at: Date } & QueryResultRow>(
    `INSERT INTO collaboration_selection_releases
       (id,collaboration_id,application_id,task_id,commercial_offer_id,reason,
        collaboration_version_before,application_version_before,task_version_before,
        released_by_user_id,released_by_worker)
     VALUES ($1,$2,$3,$4,$5,$6::"CollaborationSelectionReleaseReason",$7,$8,$9,$10,$11)
     RETURNING released_at`,
    [
      releaseId, collaboration.id, application.id, task.id, input.commercialOfferId ?? null,
      input.reason, collaboration.version, application.version, task.version,
      input.releasedByUserId ?? null, input.releasedByWorker,
    ],
  );
  const nextCollaboration = await tx.query<CollaborationRow>(
    `UPDATE collaborations SET status='NEGOTIATION_CLOSED',version=version+1 WHERE id=$1
     RETURNING id,task_id,creator_organization_id,status::text,version`,
    [collaboration.id],
  );
  const nextApplication = await tx.query<ApplicationRow>(
    `UPDATE applications SET status='APPLIED',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1
     RETURNING id,status::text,version`,
    [application.id],
  );
  const count = await tx.query<{ selected_count: string } & QueryResultRow>(
    `SELECT COUNT(*)::text selected_count FROM collaborations
     WHERE task_id=$1 AND status IN ('SELECTED','IN_PROGRESS')`,
    [task.id],
  );
  const selected = Number(requiredRow(count.rows[0], 'TASK_CAPACITY_COUNT_FAILED').selected_count);
  const targetStatus = task.status === 'CLOSED' ? 'CLOSED' : selected >= task.capacity ? 'FULL' : 'RECRUITING';
  const nextTask = await tx.query<TaskRow>(
    `UPDATE tasks SET status=$2::"TaskStatus",version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1
     RETURNING id,capacity,status::text,version`,
    [task.id, targetStatus],
  );
  const closedCollaboration = requiredRow(nextCollaboration.rows[0], 'NEGOTIATION_CLOSE_FAILED');
  const reopenedApplication = requiredRow(nextApplication.rows[0], 'NEGOTIATION_RELEASE_APPLICATION_UPDATE_FAILED');
  const updatedTask = requiredRow(nextTask.rows[0], 'NEGOTIATION_RELEASE_TASK_UPDATE_FAILED');
  return {
    id: releaseId,
    collaborationId: closedCollaboration.id,
    applicationId: reopenedApplication.id,
    taskId: task.id,
    reason: input.reason,
    collaborationVersion: closedCollaboration.version,
    applicationVersion: reopenedApplication.version,
    taskVersion: updatedTask.version,
    taskStatus: updatedTask.status,
    releasedAt: requiredRow(released.rows[0], 'NEGOTIATION_RELEASE_CREATE_FAILED').released_at.toISOString(),
  };
}

async function queryOne<T extends QueryResultRow>(
  tx: SqlExecutor,
  sql: string,
  values: readonly unknown[],
  code: string,
  status = 409,
): Promise<T> {
  const result = await tx.query<T>(sql, values);
  return requiredRow(result.rows[0], code, status);
}

function requiredRow<T>(value: T | undefined, code: string, status = 409): T {
  if (!value) throw new DomainError({ code, title: '操作无法完成', status });
  return value;
}

function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
