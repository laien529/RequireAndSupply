import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';

import { DomainError } from '@creator-collab/shared';

import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import { assertExpectedVersion, hashRequest, readIdempotency, writeEventAuditAndIdempotency } from '../organizations/organizations.service.js';
import { assertManualAssessment, type AssessmentTag } from './creator-roster.policy.js';

type RecordStatus = 'ACTIVE' | 'ARCHIVED';

interface RecordRow extends QueryResultRow {
  id: string; mcn_organization_id: string; creator_organization_id: string | null; display_name: string;
  contact_reference: string | null; profile_note: string | null; status: RecordStatus; version: number;
  archived_at: Date | null; created_at: Date;
}
interface AssessmentRow extends QueryResultRow {
  id: string; mcn_creator_record_id: string; tag: AssessmentTag; reason: string;
  related_collaboration_id: string | null; assessed_by_user_id: string; created_at: Date;
}

export interface McnCreatorAssessmentDto {
  id: string; tag: AssessmentTag; reason: string; relatedCollaborationId: string | null;
  assessedByUserId: string; createdAt: string;
}
export interface McnCreatorRecordDto {
  id: string; displayName: string; contactReference: string | null; profileNote: string | null;
  status: RecordStatus; version: number; creatorOrganizationId: string | null;
  registeredOnPlatform: boolean; archivedAt: string | null; createdAt: string;
  assessments: McnCreatorAssessmentDto[];
}
type Action = { actor: RequestActor; context: OrganizationContext; traceId: string; idempotencyKey: string };

@Injectable()
export class McnCreatorRosterService {
  public constructor(private readonly database: DatabaseService) {}

  public async create(input: Action & { displayName: string; creatorOrganizationId?: string; contactReference?: string; profileNote?: string }): Promise<McnCreatorRecordDto> {
    requireMcn(input.context);
    const requestHash = hashRequest({ displayName: input.displayName, creatorOrganizationId: input.creatorOrganizationId, contactReference: input.contactReference, profileNote: input.profileNote });
    const scope = `mcn-creator-record.create:${input.context.organizationId}`;
    return this.database.transaction(async tx => {
      const replay = await readIdempotency<McnCreatorRecordDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      if (input.creatorOrganizationId) await assertCreatorOrganization(tx, input.creatorOrganizationId);
      const result = await tx.query<RecordRow>(`INSERT INTO mcn_creator_records (id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,status::text,version,archived_at,created_at`, [randomUUID(), input.context.organizationId, input.creatorOrganizationId ?? null, input.displayName, input.contactReference ?? null, input.profileNote ?? null, input.actor.userId]);
      const record = requiredRecord(result.rows[0]); const response = { ...recordDto(record), assessments: [] };
      await write(tx, input, record, 'mcn.creator-record.created', 'mcn.creator-record.create', { registeredOnPlatform: Boolean(record.creator_organization_id) }, scope, requestHash, response);
      return response;
    });
  }

  public async list(mcnOrganizationId: string): Promise<McnCreatorRecordDto[]> {
    const records = await this.database.query<RecordRow>(`SELECT id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,status::text,version,archived_at,created_at FROM mcn_creator_records WHERE mcn_organization_id=$1 ORDER BY (status='ACTIVE') DESC,created_at DESC`, [mcnOrganizationId]);
    if (records.rows.length === 0) return [];
    const assessments = await this.database.query<AssessmentRow>(`SELECT id,mcn_creator_record_id,tag::text,reason,related_collaboration_id,assessed_by_user_id,created_at FROM mcn_creator_assessments WHERE mcn_creator_record_id = ANY($1::uuid[]) ORDER BY created_at DESC`, [records.rows.map(row => row.id)]);
    const byRecord = new Map<string, McnCreatorAssessmentDto[]>();
    for (const assessment of assessments.rows) byRecord.set(assessment.mcn_creator_record_id, [...(byRecord.get(assessment.mcn_creator_record_id) ?? []), assessmentDto(assessment)]);
    return records.rows.map(record => ({ ...recordDto(record), assessments: byRecord.get(record.id) ?? [] }));
  }

  public async archive(input: Action & { recordId: string; expectedVersion: number }): Promise<McnCreatorRecordDto> {
    requireMcn(input.context); const requestHash = hashRequest({ recordId: input.recordId, expectedVersion: input.expectedVersion }); const scope = `mcn-creator-record.archive:${input.recordId}`;
    return this.database.transaction(async tx => {
      const replay = await readIdempotency<McnCreatorRecordDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const current = await recordForUpdate(tx, input.recordId, input.context.organizationId); assertExpectedVersion(current.version, input.expectedVersion);
      if (current.status !== 'ACTIVE') throw conflict('MCN_CREATOR_RECORD_STATE_CONFLICT', '当前达人档案不能归档');
      const updated = await tx.query<RecordRow>(`UPDATE mcn_creator_records SET status='ARCHIVED',archived_at=CURRENT_TIMESTAMP,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,status::text,version,archived_at,created_at`, [current.id]);
      const record = requiredRecord(updated.rows[0]); const response = { ...recordDto(record), assessments: await assessmentsFor(tx, record.id) };
      await write(tx, input, record, 'mcn.creator-record.archived', 'mcn.creator-record.archive', {}, scope, requestHash, response); return response;
    });
  }

  public async assess(input: Action & { recordId: string; expectedVersion: number; tag: AssessmentTag; reason: string; relatedCollaborationId?: string }): Promise<McnCreatorAssessmentDto> {
    requireMcn(input.context); assertManualAssessment(input.tag, input.reason); const requestHash = hashRequest({ recordId: input.recordId, expectedVersion: input.expectedVersion, tag: input.tag, reason: input.reason, relatedCollaborationId: input.relatedCollaborationId }); const scope = `mcn-creator-record.assess:${input.recordId}`;
    return this.database.transaction(async tx => {
      const replay = await readIdempotency<McnCreatorAssessmentDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const record = await recordForUpdate(tx, input.recordId, input.context.organizationId); assertExpectedVersion(record.version, input.expectedVersion);
      if (record.status !== 'ACTIVE') throw conflict('MCN_CREATOR_RECORD_STATE_CONFLICT', '归档达人档案不能新增评估');
      if (input.relatedCollaborationId) await assertRelatedCollaboration(tx, input.relatedCollaborationId, input.context.organizationId, record.creator_organization_id);
      const inserted = await tx.query<AssessmentRow>(`INSERT INTO mcn_creator_assessments (id,mcn_creator_record_id,tag,reason,related_collaboration_id,assessed_by_user_id) VALUES ($1,$2,$3::"McnCreatorAssessmentTag",$4,$5,$6) RETURNING id,mcn_creator_record_id,tag::text,reason,related_collaboration_id,assessed_by_user_id,created_at`, [randomUUID(), record.id, input.tag, input.reason, input.relatedCollaborationId ?? null, input.actor.userId]);
      const assessment = requiredAssessment(inserted.rows[0]);
      const updated = await tx.query<RecordRow>(`UPDATE mcn_creator_records SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,status::text,version,archived_at,created_at`, [record.id]);
      await write(tx, input, requiredRecord(updated.rows[0]), 'mcn.creator-assessment.recorded', 'mcn.creator-record.assess', { tag: assessment.tag, reason: assessment.reason, relatedCollaborationId: assessment.related_collaboration_id }, scope, requestHash, assessmentDto(assessment));
      return assessmentDto(assessment);
    });
  }
}

async function recordForUpdate(tx: SqlExecutor, id: string, mcnId: string): Promise<RecordRow> { const result = await tx.query<RecordRow>(`SELECT id,mcn_organization_id,creator_organization_id,display_name,contact_reference,profile_note,status::text,version,archived_at,created_at FROM mcn_creator_records WHERE id=$1 AND mcn_organization_id=$2 FOR UPDATE`, [id, mcnId]); if (!result.rows[0]) throw new DomainError({ code: 'MCN_CREATOR_RECORD_NOT_FOUND', title: '达人档案不存在', status: 404 }); return result.rows[0]; }
async function assessmentsFor(tx: SqlExecutor, id: string): Promise<McnCreatorAssessmentDto[]> { const result = await tx.query<AssessmentRow>(`SELECT id,mcn_creator_record_id,tag::text,reason,related_collaboration_id,assessed_by_user_id,created_at FROM mcn_creator_assessments WHERE mcn_creator_record_id=$1 ORDER BY created_at DESC`, [id]); return result.rows.map(assessmentDto); }
async function assertCreatorOrganization(tx: SqlExecutor, id: string): Promise<void> { const result = await tx.query<{ type: string; status: string } & QueryResultRow>(`SELECT type::text,status::text FROM organizations WHERE id=$1`, [id]); if (!result.rows[0] || result.rows[0].type !== 'CREATOR' || result.rows[0].status !== 'ACTIVE') throw conflict('CREATOR_ORGANIZATION_INVALID', '达人组织不存在、类型错误或不可用'); }
async function assertRelatedCollaboration(tx: SqlExecutor, collaborationId: string, mcnId: string, creatorId: string | null): Promise<void> { if (!creatorId) throw conflict('MCN_CREATOR_ASSESSMENT_COLLABORATION_UNAVAILABLE', '未注册达人档案不能关联平台合作'); const result = await tx.query<QueryResultRow>(`SELECT c.id FROM collaborations c JOIN creator_management_relations r ON r.id=c.mcn_relation_id WHERE c.id=$1 AND r.mcn_organization_id=$2 AND c.creator_organization_id=$3`, [collaborationId, mcnId, creatorId]); if (!result.rows[0]) throw conflict('MCN_CREATOR_ASSESSMENT_COLLABORATION_UNAVAILABLE', '该合作不属于当前服务商与达人'); }
function recordDto(row: RecordRow): Omit<McnCreatorRecordDto, 'assessments'> { return { id: row.id, displayName: row.display_name, contactReference: row.contact_reference, profileNote: row.profile_note, status: row.status, version: row.version, creatorOrganizationId: row.creator_organization_id, registeredOnPlatform: Boolean(row.creator_organization_id), archivedAt: row.archived_at?.toISOString() ?? null, createdAt: row.created_at.toISOString() }; }
function assessmentDto(row: AssessmentRow): McnCreatorAssessmentDto { return { id: row.id, tag: row.tag, reason: row.reason, relatedCollaborationId: row.related_collaboration_id, assessedByUserId: row.assessed_by_user_id, createdAt: row.created_at.toISOString() }; }
function requiredRecord(row: RecordRow | undefined): RecordRow { if (!row) throw conflict('MCN_CREATOR_RECORD_WRITE_FAILED', '无法写入达人档案'); return row; }
function requiredAssessment(row: AssessmentRow | undefined): AssessmentRow { if (!row) throw conflict('MCN_CREATOR_ASSESSMENT_WRITE_FAILED', '无法写入达人评估'); return row; }
function requireMcn(context: OrganizationContext): void { if (context.organizationType !== 'MCN') throw new DomainError({ code: 'MCN_ORGANIZATION_REQUIRED', title: '该操作必须在 MCN 组织上下文中完成', status: 403 }); }
function conflict(code: string, title: string): DomainError { return new DomainError({ code, title, status: 409 }); }
async function write(tx: SqlExecutor, input: Action, record: RecordRow, eventType: string, action: string, metadata: object, scope: string, requestHash: string, response: object): Promise<void> { await writeEventAuditAndIdempotency(tx, { eventType, aggregateType: 'McnCreatorRecord', aggregateId: record.id, aggregateVersion: record.version, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action, metadata, scope, idempotencyKey: input.idempotencyKey, requestHash, response }); }
