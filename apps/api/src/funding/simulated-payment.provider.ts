import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '../config/app-config.service.js';
export interface PaymentProvider {
  readonly name: string;
  createOrderReference(fundingOrderId: string): string;
  createRefundReference(refundId: string): string;
  verifyCallback(payload: string, signature: string | undefined): boolean;
}
@Injectable()
export class SimulatedPaymentProvider implements PaymentProvider {
  public readonly name = 'SIMULATED';
  public constructor(private readonly config: AppConfigService) {}
  public createOrderReference(fundingOrderId: string): string {
    return `sim_${fundingOrderId}`;
  }
  public createRefundReference(refundId: string): string {
    return `sim_refund_${refundId}`;
  }
  public verifyCallback(payload: string, signature: string | undefined): boolean {
    if (!signature) return false;
    const expected = createHmac('sha256', this.config.value.SIMULATED_PAYMENT_WEBHOOK_SECRET)
      .update(payload)
      .digest('hex');
    const supplied = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    return supplied.length === expectedBuffer.length && timingSafeEqual(supplied, expectedBuffer);
  }
}
