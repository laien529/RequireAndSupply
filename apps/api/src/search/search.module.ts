import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { MarketplaceSearchController } from './marketplace-search.controller.js';
import { MarketplaceSearchService } from './marketplace-search.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [MarketplaceSearchController],
  providers: [MarketplaceSearchService],
})
export class SearchModule {}
