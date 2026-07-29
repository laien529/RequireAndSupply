import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { organizationContext } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { normalizeMarketplaceSearchFilters } from './marketplace-search.policy.js';
import { MarketplaceSearchService } from './marketplace-search.service.js';

@Controller('marketplace')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class MarketplaceSearchController {
  public constructor(private readonly search: MarketplaceSearchService) {}

  @Get('task-matches')
  @RequirePermissions('marketplace:apply')
  public findTaskMatches(
    @Query('query') query: string | string[] | undefined,
    @Query('currency') currency: string | string[] | undefined,
    @Query('minimumCreatorFeeAmountMinor') minimumCreatorFeeAmountMinor: string | string[] | undefined,
    @Query('maximumCreatorFeeAmountMinor') maximumCreatorFeeAmountMinor: string | string[] | undefined,
    @Query('requirementTypes') requirementTypes: string | string[] | undefined,
    @Query('limit') limit: string | string[] | undefined,
    @Req() req: Request,
  ) {
    return this.search.findTaskMatches(
      organizationContext(req),
      normalizeMarketplaceSearchFilters({
        query,
        currency,
        minimumCreatorFeeAmountMinor,
        maximumCreatorFeeAmountMinor,
        requirementTypes,
        limit,
      }),
    );
  }
}
