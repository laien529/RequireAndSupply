import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { Module } from '@nestjs/common';

import { ConfigModule } from './config/config.module.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { TraceIdMiddleware } from './http/trace-id.middleware.js';
import { McnModule } from './mcn/mcn.module.js';
import { CampaignsModule } from './campaigns/campaigns.module.js';
import { FundingModule } from './funding/funding.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { CommercialModule } from './commercial/commercial.module.js';
import { SubmissionsModule } from './submissions/submissions.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { ParticipantsModule } from './participants/participants.module.js';
import { PublicationsModule } from './publications/publications.module.js';
import { DisputesModule } from './disputes/disputes.module.js';
import { AsyncProductsModule } from './async-products/async-products.module.js';
import { SearchModule } from './search/search.module.js';
import { FundsFinalityModule } from './funds-finality/funds-finality.module.js';

@Module({
  imports: [
    ConfigModule,
    OrganizationsModule,
    McnModule,
    ParticipantsModule,
    CampaignsModule,
    FundingModule,
    ApplicationsModule,
    CommercialModule,
    SubmissionsModule,
    PublicationsModule,
    DisputesModule,
    AsyncProductsModule,
    SearchModule,
    FundsFinalityModule,
  ],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceIdMiddleware).forRoutes('*');
  }
}
