import { describe, expect, it } from 'vitest';
import { derivePaymentStageSettlementStatus, splitStageAmount } from './payment-stages.policy.js';

describe('Phase 13 payment-stage policy', () => {
  it('uses floor for stage one and assigns the exact remainder to stage two', () => {
    expect(splitStageAmount(101n, 3000)).toEqual([30n, 71n]);
    expect(splitStageAmount(1n, 3000)).toEqual([0n, 1n]);
  });
  it('rejects a non-linear or zero stage ratio', () => {
    expect(() => splitStageAmount(100n, 0)).toThrow(expect.objectContaining({ code: 'PAYMENT_STAGE_PLAN_INVALID' }));
    expect(() => splitStageAmount(100n, 10_000)).toThrow(expect.objectContaining({ code: 'PAYMENT_STAGE_PLAN_INVALID' }));
  });
  it('does not treat a blocked recipient as paid', () => {
    expect(derivePaymentStageSettlementStatus(['COMPLETED', 'BLOCKED'])).toBe('PARTIALLY_SETTLED');
    expect(derivePaymentStageSettlementStatus(['BLOCKED', 'FAILED'])).toBe('BLOCKED');
  });
});
