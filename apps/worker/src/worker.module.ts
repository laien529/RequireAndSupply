import { Module } from '@nestjs/common';

import { OutboxConsumerService } from './outbox-consumer.service.js';
import { SettlementWorkerService } from './settlement-worker.service.js';
import { NotificationDeliveryService } from './notification-delivery.service.js';
import { PublicUrlVerificationService } from './public-url-verification.service.js';
import { PaymentStageWorkerService } from './payment-stage-worker.service.js';

@Module({
  providers: [
    OutboxConsumerService,
    SettlementWorkerService,
    NotificationDeliveryService,
    PublicUrlVerificationService,
    PaymentStageWorkerService,
  ],
})
export class WorkerModule {}
