import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DisputesController } from './disputes.controller.js';
import { DisputesService } from './disputes.service.js';

@Module({ imports: [OrganizationsModule], controllers: [DisputesController], providers: [DisputesService] })
export class DisputesModule {}
