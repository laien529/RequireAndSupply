import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createLogRecord, loadRuntimeConfig } from '@creator-collab/shared';

import { WorkerModule } from './worker.module.js';

async function bootstrap(): Promise<void> {
  loadRuntimeConfig();
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  new Logger('Worker').log(
    JSON.stringify(createLogRecord('worker.started', { traceId: 'bootstrap' }, { queue: 'outbox' })),
  );
}

void bootstrap();
