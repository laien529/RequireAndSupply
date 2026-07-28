import { Module } from '@nestjs/common';

import { WorkerRuntimeService } from './worker-runtime.service.js';
import { SettlementWorkerService } from './settlement-worker.service.js';

@Module({ providers: [WorkerRuntimeService, SettlementWorkerService] })
export class WorkerModule {}
