import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PublicationsController } from './publications.controller.js';
import { PublicationsService } from './publications.service.js';
import { PaymentStagesService } from './payment-stages.service.js';

@Module({ imports: [OrganizationsModule], controllers: [PublicationsController], providers: [PublicationsService, PaymentStagesService] })
export class PublicationsModule {}
