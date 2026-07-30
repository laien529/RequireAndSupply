import { describe, expect, it } from 'vitest';
import { assertEscrowAvailable, assertMcnRelationActiveEffective } from './commercial.policy.js';

describe('commercial acceptance policy', () => {
  it('rejects an expired MCN relation', () => {
    expect(() =>
      assertMcnRelationActiveEffective(
        {
          status: 'ACTIVE',
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          effectiveTo: new Date('2026-07-01T00:00:00Z'),
        },
        new Date('2026-07-28T00:00:00Z'),
      ),
    ).toThrow(expect.objectContaining({ code: 'MCN_RELATION_NOT_ACTIVE_EFFECTIVE' }));
  });

  it('accounts for frozen allocations when testing escrow', () => {
    expect(() =>
      assertEscrowAvailable({
        fundedAmountMinor: 500000n,
        releasedAmountMinor: 0n,
        refundedAmountMinor: 0n,
        reservedAmountMinor: 400000n,
        requiredAmountMinor: 200000n,
      }),
    ).toThrow(expect.objectContaining({ code: 'ESCROW_INSUFFICIENT' }));
  });

  it('allows exactly available escrow', () => {
    expect(() =>
      assertEscrowAvailable({
        fundedAmountMinor: 500000n,
        releasedAmountMinor: 0n,
        refundedAmountMinor: 0n,
        reservedAmountMinor: 100000n,
        requiredAmountMinor: 400000n,
      }),
    ).not.toThrow();
  });
});
