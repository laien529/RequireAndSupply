import { describe, expect, it } from 'vitest';
import { calculateMcnCommission } from './price.policy.js';

const input = {
  creatorFeeAmountMinor: 500000n,
  merchantOrganizationId: 'merchant',
  creatorOrganizationId: 'creator',
  mcnOrganizationId: 'mcn',
};
describe('MCN commercial preview policy', () => {
  it('rounds a 20% commission in integer minor units and preserves total', () => {
    const prices = calculateMcnCommission({ ...input, mode: 'PERCENTAGE', rateBasisPoints: 2000 });
    expect(prices.map((price) => price.amountMinor)).toEqual([400000n, 100000n]);
  });
  it('rejects a commission greater than creator income', () => {
    expect(() =>
      calculateMcnCommission({
        ...input,
        mode: 'FIXED_PER_COLLABORATION',
        fixedFeeAmountMinor: 500001n,
      }),
    ).toThrow();
  });
});
