import { describe, expect, it } from 'vitest';

import { createDemoSession, DEMO_ACCOUNTS, readDemoSession, verifyDemoCredentials } from './demo-auth';

describe('demo authentication', () => {
  it('authenticates a test account only at its matching portal', () => {
    expect(
      verifyDemoCredentials('merchant', 'merchant.admin@demo.creator-collab.local', 'MerchantAdmin2026!'),
    ).toEqual(DEMO_ACCOUNTS.merchant);
    expect(
      verifyDemoCredentials('creator', 'merchant.admin@demo.creator-collab.local', 'MerchantAdmin2026!'),
    ).toBeNull();
  });

  it('rejects a modified or expired signed session', () => {
    const now = new Date('2026-07-29T00:00:00.000Z').getTime();
    const session = createDemoSession(DEMO_ACCOUNTS.mcn, now);

    expect(readDemoSession(session, now)).toEqual(DEMO_ACCOUNTS.mcn);
    expect(readDemoSession(`${session}changed`, now)).toBeNull();
    expect(readDemoSession(session, now + 8 * 60 * 60 * 1000)).toBeNull();
  });
});
