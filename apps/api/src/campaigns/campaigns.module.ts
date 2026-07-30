import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CampaignsController } from './campaigns.controller.js';
import { CampaignsService } from './campaigns.service.js';
@Module({ imports: [OrganizationsModule], controllers: [CampaignsController], providers: [CampaignsService], exports: [CampaignsService] }) export class CampaignsModule {}
