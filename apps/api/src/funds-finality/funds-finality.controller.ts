import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { pathUuid } from '../http/input.js';
import { organizationContext } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { FundsFinalityService } from './funds-finality.service.js';

@Controller('collaborations')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class FundsFinalityController {
  public constructor(private readonly fundsFinality: FundsFinalityService) {}

  @Get(':collaborationId/funds-finality')
  public get(@Param('collaborationId') collaborationId: string, @Req() req: Request) {
    return this.fundsFinality.getCollaborationFundsFinality({
      collaborationId: pathUuid(collaborationId, 'collaborationId'),
      context: organizationContext(req),
    });
  }
}
