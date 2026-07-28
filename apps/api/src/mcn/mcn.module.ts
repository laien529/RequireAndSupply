import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CreatorManagementRelationsController } from './creator-management-relations.controller.js';
import { CreatorManagementRelationsService } from './creator-management-relations.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [CreatorManagementRelationsController],
  providers: [CreatorManagementRelationsService],
  exports: [CreatorManagementRelationsService],
})
export class McnModule {}
