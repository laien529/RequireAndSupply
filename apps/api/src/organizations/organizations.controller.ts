import { Body, Controller, Get, Headers, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import {
  idempotencyKey,
  objectInput,
  optionalString,
  optionalStringArray,
  pathUuid,
  requiredInteger,
  requiredString,
  requiredStringArray,
  requiredUuid,
} from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from './organization-context.guard.js';
import { PermissionGuard } from './permission.guard.js';
import { RequirePermissions } from './permissions.decorator.js';
import {
  OrganizationsService,
  type MembershipDto,
  type OrganizationDto,
} from './organizations.service.js';

@Controller()
export class OrganizationsController {
  public constructor(private readonly organizations: OrganizationsService) {}

  @Post('organizations')
  @UseGuards(JwtAuthenticationGuard)
  public async createOrganization(
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<OrganizationDto> {
    const input = objectInput(body);
    return this.organizations.createOrganization({
      actor: requestActor(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      name: requiredString(input, 'name', 120),
      type: requiredString(input, 'type', 20),
    });
  }

  @Get('organizations/current')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard)
  public currentOrganization(@Req() request: Request): {
    organizationId: string;
    organizationType: string;
    membershipId: string;
    membershipVersion: number;
    permissions: string[];
  } {
    const context = organizationContext(request);
    return {
      organizationId: context.organizationId,
      organizationType: context.organizationType,
      membershipId: context.membershipId,
      membershipVersion: context.membershipVersion,
      permissions: context.permissions,
    };
  }

  @Get('organizations/:organizationId/memberships')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('organization:manage')
  public async listMemberships(
    @Param('organizationId') organizationId: string,
    @Req() request: Request,
  ): Promise<MembershipDto[]> {
    return this.organizations.listMemberships({
      context: organizationContext(request),
      organizationId: pathUuid(organizationId, 'organizationId'),
    });
  }

  @Post('organizations/:organizationId/memberships')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('organization:manage')
  public async addMembership(
    @Param('organizationId') organizationId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<MembershipDto> {
    const input = objectInput(body);
    return this.organizations.addMembership({
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      organizationId: pathUuid(organizationId, 'organizationId'),
      userId: requiredUuid(input, 'userId'),
      roleCodes: requiredStringArray(input, 'roleCodes'),
    });
  }

  @Patch('memberships/:membershipId')
  @Post('memberships/:membershipId/update')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('organization:manage')
  public async updateMembership(
    @Param('membershipId') membershipId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<MembershipDto> {
    const input = objectInput(body);
    return this.organizations.updateMembership({
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      membershipId: pathUuid(membershipId, 'membershipId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
      displayName: optionalString(input, 'displayName', 120),
      roleCodes: optionalStringArray(input, 'roleCodes'),
    });
  }

  @Post('memberships/:membershipId/deactivate')
  @UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
  @RequirePermissions('organization:manage')
  public async deactivateMembership(
    @Param('membershipId') membershipId: string,
    @Body() body: unknown,
    @Headers('idempotency-key') requestIdempotencyKey: string | undefined,
    @Req() request: Request,
  ): Promise<MembershipDto> {
    const input = objectInput(body);
    return this.organizations.deactivateMembership({
      actor: requestActor(request),
      context: organizationContext(request),
      traceId: request.traceId ?? 'trace-unavailable',
      idempotencyKey: idempotencyKey(requestIdempotencyKey),
      membershipId: pathUuid(membershipId, 'membershipId'),
      expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER),
    });
  }
}
