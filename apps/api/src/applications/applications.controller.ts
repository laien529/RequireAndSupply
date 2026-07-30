import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  pathUuid,
  requiredInteger,
  requiredIsoDate,
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { ApplicationsService } from './applications.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class ApplicationsController {
  public constructor(private readonly applications: ApplicationsService) {}

  @Get('marketplace/tasks')
  @RequirePermissions('marketplace:apply')
  public listRecruiting(@Query('limit') limit: string | undefined, @Req() req: Request) {
    const parsed = limit === undefined ? 20 : Number(limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      throw new DomainError({
        code: 'VALIDATION_ERROR',
        title: 'limit 必须是 1 至 100 的整数',
        status: 400,
      });
    }
    return this.applications.listRecruiting(organizationContext(req), parsed);
  }

  @Post('tasks/:taskId/applications')
  @RequirePermissions('marketplace:apply')
  public apply(
    @Param('taskId') taskId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.apply({
      ...action(req, key),
      taskId: pathUuid(taskId, 'taskId'),
      expectedTaskVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('applications/:applicationId/withdraw')
  @RequirePermissions('marketplace:apply')
  public withdraw(
    @Param('applicationId') applicationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.withdraw({
      ...action(req, key),
      applicationId: pathUuid(applicationId, 'applicationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('tasks/:taskId/invitations')
  @RequirePermissions('campaign:participant:manage')
  public invite(
    @Param('taskId') taskId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.invite({
      ...action(req, key),
      taskId: pathUuid(taskId, 'taskId'),
      creatorOrganizationId: requiredUuid(input, 'creatorOrganizationId'),
      expectedTaskVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      expiresAt: requiredIsoDate(input, 'expiresAt'),
    });
  }

  @Post('invitations/:invitationId/accept')
  @RequirePermissions('marketplace:apply')
  public acceptInvitation(
    @Param('invitationId') invitationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.acceptInvitation({
      ...action(req, key),
      invitationId: pathUuid(invitationId, 'invitationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('invitations/:invitationId/decline')
  @RequirePermissions('marketplace:apply')
  public declineInvitation(
    @Param('invitationId') invitationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.declineInvitation({
      ...action(req, key),
      invitationId: pathUuid(invitationId, 'invitationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }

  @Post('tasks/:taskId/applications/:applicationId/select')
  @RequirePermissions('campaign:participant:manage')
  public select(
    @Param('taskId') taskId: string,
    @Param('applicationId') applicationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.applications.selectApplication({
      ...action(req, key),
      taskId: pathUuid(taskId, 'taskId'),
      applicationId: pathUuid(applicationId, 'applicationId'),
      expectedTaskVersion: requiredInteger(
        input,
        'expectedTaskVersion',
        1,
        Number.MAX_SAFE_INTEGER,
      ),
      expectedApplicationVersion: requiredInteger(
        input,
        'expectedApplicationVersion',
        1,
        Number.MAX_SAFE_INTEGER,
      ),
      selectionExpiresAt: requiredIsoDate(input, 'selectionExpiresAt'),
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
