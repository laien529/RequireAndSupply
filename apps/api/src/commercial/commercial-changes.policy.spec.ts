import { describe, expect, it } from 'vitest';

import {
  additionalFundingRequired,
  assertClassifiedNewRequirement,
  assertProposalActionable,
} from './commercial-changes.policy.js';

describe('commercial change policy', () => {
  it('accepts only the explicit Phase 4 new-requirement outcome as a source', () => {
    expect(() => assertClassifiedNewRequirement('OPEN')).toThrow(
      expect.objectContaining({ code: 'CHANGE_PROPOSAL_SOURCE_NOT_CLASSIFIED' }),
    );
    expect(() => assertClassifiedNewRequirement('CLASSIFIED_AS_NEW_REQUIREMENT')).not.toThrow();
  });

  it('calculates funding against immutable allocations, not a mutable task budget', () => {
    expect(
      additionalFundingRequired({
        requiredAmountMinor: 120_000n,
        fundedAmountMinor: 500_000n,
        releasedAmountMinor: 0n,
        refundedAmountMinor: 0n,
        reservedAmountMinor: 450_000n,
      }),
    ).toBe(70_000n);
  });

  it('rejects expired and already-decided proposals', () => {
    const now = new Date('2026-07-28T00:00:00Z');
    expect(() => assertProposalActionable('PROPOSED', new Date('2026-07-27T00:00:00Z'), now)).toThrow(
      expect.objectContaining({ code: 'CHANGE_PROPOSAL_EXPIRED' }),
    );
    expect(() => assertProposalActionable('EFFECTIVE', new Date('2026-07-29T00:00:00Z'), now)).toThrow(
      expect.objectContaining({ code: 'CHANGE_PROPOSAL_STATE_CONFLICT' }),
    );
  });
});
