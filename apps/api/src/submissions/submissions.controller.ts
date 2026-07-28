import { Body, Controller, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  optionalString,
  pathUuid,
  requiredInteger,
  requiredString,
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { SubmissionsService } from './submissions.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class SubmissionsController {
  public constructor(private readonly submissions: SubmissionsService) {}

  @Post('collaborations/:collaborationId/submission-uploads')
  @RequirePermissions('marketplace:apply')
  public authorizeUpload(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const maxSizeBytes = requiredString(input, 'maxSizeBytes', 30);
    const expectedSha256 = requiredString(input, 'expectedSha256', 80);
    if (!/^[1-9][0-9]*$/.test(maxSizeBytes) || !/^sha256:[0-9a-f]{64}$/.test(expectedSha256))
      throw validation('maxSizeBytes 或 expectedSha256 无效');
    return this.submissions.authorizeUpload({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      contentType: requiredString(input, 'contentType', 160),
      expectedSha256,
      maxSizeBytes,
    });
  }

  @Post('collaborations/:collaborationId/submissions')
  @RequirePermissions('marketplace:apply')
  public submitContent(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const kind = optionalString(input, 'kind', 30) ?? 'CONTENT';
    if (kind !== 'CONTENT' && kind !== 'ISSUE_RESOLUTION') throw validation('kind 无效');
    const summary = input.contentSummary;
    if (typeof summary !== 'object' || summary === null || Array.isArray(summary))
      throw validation('contentSummary 必须是对象');
    return this.submissions.submitContent({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      kind,
      contentSummary: summary as Record<string, unknown>,
      assets: parseAssets(input.assets),
      resolvingIssueIds: parseUuidArray(input.resolvingIssueIds, 'resolvingIssueIds', 50),
    });
  }

  @Post('submissions/:submissionId/reviews')
  @RequirePermissions('campaign:participant:manage')
  public requestRevision(
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const issuesValue = input.issues;
    if (!Array.isArray(issuesValue) || issuesValue.length === 0 || issuesValue.length > 50)
      throw validation('issues 必须包含 1 至 50 项');
    const issues = issuesValue.map((value) => {
      const issue = objectInput(value);
      const severity = requiredString(issue, 'severity', 10);
      if (!['MINOR', 'MAJOR', 'CRITICAL'].includes(severity))
        throw validation('issue.severity 无效');
      const requirementId = optionalString(issue, 'requirementId', 36);
      return {
        ...(requirementId === undefined
          ? {}
          : { requirementId: requiredUuid({ requirementId }, 'requirementId') }),
        severity: severity as 'MINOR' | 'MAJOR' | 'CRITICAL',
        title: requiredString(issue, 'title', 160),
        detail: requiredString(issue, 'detail', 4000),
      };
    });
    return this.submissions.requestRevision({
      ...action(req, key),
      submissionId: pathUuid(submissionId, 'submissionId'),
      expectedCollaborationVersion: requiredInteger(
        input,
        'expectedCollaborationVersion',
        1,
        Number.MAX_SAFE_INTEGER,
      ),
      issues,
    });
  }

  @Post('review-issues/:reviewIssueId/verify')
  @RequirePermissions('campaign:participant:manage')
  public verifyIssue(
    @Param('reviewIssueId') reviewIssueId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    return this.submissions.verifyIssue({
      ...issueAction(req, key, body),
      reviewIssueId: pathUuid(reviewIssueId, 'reviewIssueId'),
    });
  }

  @Post('review-issues/:reviewIssueId/reject-resolution')
  @RequirePermissions('campaign:participant:manage')
  public rejectIssueResolution(
    @Param('reviewIssueId') reviewIssueId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    return this.submissions.rejectIssueResolution({
      ...issueAction(req, key, body),
      reviewIssueId: pathUuid(reviewIssueId, 'reviewIssueId'),
    });
  }

  @Post('review-issues/:reviewIssueId/classify-new-requirement')
  @RequirePermissions('campaign:participant:manage')
  public classifyNewRequirement(
    @Param('reviewIssueId') reviewIssueId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    return this.submissions.classifyNewRequirement({
      ...issueAction(req, key, body),
      reviewIssueId: pathUuid(reviewIssueId, 'reviewIssueId'),
    });
  }

  @Post('collaborations/:collaborationId/approve-publication')
  @RequirePermissions('campaign:participant:manage')
  public approvePublication(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.submissions.approvePublication({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }
}

function action(req: Request, key: string | undefined) {
  return {
    actor: requestActor(req),
    context: organizationContext(req),
    traceId: req.traceId ?? 'trace-unavailable',
    idempotencyKey: idempotencyKey(key),
  };
}
function issueAction(req: Request, key: string | undefined, body: unknown) {
  const input = objectInput(body);
  return {
    ...action(req, key),
    expectedIssueVersion: requiredInteger(
      input,
      'expectedIssueVersion',
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    expectedCollaborationVersion: requiredInteger(
      input,
      'expectedCollaborationVersion',
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    note: optionalString(input, 'note', 2000),
  };
}
function parseAssets(
  value: unknown,
): Array<{ uploadAuthorizationId: string; sha256: string; sizeBytes: string }> {
  if (!Array.isArray(value) || value.length === 0 || value.length > 20)
    throw validation('assets 必须包含 1 至 20 项');
  return value.map((entry) => {
    const asset = objectInput(entry);
    const sha256 = requiredString(asset, 'sha256', 80);
    const sizeBytes = requiredString(asset, 'sizeBytes', 30);
    if (!/^sha256:[0-9a-f]{64}$/.test(sha256) || !/^[1-9][0-9]*$/.test(sizeBytes))
      throw validation('asset 哈希或大小无效');
    return {
      uploadAuthorizationId: requiredUuid(asset, 'uploadAuthorizationId'),
      sha256,
      sizeBytes,
    };
  });
}
function parseUuidArray(value: unknown, field: string, maximum: number): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maximum) throw validation(`${field} 无效`);
  const ids = value.map((item) => {
    if (typeof item !== 'string') throw validation(`${field} 无效`);
    return requiredUuid({ id: item }, 'id');
  });
  return [...new Set(ids)];
}
function validation(detail: string): never {
  throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
