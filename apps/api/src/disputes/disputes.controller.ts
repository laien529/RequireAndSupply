import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, optionalString, optionalUuid, pathUuid, requiredInteger, requiredString, requiredUuid } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { DisputesService } from './disputes.service.js';
import { DisputeFinalityService } from './dispute-finality.service.js';

const evidenceTypes = new Set(['STATEMENT', 'DOCUMENT', 'PLATFORM_RECORD', 'PAYMENT_RECORD', 'OTHER']);

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class DisputesController {
  public constructor(
    private readonly disputes: DisputesService,
    private readonly disputeFinality: DisputeFinalityService,
  ) {}

  @Post('collaborations/:collaborationId/disputes')
  @RequirePermissions('marketplace:apply')
  public open(@Param('collaborationId') collaborationId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); const statement = input.statement;
    if (!isObject(statement)) throw validation('statement 必须是对象');
    return this.disputes.openDispute({ ...action(req, key), collaborationId: pathUuid(collaborationId, 'collaborationId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), reasonCode: requiredString(input, 'reasonCode', 80), statement });
  }

  @Post('disputes/:disputeId/evidences')
  @RequirePermissions('marketplace:apply')
  public evidence(@Param('disputeId') disputeId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); const type = requiredString(input, 'type', 30); const content = input.content;
    if (!evidenceTypes.has(type) || !isObject(content)) throw validation('type 或 content 无效');
    return this.disputes.submitEvidence({ ...action(req, key), disputeId: pathUuid(disputeId, 'disputeId'), type, content });
  }

  @Post('admin/disputes/:disputeId/release-settlement')
  @RequirePermissions('organization:manage')
  public release(@Param('disputeId') disputeId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); const facts = input.facts;
    if (!isObject(facts)) throw validation('facts 必须是对象');
    return this.disputes.releaseSettlement({ ...action(req, key), disputeId: pathUuid(disputeId, 'disputeId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), rationale: requiredString(input, 'rationale', 4000), facts });
  }

  @Post('admin/disputes/:disputeId/award-merchant-refund')
  @RequirePermissions('organization:manage')
  public refund(@Param('disputeId') disputeId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); const facts = input.facts; const amountMinor = requiredString(input, 'amountMinor', 30);
    if (!/^[1-9][0-9]*$/.test(amountMinor) || !isObject(facts)) throw validation('amountMinor 或 facts 无效');
    return this.disputes.awardMerchantRefund({ ...action(req, key), disputeId: pathUuid(disputeId, 'disputeId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), sourcePriceItemId: requiredUuid(input, 'sourcePriceItemId'), paymentStageId: optionalUuid(input, 'paymentStageId'), amountMinor, rationale: requiredString(input, 'rationale', 4000), facts });
  }

  @Get('disputes/:disputeId')
  public case(@Param('disputeId') disputeId: string, @Req() req: Request) { return this.disputes.getCase({ disputeId: pathUuid(disputeId, 'disputeId'), context: organizationContext(req) }); }

  @Get('admin/operations/disputes')
  @RequirePermissions('organization:manage')
  public cases(@Req() req: Request) { return this.disputes.getOperationalCases(organizationContext(req)); }

  @Get('admin/disputes/:disputeId/finality')
  @RequirePermissions('organization:manage')
  public getFinality(@Param('disputeId') disputeId: string, @Req() req: Request) {
    return this.disputeFinality.getFinality({ disputeId: pathUuid(disputeId, 'disputeId'), context: organizationContext(req) });
  }

  @Get('admin/operations/transactions')
  @RequirePermissions('organization:manage')
  public transactions(@Query('query') query: string | undefined, @Req() req: Request) { if (!query || query.length > 200) throw validation('query 必须为 1 至 200 字符'); return this.disputes.searchTransactions(organizationContext(req), query); }

  @Get('admin/operations/logs')
  @RequirePermissions('organization:manage')
  public logs(@Query('targetId') targetId: string | undefined, @Req() req: Request) { const id = optionalString({ targetId }, 'targetId', 36); return this.disputes.getOperationLogs(organizationContext(req), id === undefined ? undefined : requiredUuid({ targetId: id }, 'targetId')); }
}

function action(req: Request, key: string | undefined) { return { actor: requestActor(req), context: organizationContext(req), traceId: req.traceId ?? 'trace-unavailable', idempotencyKey: idempotencyKey(key) }; }
function isObject(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function validation(detail: string): never { throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 }); }
