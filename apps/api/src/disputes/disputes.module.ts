import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DisputesController } from './disputes.controller.js';
import { DisputesService } from './disputes.service.js';
import { DisputeFinalityService } from './dispute-finality.service.js';

@Module({ imports: [OrganizationsModule], controllers: [DisputesController], providers: [DisputesService, DisputeFinalityService] })
export class DisputesModule {}
