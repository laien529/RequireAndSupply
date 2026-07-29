import { describe, expect, it } from 'vitest';
import { canEnablePush, isValidPushEndpoint } from './notification-preferences.policy.js';

describe('notification preference policy', () => {
  it('requires an HTTPS endpoint before push can be enabled', () => {
    expect(canEnablePush(null)).toBe(false);
    expect(canEnablePush('http://push.example/device')).toBe(false);
    expect(canEnablePush('https://push.example/device')).toBe(true);
  });
  it('does not accept malformed destinations into the durable delivery queue', () => {
    expect(isValidPushEndpoint('not-a-url')).toBe(false);
    expect(isValidPushEndpoint('https://push.example/device')).toBe(true);
  });
});
