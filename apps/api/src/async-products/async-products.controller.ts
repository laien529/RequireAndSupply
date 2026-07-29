import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';
import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, pathUuid, requiredInteger } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { AsyncProductsService } from './async-products.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class AsyncProductsController {
  public constructor(private readonly service: AsyncProductsService) {}
  @Get('inbox') public inbox(@Req() req: Request) {
    return this.service.listInbox(requestActor(req).userId);
  }
  @Get('notification-preferences') public preferences(@Req() req: Request) {
    return this.service.getNotificationPreferences(requestActor(req).userId);
  }
  @Post('notification-preferences') public updatePreferences(
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    const pushEndpoint = nullablePushEndpoint(input.pushEndpoint);
    return this.service.updateNotificationPreferences({
      actor: requestActor(req),
      context: organizationContext(req),
      emailEnabled: requiredBoolean(input, 'emailEnabled'),
      pushEnabled: requiredBoolean(input, 'pushEnabled'),
      pushEndpoint,
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      idempotencyKey: idempotencyKey(key),
      traceId: req.traceId ?? 'trace-unavailable',
    });
  }
  @Post('inbox/:entryId/read') public read(
    @Param('entryId') entryId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.service.markRead({
      actor: requestActor(req),
      context: organizationContext(req),
      entryId: pathUuid(entryId, 'entryId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      idempotencyKey: idempotencyKey(key),
      traceId: req.traceId ?? 'trace-unavailable',
    });
  }
  @Get('campaigns/:campaignId/progress') public progress(
    @Param('campaignId') campaignId: string,
    @Req() req: Request,
  ) {
    return this.service.getCampaignProgress(
      pathUuid(campaignId, 'campaignId'),
      organizationContext(req),
    );
  }
  @Get('credit-metrics/me') public credit(@Req() req: Request) {
    return this.service.getCredit(organizationContext(req));
  }
  @Get('admin/operations/outbox') @RequirePermissions('organization:manage') public outbox(
    @Req() req: Request,
  ) {
    return this.service.getOutboxHealth(organizationContext(req));
  }
  @Post('admin/operations/outbox/:eventId/retry')
  @RequirePermissions('organization:manage')
  public retry(
    @Param('eventId') eventId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.service.retryOutboxEvent({
      actor: requestActor(req),
      context: organizationContext(req),
      eventId: pathUuid(eventId, 'eventId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      idempotencyKey: idempotencyKey(key),
      traceId: req.traceId ?? 'trace-unavailable',
    });
  }
}
function requiredBoolean(input: Record<string, unknown>, field: string): boolean {
  if (typeof input[field] !== 'boolean')
    throw new DomainError({
      code: 'VALIDATION_ERROR',
      title: '请求参数无效',
      detail: `${field} 无效`,
      status: 400,
    });
  return input[field] as boolean;
}
function nullablePushEndpoint(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || value.length > 2000) throw invalidPushEndpoint();
  try {
    if (new URL(value).protocol !== 'https:') throw new Error('not https');
    return value;
  } catch {
    throw invalidPushEndpoint();
  }
}
function invalidPushEndpoint(): DomainError {
  return new DomainError({
    code: 'INVALID_PUSH_ENDPOINT',
    title: '推送地址必须是 HTTPS URL',
    status: 400,
  });
}
