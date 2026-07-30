import { describe, expect, it } from 'vitest';
import {
  assertTaskClosureCollaborationStatus,
  deriveRefundableAmount,
} from './task-escrow-refunds.policy.js';

describe('task escrow refund policy', () => {
  it('returns only funded escrow not released or previously refunded', () => {
    expect(deriveRefundableAmount(10000n, 7000n, 1000n)).toBe(2000n);
  });
  it('rejects impossible negative escrow', () => {
    expect(() => deriveRefundableAmount(100n, 90n, 20n)).toThrow('托管余额不一致');
  });
  it('allows only settled or zero-money closed collaboration history', () => {
    expect(() => assertTaskClosureCollaborationStatus('SETTLED')).not.toThrow();
    expect(() => assertTaskClosureCollaborationStatus('NEGOTIATION_CLOSED')).not.toThrow();
    expect(() => assertTaskClosureCollaborationStatus('DISPUTED')).toThrow(
      '仍有未完成或争议中的合作',
    );
  });
});
