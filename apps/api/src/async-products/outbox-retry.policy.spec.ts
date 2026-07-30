import { describe, expect, it } from 'vitest';
import { canRetryOutboxEvent } from './outbox-retry.policy.js';

describe('outbox retry policy', () => {
  const now = new Date('2026-07-29T00:00:00.000Z');
  it('allows only failed or expired leased unpublished delivery', () => {
    expect(canRetryOutboxEvent({ publishedAt: null, lastError: 'timeout', lockedAt: null }, now)).toBe(true);
    expect(canRetryOutboxEvent({ publishedAt: null, lastError: null, lockedAt: new Date('2026-07-28T23:57:00.000Z') }, now)).toBe(true);
    expect(canRetryOutboxEvent({ publishedAt: null, lastError: null, lockedAt: null }, now)).toBe(false);
    expect(canRetryOutboxEvent({ publishedAt: now, lastError: 'timeout', lockedAt: null }, now)).toBe(false);
  });
});
