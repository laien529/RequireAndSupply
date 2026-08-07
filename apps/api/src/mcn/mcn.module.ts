import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CreatorManagementRelationsController } from './creator-management-relations.controller.js';
import { CreatorManagementRelationsService } from './creator-management-relations.service.js';
import { McnCreatorRosterController } from './creator-roster.controller.js';
import { McnCreatorRosterService } from './creator-roster.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [CreatorManagementRelationsController, McnCreatorRosterController],
  providers: [CreatorManagementRelationsService, McnCreatorRosterService],
  exports: [CreatorManagementRelationsService, McnCreatorRosterService],
})
export class McnModule {}
