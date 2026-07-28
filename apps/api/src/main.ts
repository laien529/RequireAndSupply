import 'reflect-metadata';

import { Logger, RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createLogRecord, loadRuntimeConfig } from '@creator-collab/shared';

import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './http/api-exception.filter.js';

async function bootstrap(): Promise<void> {
  const config = loadRuntimeConfig();
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health/live', method: RequestMethod.ALL },
      { path: 'health/ready', method: RequestMethod.ALL },
    ],
  });

  await app.listen(config.API_PORT);
  new Logger('Bootstrap').log(
    JSON.stringify(createLogRecord('api.started', { traceId: 'bootstrap' }, { port: config.API_PORT })),
  );
}

void bootstrap();
