import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  pathUuid,
  requiredInteger,
  requiredString,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { PublicationsService } from './publications.service.js';
import { PaymentStagesService } from './payment-stages.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class PublicationsController {
  public constructor(private readonly publications: PublicationsService, private readonly paymentStages: PaymentStagesService) {}

  @Get('collaborations/:collaborationId/payment-stages')
  public paymentStageList(@Param('collaborationId') collaborationId: string, @Req() req: Request) {
    return this.paymentStages.list({ collaborationId: pathUuid(collaborationId, 'collaborationId'), context: organizationContext(req) });
  }

  @Post('collaborations/:collaborationId/payment-stages/:paymentStageId/accept')
  @RequirePermissions('campaign:participant:manage')
  public acceptPaymentStage(@Param('collaborationId') collaborationId: string, @Param('paymentStageId') paymentStageId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body);
    return this.paymentStages.accept({ ...action(req, key), collaborationId: pathUuid(collaborationId, 'collaborationId'), paymentStageId: pathUuid(paymentStageId, 'paymentStageId'), expectedCollaborationVersion: requiredInteger(input, 'expectedCollaborationVersion', 1, Number.MAX_SAFE_INTEGER), expectedStageVersion: requiredInteger(input, 'expectedStageVersion', 1, Number.MAX_SAFE_INTEGER) });
  }

  @Post('admin/collaborations/:collaborationId/payment-stages/:paymentStageId/auto-accept')
  @RequirePermissions('organization:manage')
  public autoAcceptPaymentStage(@Param('collaborationId') collaborationId: string, @Param('paymentStageId') paymentStageId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body);
    return this.paymentStages.autoAccept({ ...action(req, key), collaborationId: pathUuid(collaborationId, 'collaborationId'), paymentStageId: pathUuid(paymentStageId, 'paymentStageId'), expectedCollaborationVersion: requiredInteger(input, 'expectedCollaborationVersion', 1, Number.MAX_SAFE_INTEGER), expectedStageVersion: requiredInteger(input, 'expectedStageVersion', 1, Number.MAX_SAFE_INTEGER) });
  }

  @Post('admin/payment-stage-settlement-lines/:lineId/execute')
  @RequirePermissions('organization:manage')
  public executePaymentStageLine(@Param('lineId') lineId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body);
    if (input.simulateFailure !== undefined && typeof input.simulateFailure !== 'boolean') throw validation('simulateFailure 无效');
    return this.paymentStages.executeLine({ ...action(req, key), lineId: pathUuid(lineId, 'lineId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), simulateFailure: input.simulateFailure === true });
  }

  @Post('collaborations/:collaborationId/publications')
  @RequirePermissions('marketplace:apply')
  public submit(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const evidence = input.evidence;
    if (!isObject(evidence)) throw validation('evidence 必须是对象');
    return this.publications.submit({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      publicationUrl: requiredString(input, 'publicationUrl', 2000),
      evidence,
    });
  }

  @Post('admin/publications/:publicationId/verify')
  @RequirePermissions('organization:manage')
  public verify(
    @Param('publicationId') publicationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    if (typeof input.passed !== 'boolean' || !isObject(input.evidence))
      throw validation('passed 或 evidence 无效');
    return this.publications.verify({
      ...action(req, key),
      publicationId: pathUuid(publicationId, 'publicationId'),
      expectedPublicationVersion: requiredInteger(
        input,
        'expectedPublicationVersion',
        1,
        Number.MAX_SAFE_INTEGER,
      ),
      expectedCollaborationVersion: requiredInteger(
        input,
        'expectedCollaborationVersion',
        1,
        Number.MAX_SAFE_INTEGER,
      ),
      passed: input.passed,
      checkType: requiredString(input, 'checkType', 100),
      evidence: input.evidence,
    });
  }

  @Get('publications/:publicationId/url-checks')
  public urlChecks(@Param('publicationId') publicationId: string, @Req() req: Request) {
    return this.publications.getUrlChecks({
      publicationId: pathUuid(publicationId, 'publicationId'),
      context: organizationContext(req),
    });
  }

  @Post('collaborations/:collaborationId/accept-result')
  @RequirePermissions('campaign:participant:manage')
  public accept(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.publications.acceptResult({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('admin/collaborations/:collaborationId/auto-accept')
  @RequirePermissions('organization:manage')
  public autoAccept(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.publications.autoAcceptResult({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('admin/settlement-lines/:lineId/execute')
  @RequirePermissions('organization:manage')
  public execute(
    @Param('lineId') lineId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    if (input.simulateFailure !== undefined && typeof input.simulateFailure !== 'boolean')
      throw validation('simulateFailure 无效');
    return this.publications.executeSettlementLine({
      ...action(req, key),
      lineId: pathUuid(lineId, 'lineId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      simulateFailure: input.simulateFailure === true,
    });
  }

  @Get('settlements/:settlementId')
  public settlement(@Param('settlementId') settlementId: string, @Req() req: Request) {
    return this.publications.getSettlement({
      settlementId: pathUuid(settlementId, 'settlementId'),
      context: organizationContext(req),
    });
  }

  @Get('mcn/income')
  public mcnIncome(@Req() req: Request) {
    return this.publications.getMcnIncome({ context: organizationContext(req) });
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
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validation(detail: string): never {
  throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
