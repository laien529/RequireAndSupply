import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { FundingController } from './funding.controller.js';
import { FundingService } from './funding.service.js';
import { SimulatedPaymentProvider } from './simulated-payment.provider.js';
import { TaskEscrowRefundsService } from './task-escrow-refunds.service.js';
@Module({
  imports: [OrganizationsModule],
  controllers: [FundingController],
  providers: [FundingService, TaskEscrowRefundsService, SimulatedPaymentProvider],
})
export class FundingModule {}
