import { Module } from '@nestjs/common';

import { OutboxConsumerService } from './outbox-consumer.service.js';
import { SettlementWorkerService } from './settlement-worker.service.js';

@Module({ providers: [OutboxConsumerService, SettlementWorkerService] })
export class WorkerModule {}
