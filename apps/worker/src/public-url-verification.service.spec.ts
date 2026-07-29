import { describe, expect, it } from 'vitest';
import {
  publicUrlCheckBatchSize,
  publicUrlCheckRetryDelaySeconds,
} from './public-url-verification.service.js';
describe('public URL verification recovery', () => {
  it('uses bounded retries', () => {
    expect(publicUrlCheckRetryDelaySeconds(1)).toBe(2);
    expect(publicUrlCheckRetryDelaySeconds(100)).toBe(3600);
  });
  it('keeps polling bounded', () => expect(publicUrlCheckBatchSize).toBeLessThanOrEqual(20));
});
