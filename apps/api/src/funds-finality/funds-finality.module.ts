import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../organizations/organizations.module.js';
import { FundsFinalityController } from './funds-finality.controller.js';
import { FundsFinalityService } from './funds-finality.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [FundsFinalityController],
  providers: [FundsFinalityService],
})
export class FundsFinalityModule {}
