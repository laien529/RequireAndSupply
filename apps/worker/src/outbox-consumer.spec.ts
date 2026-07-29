import { describe, expect, it } from 'vitest';
import { outboxBatchSize, outboxRetryDelaySeconds } from './outbox-consumer.service.js';

describe('outbox failure recovery', () => {
  it('uses bounded exponential retry delays so repeated failures cannot hot-loop', () => {
    expect(outboxRetryDelaySeconds(1)).toBe(2);
    expect(outboxRetryDelaySeconds(5)).toBe(32);
    expect(outboxRetryDelaySeconds(100)).toBe(256);
  });
  it('keeps each polling pass bounded for load safety', () => {
    expect(outboxBatchSize).toBeGreaterThan(0);
    expect(outboxBatchSize).toBeLessThanOrEqual(20);
  });
});
