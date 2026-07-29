import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CommercialController } from './commercial.controller.js';
import { CommercialOffersController } from './commercial-offers.controller.js';
import { CommercialOffersService } from './commercial-offers.service.js';
import { CommercialChangesController } from './commercial-changes.controller.js';
import { CommercialChangesService } from './commercial-changes.service.js';
import { CommercialService } from './commercial.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [CommercialController, CommercialOffersController, CommercialChangesController],
  providers: [CommercialService, CommercialOffersService, CommercialChangesService],
})
export class CommercialModule {}
