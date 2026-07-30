import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SimulatedPaymentProvider } from './simulated-payment.provider.js';

describe('SimulatedPaymentProvider', () => {
  it('accepts only an HMAC-signed callback payload', () => {
    const provider = new SimulatedPaymentProvider({ value: { SIMULATED_PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret' } } as never);
    const payload = '{"providerEventId":"evt_1"}';
    const signature = createHmac('sha256', 'test-webhook-secret').update(payload).digest('hex');
    expect(provider.verifyCallback(payload, signature)).toBe(true);
    expect(provider.verifyCallback(payload, 'invalid')).toBe(false);
  });
});
