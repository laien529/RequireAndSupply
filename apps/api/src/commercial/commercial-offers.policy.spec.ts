import { describe, expect, it } from 'vitest';

import { buildFrozenOfferPrices, validateMcnOfferTerms } from './commercial-offers.policy.js';

const base = {
  creatorFeeAmountMinor: '500000', currency: 'CNY', merchantOrganizationId: 'merchant',
  creatorOrganizationId: 'creator', terms: [],
};

describe('Phase 14 commercial offer pricing', () => {
  it('splits one commission from creator income and adds a merchant-funded service fee', () => {
    const prices = buildFrozenOfferPrices({ ...base, terms: [
      { relationId: 'commission-relation', mcnOrganizationId: 'commission-mcn', type: 'MCN_COMMISSION', calculationMode: 'PERCENTAGE', rateBasisPoints: 2000 },
      { relationId: 'service-relation', mcnOrganizationId: 'service-mcn', type: 'MCN_SERVICE_FEE', calculationMode: 'FIXED', amountMinor: '50000' },
    ] });
    expect(prices.map((price) => [price.type, price.amountMinor])).toEqual([
      ['BASE', '400000'], ['MCN_COMMISSION', '100000'], ['MCN_SERVICE_FEE', '50000'],
    ]);
    expect(prices.reduce((sum, price) => sum + BigInt(price.amountMinor), 0n)).toBe(550000n);
    expect(prices[1]).toMatchObject({ calculationBaseAmountMinor: '500000', rateBasisPoints: 2000, visibilityScope: 'MCN_AND_CREATOR' });
  });

  it('rejects a second commission, percentage service fee, and a commission that removes all creator income', () => {
    expect(() => validateMcnOfferTerms([
      { relationId: 'a', type: 'MCN_COMMISSION', calculationMode: 'FIXED', amountMinor: '1' },
      { relationId: 'b', type: 'MCN_COMMISSION', calculationMode: 'FIXED', amountMinor: '1' },
    ])).toThrow(/最多一个抽佣/);
    expect(() => validateMcnOfferTerms([
      { relationId: 'a', type: 'MCN_SERVICE_FEE', calculationMode: 'PERCENTAGE', rateBasisPoints: 1 },
    ])).toThrow(/服务费必须是固定金额/);
    expect(() => buildFrozenOfferPrices({ ...base, terms: [
      { relationId: 'a', mcnOrganizationId: 'mcn', type: 'MCN_COMMISSION', calculationMode: 'FIXED', amountMinor: '500000' },
    ] })).toThrow(/抽佣必须小于/);
  });
});
