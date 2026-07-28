import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CommercialController } from './commercial.controller.js';
import { CommercialChangesController } from './commercial-changes.controller.js';
import { CommercialChangesService } from './commercial-changes.service.js';
import { CommercialService } from './commercial.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [CommercialController, CommercialChangesController],
  providers: [CommercialService, CommercialChangesService],
})
export class CommercialModule {}
