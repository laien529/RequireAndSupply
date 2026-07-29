import { Body, Controller, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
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
import { FundingService } from './funding.service.js';
import { TaskEscrowRefundsService } from './task-escrow-refunds.service.js';
@Controller()
export class FundingController {
  public constructor(
    private readonly funding: FundingService,
    private readonly refunds: TaskEscrowRefundsService,
  ) {}
  @Post('campaigns/:taskId/funding-orders')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('campaign:participant:manage')
  public create(
    @Param('taskId') taskId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const amount = requiredString(input, 'amountMinor', 30);
    if (!/^[1-9][0-9]*$/.test(amount)) throw invalid('amountMinor 必须为正整数分字符串');
    const currency = requiredString(input, 'currency', 3);
    if (!/^[A-Z]{3}$/.test(currency)) throw invalid('currency 无效');
    return this.funding.createOrder({
      actor: requestActor(req),
      context: organizationContext(req),
      traceId: req.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(key),
      taskId: pathUuid(taskId, 'taskId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      amountMinor: amount,
      currency,
    });
  }
  @Post('payments/simulated/callback') public callback(
    @Body() body: unknown,
    @Headers('x-payment-signature') signature: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const status = requiredString(input, 'status', 10);
    if (status !== 'SUCCEEDED' && status !== 'FAILED') throw invalid('status 无效');
    const occurredAt = new Date(requiredString(input, 'occurredAt', 40));
    if (Number.isNaN(occurredAt.valueOf())) throw invalid('occurredAt 无效');
    return this.funding.receiveCallback({
      rawPayload: JSON.stringify(input),
      signature,
      providerEventId: requiredString(input, 'providerEventId', 128),
      providerOrderReference: requiredString(input, 'providerOrderReference', 160),
      status,
      occurredAt,
      traceId: req.traceId ?? 'trace-unavailable',
    });
  }
  @Post('tasks/:taskId/close-and-refund')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('campaign:participant:manage')
  public closeAndRefund(
    @Param('taskId') taskId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.refunds.closeTaskAndRequestRefunds({
      actor: requestActor(req),
      context: organizationContext(req),
      traceId: req.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(key),
      taskId: pathUuid(taskId, 'taskId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }
  @Post('payments/simulated/refund-callback') public refundCallback(
    @Body() body: unknown,
    @Headers('x-payment-signature') signature: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const status = requiredString(input, 'status', 10);
    if (status !== 'SUCCEEDED' && status !== 'FAILED') throw invalid('status 无效');
    const occurredAt = new Date(requiredString(input, 'occurredAt', 40));
    if (Number.isNaN(occurredAt.valueOf())) throw invalid('occurredAt 无效');
    return this.refunds.receiveRefundCallback({
      rawPayload: JSON.stringify(input),
      signature,
      providerEventId: requiredString(input, 'providerEventId', 128),
      providerRefundReference: requiredString(input, 'providerRefundReference', 160),
      status,
      occurredAt,
      traceId: req.traceId ?? 'trace-unavailable',
    });
  }
}
function invalid(detail: string): never {
  throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
