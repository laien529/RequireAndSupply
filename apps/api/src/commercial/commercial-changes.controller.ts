import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { DomainError } from '@creator-collab/shared';
import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, pathUuid, requiredInteger, requiredIsoDate, requiredString, requiredUuid } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { CommercialChangesService } from './commercial-changes.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class CommercialChangesController {
  public constructor(private readonly changes: CommercialChangesService) {}

  @Post('collaborations/:collaborationId/change-proposals')
  @RequirePermissions('campaign:participant:manage')
  public create(@Param('collaborationId') collaborationId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body);
    return this.changes.createProposal({ ...action(req, key), collaborationId: pathUuid(collaborationId, 'collaborationId'), sourceReviewIssueId: requiredUuid(input, 'sourceReviewIssueId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), title: requiredString(input, 'title', 160), detail: requiredString(input, 'detail', 4000), additionalCreatorFeeAmountMinor: amount(input, 'additionalCreatorFeeAmountMinor'), additionalMcnServiceFeeAmountMinor: optionalAmount(input, 'additionalMcnServiceFeeAmountMinor'), deadlineExtensionHours: requiredInteger(input, 'deadlineExtensionHours', 0, 24 * 365), expiresAt: requiredIsoDate(input, 'expiresAt') });
  }

  @Post('change-proposals/:proposalId/accept')
  @RequirePermissions('marketplace:apply')
  public accept(@Param('proposalId') proposalId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) { return this.changes.acceptProposal({ ...decisionAction(req, key, body), proposalId: pathUuid(proposalId, 'proposalId') }); }

  @Post('change-proposals/:proposalId/reject')
  @RequirePermissions('marketplace:apply')
  public reject(@Param('proposalId') proposalId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) { return this.changes.rejectProposal({ ...decisionAction(req, key, body), proposalId: pathUuid(proposalId, 'proposalId') }); }

  @Post('change-proposals/:proposalId/activate')
  @RequirePermissions('campaign:participant:manage')
  public activate(@Param('proposalId') proposalId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) { return this.changes.activateProposal({ ...decisionAction(req, key, body), proposalId: pathUuid(proposalId, 'proposalId') }); }

  @Get('collaborations/:collaborationId/commercial-history')
  public history(@Param('collaborationId') collaborationId: string, @Req() req: Request) { return this.changes.getHistory({ collaborationId: pathUuid(collaborationId, 'collaborationId'), context: organizationContext(req) }); }
}

function action(req: Request, key: string | undefined) { return { actor: requestActor(req), context: organizationContext(req), traceId: req.traceId ?? 'trace-unavailable', idempotencyKey: idempotencyKey(key) }; }
function decisionAction(req: Request, key: string | undefined, body: unknown) { const input = objectInput(body); return { ...action(req, key), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), expectedCollaborationVersion: requiredInteger(input, 'expectedCollaborationVersion', 1, Number.MAX_SAFE_INTEGER) }; }
function amount(input: Record<string, unknown>, field: string): string { const value = requiredString(input, field, 30); if (!/^[0-9]+$/.test(value)) throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail: `${field} 必须是整数分字符串`, status: 400 }); return value; }
function optionalAmount(input: Record<string, unknown>, field: string): string { if (input[field] === undefined) return '0'; return amount(input, field); }
