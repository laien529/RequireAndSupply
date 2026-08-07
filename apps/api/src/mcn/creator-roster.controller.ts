import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, optionalString, optionalUuid, pathUuid, requiredInteger, requiredString } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { McnCreatorRosterService, type McnCreatorAssessmentDto, type McnCreatorRecordDto } from './creator-roster.service.js';
import { assertManualAssessment, type AssessmentTag } from './creator-roster.policy.js';

@Controller('mcn/creator-records')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
@RequirePermissions('mcn:relation:manage')
export class McnCreatorRosterController {
  public constructor(private readonly roster: McnCreatorRosterService) {}

  @Get()
  public list(@Req() request: Request): Promise<McnCreatorRecordDto[]> { return this.roster.list(organizationContext(request).organizationId); }

  @Post()
  public create(@Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() request: Request): Promise<McnCreatorRecordDto> {
    const input = objectInput(body);
    return this.roster.create({ ...action(request, key), displayName: requiredString(input, 'displayName', 120), creatorOrganizationId: optionalUuid(input, 'creatorOrganizationId'), contactReference: optionalString(input, 'contactReference', 200), profileNote: optionalString(input, 'profileNote', 2_000) });
  }

  @Post(':recordId/archive')
  public archive(@Param('recordId') recordId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() request: Request): Promise<McnCreatorRecordDto> {
    const input = objectInput(body); return this.roster.archive({ ...action(request, key), recordId: pathUuid(recordId, 'recordId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER) });
  }

  @Post(':recordId/assessments')
  public assess(@Param('recordId') recordId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() request: Request): Promise<McnCreatorAssessmentDto> {
    const input = objectInput(body); const tag = requiredString(input, 'tag', 30); const reason = requiredString(input, 'reason', 1_000);
    assertManualAssessment(tag, reason);
    return this.roster.assess({ ...action(request, key), recordId: pathUuid(recordId, 'recordId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER), tag: tag as AssessmentTag, reason, relatedCollaborationId: optionalUuid(input, 'relatedCollaborationId') });
  }
}

function action(request: Request, key: string | undefined) { return { actor: requestActor(request), context: organizationContext(request), traceId: request.traceId ?? 'trace-unavailable', idempotencyKey: idempotencyKey(key) }; }
