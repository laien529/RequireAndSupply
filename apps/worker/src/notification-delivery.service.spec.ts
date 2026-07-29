import { describe, expect, it } from 'vitest';
import {
  notificationDeliveryBatchSize,
  notificationDeliveryRetryDelaySeconds,
} from './notification-delivery.service.js';

describe('notification delivery recovery', () => {
  it('uses a bounded exponential delay for retained, append-only delivery failures', () => {
    expect(notificationDeliveryRetryDelaySeconds(1)).toBe(2);
    expect(notificationDeliveryRetryDelaySeconds(6)).toBe(64);
    expect(notificationDeliveryRetryDelaySeconds(100)).toBe(3_600);
  });
  it('keeps external delivery claims bounded', () => {
    expect(notificationDeliveryBatchSize).toBeGreaterThan(0);
    expect(notificationDeliveryBatchSize).toBeLessThanOrEqual(20);
  });
});
