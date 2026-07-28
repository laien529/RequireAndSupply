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
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import {
  participantRoles,
  ParticipantsService,
  type ParticipantDto,
  type ParticipantRole,
} from './participants.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
@RequirePermissions('campaign:participant:manage')
export class ParticipantsController {
  public constructor(private readonly participants: ParticipantsService) {}

  @Post('campaigns/:campaignId/participants')
  public addCampaignParticipant(
    @Param('campaignId') campaignId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<ParticipantDto> {
    return this.participants.addCampaignParticipant(
      this.input(campaignId, body, requestIdempotencyKey, request),
    );
  }

  @Post('collaborations/:collaborationId/participants')
  public addCollaborationParticipant(
    @Param('collaborationId') collaborationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<ParticipantDto> {
    return this.participants.addCollaborationParticipant(
      this.input(collaborationId, body, requestIdempotencyKey, request),
    );
  }

  private input(
    aggregateId: string,
    body: unknown,
    requestIdempotencyKey: string | undefined,
    request: Request,
  ): {
    actor: ReturnType<typeof requestActor>;
    context: ReturnType<typeof organizationContext>;
    traceId: string;
    idempotencyKey: string;
    aggregateId: string;
    expectedVersion: number;
    organizationId: string;
    role: ParticipantRole;
  } {
    const input = objectInput(body);
    const role = requiredString(input, 'role', 30);
    if (!participantRoles.includes(role as ParticipantRole)) {
      throw new DomainError({
        code: 'VALIDATION_ERROR',
        title: '请求参数无效',
        detail: 'role 无效',
        status: 400,
      });
    }
    return {
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      aggregateId: pathUuid(aggregateId, 'aggregateId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      organizationId: requiredUuid(input, 'organizationId'),
      role: role as ParticipantRole,
    };
  }
}
