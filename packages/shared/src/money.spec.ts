import { describe, expect, it } from 'vitest';

import { addMoney, money } from './money.js';

describe('money', () => {
  it('adds BigInt minor amounts in the same currency', () => {
    expect(addMoney(money(59900n, 'CNY'), money(100n, 'CNY'))).toEqual({
      amountMinor: 60000n,
      currency: 'CNY',
    });
  });

  it('rejects an invalid ISO currency code', () => {
    expect(() => money(1n, 'cny')).toThrow('ISO 4217');
  });
});
