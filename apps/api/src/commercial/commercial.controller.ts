import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  optionalString,
  optionalUuid,
  pathUuid,
  requiredInteger,
  requiredString,
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { CommercialService } from './commercial.service.js';

@Controller('collaborations')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class CommercialController {
  public constructor(private readonly commercial: CommercialService) {}

  @Post(':collaborationId/commercial-preview')
  @RequirePermissions('campaign:participant:manage')
  public createPreview(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.commercial.createPreview({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      mcnRelationId: optionalUuid(input, 'mcnRelationId'),
      mcnServiceFeeAmountMinor: optionalString(input, 'mcnServiceFeeAmountMinor', 30),
      stageOneRateBasisPoints:
        input.stageOneRateBasisPoints === undefined
          ? undefined
          : requiredInteger(input, 'stageOneRateBasisPoints', 1, 9999),
    });
  }

  @Get(':collaborationId/commercial-preview')
  public getPreview(@Param('collaborationId') collaborationId: string, @Req() req: Request) {
    return this.commercial.getPreview({
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      context: organizationContext(req),
    });
  }

  @Post(':collaborationId/accept')
  public accept(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    const input = objectInput(body);
    return this.commercial.accept({
      ...action(req, key),
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      acceptedRequirementHash: requiredString(input, 'acceptedRequirementHash', 80),
      acceptedCommercialVersionId: requiredUuid(input, 'acceptedCommercialVersionId'),
      acceptedCommercialHash: requiredString(input, 'acceptedCommercialHash', 80),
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
