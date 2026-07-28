import { describe, expect, it } from 'vitest';

import { acceptanceWindowMs, assertAutoAcceptanceDue, deriveSettlementStatus } from './publications.policy.js';

describe('Phase 6 acceptance and settlement policy', () => {
  it('allows automatic acceptance only after the full 72-hour UTC guard', () => {
    const verified = new Date('2026-07-01T00:00:00.000Z');
    try {
      assertAutoAcceptanceDue(verified, new Date(verified.valueOf() + acceptanceWindowMs - 1));
      throw new Error('expected automatic acceptance guard to reject');
    } catch (error) {
      expect((error as { code?: string }).code).toBe('AUTO_ACCEPTANCE_NOT_DUE');
    }
    expect(() => assertAutoAcceptanceDue(verified, new Date(verified.valueOf() + acceptanceWindowMs))).not.toThrow();
  });

  it('keeps a failed beneficiary independent from completed beneficiaries', () => {
    expect(deriveSettlementStatus(['COMPLETED', 'FAILED'])).toBe('PARTIALLY_SETTLED');
    expect(deriveSettlementStatus(['FAILED'])).toBe('FAILED');
    expect(deriveSettlementStatus(['COMPLETED', 'COMPLETED'])).toBe('COMPLETED');
  });
});
