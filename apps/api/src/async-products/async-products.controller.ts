import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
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
  @Get('inbox') public inbox(@Req() req: Request) { return this.service.listInbox(requestActor(req).userId); }
  @Post('inbox/:entryId/read') public read(@Param('entryId') entryId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) { const input=objectInput(body); return this.service.markRead({ actor: requestActor(req), context: organizationContext(req), entryId:pathUuid(entryId,'entryId'), expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER), idempotencyKey:idempotencyKey(key), traceId:req.traceId ?? 'trace-unavailable' }); }
  @Get('campaigns/:campaignId/progress') public progress(@Param('campaignId') campaignId:string,@Req() req:Request) { return this.service.getCampaignProgress(pathUuid(campaignId,'campaignId'), organizationContext(req)); }
  @Get('credit-metrics/me') public credit(@Req() req:Request) { return this.service.getCredit(organizationContext(req)); }
  @Get('admin/operations/outbox') @RequirePermissions('organization:manage') public outbox(@Req() req:Request) { return this.service.getOutboxHealth(organizationContext(req)); }
  @Post('admin/operations/outbox/:eventId/retry') @RequirePermissions('organization:manage') public retry(@Param('eventId') eventId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request) { const input=objectInput(body); return this.service.retryOutboxEvent({actor:requestActor(req),context:organizationContext(req),eventId:pathUuid(eventId,'eventId'),expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER),idempotencyKey:idempotencyKey(key),traceId:req.traceId ?? 'trace-unavailable'}); }
}
