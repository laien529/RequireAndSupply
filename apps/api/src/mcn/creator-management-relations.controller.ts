import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  optionalIsoDate,
  optionalString,
  pathUuid,
  requiredInteger,
  requiredIsoDate,
  requiredString,
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import {
  type DefaultFeeRule,
  isNonNegativeMinor,
  relationshipTypes,
} from './creator-management-relation.policy.js';
import {
  CreatorManagementRelationsService,
  type CreatorManagementRelationDto,
} from './creator-management-relations.service.js';

@Controller('mcn/creator-relations')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
@RequirePermissions('mcn:relation:manage')
export class CreatorManagementRelationsController {
  public constructor(private readonly relations: CreatorManagementRelationsService) {}

  @Post()
  public async createDraft(
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<CreatorManagementRelationDto> {
    const input = objectInput(body);
    const relationshipType = requiredString(input, 'relationshipType', 30);
    if (!relationshipTypes.includes(relationshipType as (typeof relationshipTypes)[number])) {
      throw validationError('relationshipType 无效');
    }
    const currency = requiredString(input, 'currency', 3);
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw validationError('currency 必须是 ISO 4217 三位大写代码');
    }
    return this.relations.createDraft({
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      creatorOrganizationId: requiredUuid(input, 'creatorOrganizationId'),
      relationshipType: relationshipType as (typeof relationshipTypes)[number],
      defaultFeeRule: feeRule(input),
      currency,
      effectiveFrom: requiredIsoDate(input, 'effectiveFrom'),
      effectiveTo: optionalIsoDate(input, 'effectiveTo'),
      contractReference: optionalString(input, 'contractReference', 200),
    });
  }

  @Get()
  public async list(@Req() request: Request): Promise<CreatorManagementRelationDto[]> {
    return this.relations.listForMcn(organizationContext(request).organizationId);
  }

  @Post(':relationId/activate')
  public activate(
    @Param('relationId') relationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<CreatorManagementRelationDto> {
    return this.relations.activate(
      this.actionInput(relationId, body, requestIdempotencyKey, request),
    );
  }

  @Post(':relationId/suspend')
  public suspend(
    @Param('relationId') relationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<CreatorManagementRelationDto> {
    return this.relations.suspend(
      this.actionInput(relationId, body, requestIdempotencyKey, request),
    );
  }

  @Post(':relationId/terminate')
  public terminate(
    @Param('relationId') relationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<CreatorManagementRelationDto> {
    return this.relations.terminate(
      this.actionInput(relationId, body, requestIdempotencyKey, request),
    );
  }

  @Post(':relationId/revise-default-fee-rule')
  public reviseDefaultFeeRule(
    @Param('relationId') relationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<CreatorManagementRelationDto> {
    const input = objectInput(body);
    return this.relations.reviseDefaultFeeRule({
      ...this.actionInput(relationId, input, requestIdempotencyKey, request),
      defaultFeeRule: feeRule(input),
    });
  }

  private actionInput(
    relationId: string,
    body: unknown,
    requestIdempotencyKey: string | undefined,
    request: Request,
  ): {
    actor: ReturnType<typeof requestActor>;
    context: ReturnType<typeof organizationContext>;
    traceId: string;
    idempotencyKey: string;
    relationId: string;
    expectedVersion: number;
  } {
    const input = objectInput(body);
    return {
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      relationId: pathUuid(relationId, 'relationId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    };
  }
}

function feeRule(input: Record<string, unknown>): DefaultFeeRule {
  const mode = requiredString(input, 'defaultFeeMode', 30) as DefaultFeeRule['mode'];
  const rate = input.commissionRateBasisPoints;
  const fixed = input.fixedFeeAmountMinor;
  if (rate !== undefined && (typeof rate !== 'number' || !Number.isInteger(rate))) {
    throw validationError('commissionRateBasisPoints 必须是整数');
  }
  if (fixed !== undefined && !isNonNegativeMinor(fixed)) {
    throw validationError('fixedFeeAmountMinor 必须是非负整数分字符串');
  }
  return {
    mode,
    ...(rate === undefined ? {} : { commissionRateBasisPoints: rate }),
    ...(fixed === undefined ? {} : { fixedFeeAmountMinor: fixed }),
  };
}

function validationError(detail: string): never {
  throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
