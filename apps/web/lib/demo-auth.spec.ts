import { describe, expect, it } from 'vitest';

import {
  createDemoSession,
  DEMO_ACCOUNTS,
  getDemoSessionCookieName,
  readDemoSession,
  verifyDemoCredentials,
} from './demo-auth';

describe('demo authentication', () => {
  it('authenticates a test account only at its matching portal', () => {
    expect(
      verifyDemoCredentials('merchant', 'merchant@example.test', 'MerchantAdmin2026!'),
    ).toEqual(DEMO_ACCOUNTS.merchant);
    expect(
      verifyDemoCredentials('creator', 'merchant@example.test', 'MerchantAdmin2026!'),
    ).toBeNull();
  });

  it('generates isolated cookie names for each portal', () => {
    expect(getDemoSessionCookieName('merchant')).toBe('creator_collab_demo_session_merchant');
    expect(getDemoSessionCookieName('creator')).toBe('creator_collab_demo_session_creator');
    expect(getDemoSessionCookieName('mcn')).toBe('creator_collab_demo_session_mcn');
  });

  it('rejects a modified or expired signed session', () => {
    const now = new Date('2026-07-29T00:00:00.000Z').getTime();
    const session = createDemoSession(DEMO_ACCOUNTS.mcn, true, now);

    expect(readDemoSession(session, now)).toEqual(DEMO_ACCOUNTS.mcn);
    expect(readDemoSession(`${session}changed`, now)).toBeNull();
    expect(readDemoSession(session, now + 31 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  it('respects remember me flag for session expiration duration', () => {
    const now = new Date('2026-07-29T00:00:00.000Z').getTime();
    const shortSession = createDemoSession(DEMO_ACCOUNTS.merchant, false, now);
    const longSession = createDemoSession(DEMO_ACCOUNTS.merchant, true, now);

    // After 9 hours (beyond 8 hours short session)
    const afterNineHours = now + 9 * 60 * 60 * 1000;
    expect(readDemoSession(shortSession, afterNineHours)).toBeNull();
    expect(readDemoSession(longSession, afterNineHours)).toEqual(DEMO_ACCOUNTS.merchant);

    // After 25 days (within 30 days long session)
    const afterTwentyFiveDays = now + 25 * 24 * 60 * 60 * 1000;
    expect(readDemoSession(longSession, afterTwentyFiveDays)).toEqual(DEMO_ACCOUNTS.merchant);
  });
});
