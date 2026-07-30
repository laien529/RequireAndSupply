import { Injectable } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { AppConfigService } from '../config/app-config.service.js';
import { DatabaseService, type SqlExecutor } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import {
  assertExpectedVersion,
  hashRequest,
  readIdempotency,
  writeEventAuditAndIdempotency,
} from '../organizations/organizations.service.js';
import { assertPublicationApprovable, assertSubmissionState } from './submissions.policy.js';

type SubmissionKind = 'CONTENT' | 'ISSUE_RESOLUTION';
type IssueStatus = 'OPEN' | 'RESOLUTION_SUBMITTED' | 'VERIFIED' | 'CLASSIFIED_AS_NEW_REQUIREMENT';
interface CollaborationRow extends QueryResultRow {
  id: string;
  creator_organization_id: string;
  status: string;
  version: number;
  owner_organization_id: string;
}
interface SnapshotRow extends QueryResultRow {
  id: string;
  snapshot: unknown;
}
interface AuthorizationRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  creator_organization_id: string;
  object_key: string;
  content_type: string;
  expected_sha256: string | null;
  max_size_bytes: string;
  expires_at: Date;
}
interface SubmissionRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  requirement_snapshot_id: string;
  version: number;
  kind: SubmissionKind;
  content_summary: unknown;
  created_at: Date;
}
interface IssueRow extends QueryResultRow {
  id: string;
  collaboration_id: string;
  review_round_id: string;
  severity: string;
  status: IssueStatus;
  version: number;
}
interface CountRow extends QueryResultRow {
  count: string;
}

export interface UploadAuthorizationDto {
  id: string;
  objectKey: string;
  uploadUrl: string;
  uploadToken: string;
  expiresAt: string;
  maxSizeBytes: string;
  contentType: string;
}
export interface SubmissionDto {
  id: string;
  collaborationId: string;
  requirementSnapshotId: string;
  version: number;
  kind: SubmissionKind;
  createdAt: string;
  collaborationStatus: string;
  collaborationVersion: number;
}
export interface ReviewIssueDto {
  id: string;
  severity: string;
  status: IssueStatus;
  version: number;
}
export interface ReviewRoundDto {
  id: string;
  submissionId: string;
  collaborationId: string;
  issues: ReviewIssueDto[];
  collaborationStatus: string;
  collaborationVersion: number;
}
export interface PublicationApprovalDto {
  collaborationId: string;
  status: 'APPROVED_TO_PUBLISH';
  version: number;
}
interface ActionInput {
  actor: RequestActor;
  context: OrganizationContext;
  traceId: string;
  idempotencyKey: string;
}

@Injectable()
export class SubmissionsService {
  public constructor(
    private readonly database: DatabaseService,
    private readonly config: AppConfigService,
  ) {}

  public async authorizeUpload(
    input: ActionInput & {
      collaborationId: string;
      expectedVersion: number;
      contentType: string;
      expectedSha256: string;
      maxSizeBytes: string;
    },
  ): Promise<UploadAuthorizationDto> {
    const scope = `submission.upload-authorize:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
      contentType: input.contentType,
      expectedSha256: input.expectedSha256,
      maxSizeBytes: input.maxSizeBytes,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<UploadAuthorizationDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      if (!['IN_PROGRESS', 'REVISION_REQUIRED'].includes(collaboration.status))
        throw conflict('UPLOAD_AUTHORIZATION_STATE_CONFLICT', '当前合作不能上传内容');
      const id = randomUUID();
      const objectKey = `submissions/${collaboration.id}/${id}`;
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await tx.query(
        'INSERT INTO upload_authorizations (id, collaboration_id, creator_organization_id, object_key, content_type, expected_sha256, max_size_bytes, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7::BIGINT,$8)',
        [
          id,
          collaboration.id,
          input.context.organizationId,
          objectKey,
          input.contentType,
          input.expectedSha256,
          input.maxSizeBytes,
          expiresAt,
        ],
      );
      const response: UploadAuthorizationDto = {
        id,
        objectKey,
        uploadUrl: presignedPutUrl(
          this.config.value,
          objectKey,
          input.contentType,
          input.expectedSha256,
          expiresAt,
        ),
        uploadToken: sha256({ id, objectKey, expiresAt: expiresAt.toISOString() }),
        expiresAt: expiresAt.toISOString(),
        maxSizeBytes: input.maxSizeBytes,
        contentType: input.contentType,
      };
      await event(
        tx,
        input,
        collaboration.id,
        collaboration.version,
        'submission.upload-authorized',
        'submission.authorize-upload',
        { uploadAuthorizationId: id, objectKey },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async submitContent(
    input: ActionInput & {
      collaborationId: string;
      expectedVersion: number;
      kind: SubmissionKind;
      contentSummary: Record<string, unknown>;
      assets: Array<{ uploadAuthorizationId: string; sha256: string; sizeBytes: string }>;
      resolvingIssueIds: string[];
    },
  ): Promise<SubmissionDto> {
    const scope = `submission.create:${input.collaborationId}:${input.kind}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
      kind: input.kind,
      contentSummary: input.contentSummary,
      assets: input.assets,
      resolvingIssueIds: input.resolvingIssueIds,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<SubmissionDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireCreator(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      assertSubmissionState(collaboration.status, input.kind);
      const snapshot = await requirementSnapshot(tx, collaboration.id);
      const authorizations = await uploadAuthorizationsForUpdate(
        tx,
        input.assets.map((asset) => asset.uploadAuthorizationId),
      );
      assertAssets(input, collaboration, authorizations);
      await assertObjectsExist(this.config.value, authorizations, input.assets);
      const reused = await tx.query<CountRow>(
        'SELECT COUNT(*)::text AS count FROM submission_assets WHERE object_key = ANY($1::text[])',
        [[...authorizations.values()].map((authorization) => authorization.object_key)],
      );
      if (Number(required(reused.rows[0], 'SUBMISSION_ASSET_CHECK_FAILED').count) !== 0)
        throw conflict('UPLOAD_AUTHORIZATION_ALREADY_USED', '上传授权已用于其他提交');
      const version = await nextSubmissionVersion(tx, collaboration.id);
      const submissionId = randomUUID();
      await tx.query(
        'INSERT INTO submissions (id, collaboration_id, requirement_snapshot_id, version, kind, content_summary, created_by_user_id) VALUES ($1,$2,$3,$4,$5::"SubmissionKind",$6,$7)',
        [
          submissionId,
          collaboration.id,
          snapshot.id,
          version,
          input.kind,
          JSON.stringify(input.contentSummary),
          input.actor.userId,
        ],
      );
      for (const asset of input.assets) {
        const authorization = authorizations.get(asset.uploadAuthorizationId)!;
        await tx.query(
          'INSERT INTO submission_assets (id, submission_id, object_key, content_type, size_bytes, sha256) VALUES ($1,$2,$3,$4,$5::BIGINT,$6)',
          [
            randomUUID(),
            submissionId,
            authorization.object_key,
            authorization.content_type,
            asset.sizeBytes,
            asset.sha256,
          ],
        );
      }
      if (input.kind === 'ISSUE_RESOLUTION')
        await markIssuesResolutionSubmitted(tx, input, collaboration, submissionId);
      const nextStatus = 'CONTENT_SUBMITTED';
      await tx.query(
        'UPDATE collaborations SET status = $2::"CollaborationStatus", version = version + 1 WHERE id = $1',
        [collaboration.id, nextStatus],
      );
      const next = await collaborationForUpdate(tx, collaboration.id);
      const response: SubmissionDto = {
        id: submissionId,
        collaborationId: collaboration.id,
        requirementSnapshotId: snapshot.id,
        version,
        kind: input.kind,
        createdAt: new Date().toISOString(),
        collaborationStatus: next.status,
        collaborationVersion: next.version,
      };
      await event(
        tx,
        input,
        submissionId,
        version,
        'submission.created',
        'submission.submit-content',
        {
          collaborationId: collaboration.id,
          kind: input.kind,
          requirementSnapshotId: snapshot.id,
          resolvingIssueIds: input.resolvingIssueIds,
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async requestRevision(
    input: ActionInput & {
      submissionId: string;
      expectedCollaborationVersion: number;
      issues: Array<{
        requirementId?: string;
        severity: 'MINOR' | 'MAJOR' | 'CRITICAL';
        title: string;
        detail: string;
      }>;
    },
  ): Promise<ReviewRoundDto> {
    const scope = `review.request-revision:${input.submissionId}`;
    const requestHash = hashRequest({
      submissionId: input.submissionId,
      expectedCollaborationVersion: input.expectedCollaborationVersion,
      issues: input.issues,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ReviewRoundDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const submission = await submissionForUpdate(tx, input.submissionId);
      const collaboration = await collaborationForUpdate(tx, submission.collaboration_id);
      requireBrand(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      if (collaboration.status !== 'CONTENT_SUBMITTED')
        throw conflict('REVIEW_STATE_CONFLICT', '当前合作没有可审核的内容');
      const snapshot = await snapshotById(tx, submission.requirement_snapshot_id);
      const requirementIds = readRequirementIds(snapshot.snapshot);
      const roundId = randomUUID();
      await tx.query(
        'INSERT INTO review_rounds (id, collaboration_id, submission_id, created_by_user_id) VALUES ($1,$2,$3,$4)',
        [roundId, collaboration.id, submission.id, input.actor.userId],
      );
      const issues: ReviewIssueDto[] = [];
      for (const proposed of input.issues) {
        if (proposed.requirementId !== undefined && !requirementIds.has(proposed.requirementId))
          throw conflict('REVIEW_ISSUE_REQUIREMENT_NOT_IN_SNAPSHOT', '新增需求必须走商业变更流程');
        const id = randomUUID();
        await tx.query(
          'INSERT INTO review_issues (id, review_round_id, collaboration_id, requirement_snapshot_id, requirement_id, severity, title, detail) VALUES ($1,$2,$3,$4,$5::UUID,$6::"ReviewIssueSeverity",$7,$8)',
          [
            id,
            roundId,
            collaboration.id,
            snapshot.id,
            proposed.requirementId ?? null,
            proposed.severity,
            proposed.title,
            proposed.detail,
          ],
        );
        await issueEvent(tx, id, submission.id, 'OPENED', null, input);
        issues.push({ id, severity: proposed.severity, status: 'OPEN', version: 1 });
      }
      await tx.query(
        "UPDATE collaborations SET status = 'REVISION_REQUIRED', version = version + 1 WHERE id = $1",
        [collaboration.id],
      );
      const next = await collaborationForUpdate(tx, collaboration.id);
      const response: ReviewRoundDto = {
        id: roundId,
        submissionId: submission.id,
        collaborationId: collaboration.id,
        issues,
        collaborationStatus: next.status,
        collaborationVersion: next.version,
      };
      await event(
        tx,
        input,
        roundId,
        1,
        'review.revision-requested',
        'review.request-revision',
        {
          collaborationId: collaboration.id,
          submissionId: submission.id,
          issueCount: issues.length,
        },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  public async verifyIssue(
    input: ActionInput & {
      reviewIssueId: string;
      expectedIssueVersion: number;
      expectedCollaborationVersion: number;
      note?: string;
    },
  ): Promise<ReviewIssueDto> {
    return this.changeIssue(input, 'VERIFIED');
  }
  public async rejectIssueResolution(
    input: ActionInput & {
      reviewIssueId: string;
      expectedIssueVersion: number;
      expectedCollaborationVersion: number;
      note?: string;
    },
  ): Promise<ReviewIssueDto> {
    return this.changeIssue(input, 'OPEN');
  }
  public async classifyNewRequirement(
    input: ActionInput & {
      reviewIssueId: string;
      expectedIssueVersion: number;
      expectedCollaborationVersion: number;
      note?: string;
    },
  ): Promise<ReviewIssueDto> {
    return this.changeIssue(input, 'CLASSIFIED_AS_NEW_REQUIREMENT');
  }

  public async approvePublication(
    input: ActionInput & { collaborationId: string; expectedVersion: number },
  ): Promise<PublicationApprovalDto> {
    const scope = `collaboration.approve-publication:${input.collaborationId}`;
    const requestHash = hashRequest({
      collaborationId: input.collaborationId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<PublicationApprovalDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const collaboration = await collaborationForUpdate(tx, input.collaborationId);
      requireBrand(collaboration, input.context);
      assertExpectedVersion(collaboration.version, input.expectedVersion);
      const critical = await tx.query<IssueRow>(
        `SELECT id, collaboration_id, review_round_id, severity::text, status::text, version
         FROM review_issues WHERE collaboration_id = $1 AND severity = 'CRITICAL' AND status IN ('OPEN','RESOLUTION_SUBMITTED') FOR UPDATE`,
        [collaboration.id],
      );
      assertPublicationApprovable(collaboration.status, critical.rows.length);
      // A Phase 13 first-stage acceptance is deliberately separate from the
      // publication state: content can be paid after approval while the
      // Collaboration continues toward objective publication verification.
      await tx.query(
        `UPDATE payment_stages SET status = 'AWAITING_ACCEPTANCE', triggered_at = CURRENT_TIMESTAMP, version = version + 1
         WHERE collaboration_id = $1 AND type = 'CONTENT_APPROVED' AND status = 'PENDING'`,
        [collaboration.id],
      );
      await tx.query(
        `UPDATE collaborations SET status = 'APPROVED_TO_PUBLISH', version = version + 1 WHERE id = $1`,
        [collaboration.id],
      );
      const next = await collaborationForUpdate(tx, collaboration.id);
      const response: PublicationApprovalDto = {
        collaborationId: next.id,
        status: 'APPROVED_TO_PUBLISH',
        version: next.version,
      };
      await event(
        tx,
        input,
        next.id,
        next.version,
        'collaboration.publication-approved',
        'collaboration.approve-publication',
        {},
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }

  private async changeIssue(
    input: ActionInput & {
      reviewIssueId: string;
      expectedIssueVersion: number;
      expectedCollaborationVersion: number;
      note?: string;
    },
    target: IssueStatus,
  ): Promise<ReviewIssueDto> {
    const action =
      target === 'VERIFIED'
        ? 'review.verify-issue'
        : target === 'OPEN'
          ? 'review.reject-resolution'
          : 'review.classify-new-requirement';
    const scope = `${action}:${input.reviewIssueId}`;
    const requestHash = hashRequest({
      reviewIssueId: input.reviewIssueId,
      expectedIssueVersion: input.expectedIssueVersion,
      expectedCollaborationVersion: input.expectedCollaborationVersion,
      note: input.note ?? null,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<ReviewIssueDto>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const issue = await issueForUpdate(tx, input.reviewIssueId);
      const collaboration = await collaborationForUpdate(tx, issue.collaboration_id);
      requireBrand(collaboration, input.context);
      assertExpectedVersion(issue.version, input.expectedIssueVersion);
      assertExpectedVersion(collaboration.version, input.expectedCollaborationVersion);
      if (issue.status !== 'RESOLUTION_SUBMITTED' && target !== 'CLASSIFIED_AS_NEW_REQUIREMENT')
        throw conflict('REVIEW_ISSUE_STATE_CONFLICT', '问题尚未提交解决版本');
      if (target === 'CLASSIFIED_AS_NEW_REQUIREMENT' && issue.status !== 'OPEN')
        throw conflict('REVIEW_ISSUE_STATE_CONFLICT', '仅开放问题可归类为新增需求');
      await tx.query(
        'UPDATE review_issues SET status = $2::"ReviewIssueStatus", version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [issue.id, target],
      );
      await issueEvent(
        tx,
        issue.id,
        null,
        target === 'VERIFIED'
          ? 'VERIFIED'
          : target === 'OPEN'
            ? 'RESOLUTION_REJECTED'
            : 'CLASSIFIED_AS_NEW_REQUIREMENT',
        input.note ?? null,
        input,
      );
      if (target === 'OPEN')
        await tx.query(
          `UPDATE collaborations SET status = 'REVISION_REQUIRED', version = version + 1 WHERE id = $1`,
          [collaboration.id],
        );
      const nextIssue = await issueForUpdate(tx, issue.id);
      const nextCollaboration = await collaborationForUpdate(tx, collaboration.id);
      const response: ReviewIssueDto = {
        id: nextIssue.id,
        severity: nextIssue.severity,
        status: nextIssue.status,
        version: nextIssue.version,
      };
      await event(
        tx,
        input,
        issue.id,
        nextIssue.version,
        `review.issue-${target.toLowerCase()}`,
        action,
        { collaborationId: collaboration.id, collaborationVersion: nextCollaboration.version },
        scope,
        requestHash,
        response,
      );
      return response;
    });
  }
}

async function collaborationForUpdate(tx: SqlExecutor, id: string): Promise<CollaborationRow> {
  const result = await tx.query<CollaborationRow>(
    `SELECT c.id, c.creator_organization_id, c.status::text, c.version, campaign.owner_organization_id FROM collaborations c JOIN campaigns campaign ON campaign.id = c.campaign_id WHERE c.id = $1 FOR UPDATE`,
    [id],
  );
  return required(result.rows[0], 'COLLABORATION_NOT_FOUND', 404);
}
async function requirementSnapshot(tx: SqlExecutor, collaborationId: string): Promise<SnapshotRow> {
  const result = await tx.query<SnapshotRow>(
    'SELECT id, snapshot FROM requirement_snapshots WHERE collaboration_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
    [collaborationId],
  );
  return required(result.rows[0], 'REQUIREMENT_SNAPSHOT_NOT_FOUND', 409);
}
async function snapshotById(tx: SqlExecutor, id: string): Promise<SnapshotRow> {
  const result = await tx.query<SnapshotRow>(
    'SELECT id, snapshot FROM requirement_snapshots WHERE id = $1 FOR UPDATE',
    [id],
  );
  return required(result.rows[0], 'REQUIREMENT_SNAPSHOT_NOT_FOUND', 409);
}
async function submissionForUpdate(tx: SqlExecutor, id: string): Promise<SubmissionRow> {
  const result = await tx.query<SubmissionRow>(
    'SELECT id, collaboration_id, requirement_snapshot_id, version, kind::text, content_summary, created_at FROM submissions WHERE id = $1 FOR UPDATE',
    [id],
  );
  return required(result.rows[0], 'SUBMISSION_NOT_FOUND', 404);
}
async function issueForUpdate(tx: SqlExecutor, id: string): Promise<IssueRow> {
  const result = await tx.query<IssueRow>(
    'SELECT id, collaboration_id, review_round_id, severity::text, status::text, version FROM review_issues WHERE id = $1 FOR UPDATE',
    [id],
  );
  return required(result.rows[0], 'REVIEW_ISSUE_NOT_FOUND', 404);
}
async function uploadAuthorizationsForUpdate(
  tx: SqlExecutor,
  ids: string[],
): Promise<Map<string, AuthorizationRow>> {
  const result = await tx.query<AuthorizationRow>(
    'SELECT id, collaboration_id, creator_organization_id, object_key, content_type, expected_sha256, max_size_bytes::text, expires_at FROM upload_authorizations WHERE id = ANY($1::uuid[]) FOR UPDATE',
    [ids],
  );
  return new Map(result.rows.map((row) => [row.id, row]));
}
async function nextSubmissionVersion(tx: SqlExecutor, collaborationId: string): Promise<number> {
  const result = await tx.query<{ next_version: number } & QueryResultRow>(
    'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM submissions WHERE collaboration_id = $1',
    [collaborationId],
  );
  return required(result.rows[0], 'SUBMISSION_VERSION_FAILED').next_version;
}
async function markIssuesResolutionSubmitted(
  tx: SqlExecutor,
  input: ActionInput & { resolvingIssueIds: string[] },
  collaboration: CollaborationRow,
  submissionId: string,
): Promise<void> {
  if (input.resolvingIssueIds.length === 0)
    throw conflict('REVIEW_ISSUES_REQUIRED', '问题解决提交必须明确关联待解决问题');
  const result = await tx.query<IssueRow>(
    'SELECT id, collaboration_id, review_round_id, severity::text, status::text, version FROM review_issues WHERE id = ANY($1::uuid[]) FOR UPDATE',
    [input.resolvingIssueIds],
  );
  if (
    result.rows.length !== input.resolvingIssueIds.length ||
    result.rows.some(
      (issue) => issue.collaboration_id !== collaboration.id || issue.status !== 'OPEN',
    )
  )
    throw conflict('REVIEW_ISSUE_STATE_CONFLICT', '只能解决本合作中开放的问题');
  for (const issue of result.rows) {
    await tx.query(
      `UPDATE review_issues SET status = 'RESOLUTION_SUBMITTED', version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [issue.id],
    );
    await issueEvent(tx, issue.id, submissionId, 'RESOLUTION_SUBMITTED', null, input);
  }
}
function assertAssets(
  input: { assets: Array<{ uploadAuthorizationId: string; sha256: string; sizeBytes: string }> },
  collaboration: CollaborationRow,
  authorizations: Map<string, AuthorizationRow>,
): void {
  if (input.assets.length === 0 || authorizations.size !== input.assets.length)
    throw conflict('UPLOAD_AUTHORIZATION_INVALID', '每个提交资产都必须关联有效上传授权');
  const ids = new Set<string>();
  for (const asset of input.assets) {
    if (
      ids.has(asset.uploadAuthorizationId) ||
      !/^sha256:[0-9a-f]{64}$/.test(asset.sha256) ||
      !/^[1-9][0-9]*$/.test(asset.sizeBytes)
    )
      throw conflict('SUBMISSION_ASSET_INVALID', '提交资产无效');
    ids.add(asset.uploadAuthorizationId);
    const authorization = authorizations.get(asset.uploadAuthorizationId)!;
    if (
      authorization.collaboration_id !== collaboration.id ||
      authorization.creator_organization_id !== collaboration.creator_organization_id ||
      authorization.expected_sha256 !== asset.sha256 ||
      authorization.expires_at <= new Date() ||
      BigInt(asset.sizeBytes) > BigInt(authorization.max_size_bytes)
    )
      throw conflict('UPLOAD_AUTHORIZATION_INVALID', '上传授权无效、过期、哈希不符或超出大小限制');
  }
}
async function assertObjectsExist(
  config: AppConfigService['value'],
  authorizations: Map<string, AuthorizationRow>,
  assets: Array<{ uploadAuthorizationId: string; sha256: string; sizeBytes: string }>,
): Promise<void> {
  for (const asset of assets) {
    const authorization = authorizations.get(asset.uploadAuthorizationId)!;
    const request = signedHeadRequest(config, authorization.object_key);
    let response: Response;
    try {
      response = await fetch(request.url, { method: 'HEAD', headers: request.headers });
    } catch {
      throw conflict('SUBMISSION_OBJECT_UNAVAILABLE', '无法验证已上传的内容对象');
    }
    if (
      !response.ok ||
      response.headers.get('content-length') !== asset.sizeBytes ||
      response.headers.get('x-amz-meta-sha256') !== asset.sha256
    ) {
      throw conflict('SUBMISSION_OBJECT_UNAVAILABLE', '上传对象不存在、大小不符或哈希不符');
    }
  }
}
function signedHeadRequest(
  config: AppConfigService['value'],
  objectKey: string,
): { url: string; headers: Record<string, string> } {
  const endpoint = new URL(config.OBJECT_STORAGE_ENDPOINT);
  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replaceAll('-', '');
  const amzDate = now
    .toISOString()
    .replaceAll('-', '')
    .replaceAll(':', '')
    .replace(/\.\d{3}Z$/, 'Z');
  const scope = `${dateStamp}/us-east-1/s3/aws4_request`;
  const canonicalUri = `/${encodeURIComponent(config.OBJECT_STORAGE_BUCKET)}/${objectKey.split('/').map(encodeURIComponent).join('/')}`;
  const payloadHash = 'UNSIGNED-PAYLOAD';
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders = `host:${endpoint.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const canonicalRequest = `HEAD\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${config.OBJECT_STORAGE_SECRET_KEY}`, dateStamp), 'us-east-1'), 's3'),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey)
    .update(
      `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${createHash('sha256').update(canonicalRequest).digest('hex')}`,
    )
    .digest('hex');
  return {
    url: `${endpoint.toString().replace(/\/$/, '')}${canonicalUri}`,
    headers: {
      host: endpoint.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      authorization: `AWS4-HMAC-SHA256 Credential=${config.OBJECT_STORAGE_ACCESS_KEY}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}
async function issueEvent(
  tx: SqlExecutor,
  reviewIssueId: string,
  submissionId: string | null,
  type: string,
  note: string | null,
  input: ActionInput,
): Promise<void> {
  await tx.query(
    'INSERT INTO review_issue_events (id, review_issue_id, submission_id, type, note, actor_user_id, organization_id) VALUES ($1,$2,$3,$4::"ReviewIssueEventType",$5,$6,$7)',
    [
      randomUUID(),
      reviewIssueId,
      submissionId,
      type,
      note,
      input.actor.userId,
      input.context.organizationId,
    ],
  );
}
function readRequirementIds(snapshot: unknown): Set<string> {
  if (!Array.isArray(snapshot)) return new Set();
  return new Set(
    snapshot.flatMap((item) =>
      typeof item === 'object' && item !== null && typeof (item as { id?: unknown }).id === 'string'
        ? [(item as { id: string }).id]
        : [],
    ),
  );
}
function requireCreator(row: CollaborationRow, context: OrganizationContext): void {
  if (
    context.organizationType !== 'CREATOR' ||
    context.organizationId !== row.creator_organization_id
  )
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '仅合作达人可提交内容',
      status: 403,
    });
}
function requireBrand(row: CollaborationRow, context: OrganizationContext): void {
  if (context.organizationType !== 'BRAND' || context.organizationId !== row.owner_organization_id)
    throw new DomainError({
      code: 'COLLABORATION_ACCESS_DENIED',
      title: '仅项目商家可审核内容',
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
    aggregateType: eventType.startsWith('submission.')
      ? 'Submission'
      : eventType.startsWith('review.')
        ? 'ReviewIssue'
        : 'Collaboration',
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
function sha256(value: unknown): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`;
}
function presignedPutUrl(
  config: AppConfigService['value'],
  objectKey: string,
  contentType: string,
  expectedSha256: string,
  expiresAt: Date,
): string {
  const endpoint = new URL(config.OBJECT_STORAGE_ENDPOINT);
  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replaceAll('-', '');
  const amzDate = now
    .toISOString()
    .replaceAll('-', '')
    .replaceAll(':', '')
    .replace(/\.\d{3}Z$/, 'Z');
  const scope = `${dateStamp}/us-east-1/s3/aws4_request`;
  const canonicalUri = `/${encodeURIComponent(config.OBJECT_STORAGE_BUCKET)}/${objectKey.split('/').map(encodeURIComponent).join('/')}`;
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.OBJECT_STORAGE_ACCESS_KEY}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.max(1, Math.floor((expiresAt.valueOf() - now.valueOf()) / 1000))),
    'X-Amz-SignedHeaders': 'content-type;host;x-amz-meta-sha256',
  });
  const canonicalQuery = [...query.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  const canonicalHeaders = `content-type:${contentType}\nhost:${endpoint.host}\nx-amz-meta-sha256:${expectedSha256}\n`;
  const canonicalRequest = `PUT\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\ncontent-type;host;x-amz-meta-sha256\nUNSIGNED-PAYLOAD`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${createHash('sha256').update(canonicalRequest).digest('hex')}`;
  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${config.OBJECT_STORAGE_SECRET_KEY}`, dateStamp), 'us-east-1'), 's3'),
    'aws4_request',
  );
  query.set('X-Amz-Signature', createHmac('sha256', signingKey).update(stringToSign).digest('hex'));
  return `${endpoint.toString().replace(/\/$/, '')}${canonicalUri}?${query.toString()}`;
}
function hmac(key: string | Buffer, value: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}
function required<T>(row: T | undefined, code: string, status = 409): T {
  if (!row) throw new DomainError({ code, title: '操作无法完成', status });
  return row;
}
function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
