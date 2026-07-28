import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { Module } from '@nestjs/common';

import { AppConfigService } from './config/app-config.service.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { TraceIdMiddleware } from './http/trace-id.middleware.js';

@Module({
  controllers: [HealthController],
  providers: [AppConfigService, HealthService],
})
export class AppModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceIdMiddleware).forRoutes('*');
  }
}
