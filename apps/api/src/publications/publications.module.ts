import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PublicationsController } from './publications.controller.js';
import { PublicationsService } from './publications.service.js';

@Module({ imports: [OrganizationsModule], controllers: [PublicationsController], providers: [PublicationsService] })
export class PublicationsModule {}
