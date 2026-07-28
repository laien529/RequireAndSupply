import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';

import { loadRuntimeConfig } from '@creator-collab/shared';

@Injectable()
export class WorkerRuntimeService implements OnModuleInit, OnModuleDestroy {
  private worker?: Worker;

  public async onModuleInit(): Promise<void> {
    const config = loadRuntimeConfig();
    const connection = new IORedis(config.REDIS_URL, { maxRetriesPerRequest: null });

    this.worker = new Worker(
      'outbox',
      async () => {
        // Domain outbox processing is introduced in Phase 8.
      },
      { connection },
    );
  }

  public async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
