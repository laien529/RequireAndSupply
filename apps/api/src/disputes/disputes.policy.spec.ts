import { describe, expect, it } from 'vitest';
import { DomainError } from '@creator-collab/shared';

import { assertDisputeOpenable, assertOpenDispute, deriveBlockedSettlementStatus } from './disputes.policy.js';

describe('dispute policy', () => {
  it('allows an active collaboration but never a selected or settled one', () => {
    expect(() => assertDisputeOpenable('AWAITING_ACCEPTANCE')).not.toThrow();
    expect(() => assertDisputeOpenable('SELECTED')).toThrow(DomainError);
    expect(() => assertDisputeOpenable('SETTLED')).toThrow(DomainError);
  });

  it('accepts evidence and arbitration only while the dispute is open', () => {
    expect(() => assertOpenDispute('OPEN')).not.toThrow();
    expect(() => assertOpenDispute('RESOLVED_RELEASED')).toThrow(/争议已结束/);
  });

  it('keeps completed payouts visible as partial while all unfinished lines are blocked', () => {
    expect(deriveBlockedSettlementStatus(['BLOCKED', 'BLOCKED'])).toBe('BLOCKED');
    expect(deriveBlockedSettlementStatus(['COMPLETED', 'BLOCKED'])).toBe('PARTIALLY_SETTLED');
    expect(deriveBlockedSettlementStatus(['PENDING', 'FAILED'])).toBe('FAILED');
  });
});
