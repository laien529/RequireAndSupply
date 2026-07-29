import { describe, expect, it } from 'vitest';

import { deriveFundsFinalityGuidance } from './funds-finality.policy.js';

describe('deriveFundsFinalityGuidance', () => {
  it('keeps cancellation, allocation refunds, and clawbacks unavailable', () => {
    const result = deriveFundsFinalityGuidance({
      collaborationStatus: 'IN_PROGRESS',
      openDispute: false,
      unfinishedSettlementLineCount: 0,
    });
    expect(result.map((item) => item.code)).toEqual([
      'ACCEPTED_COLLABORATION_CANCELLATION_UNAVAILABLE',
      'ALLOCATION_REFUND_UNAVAILABLE',
      'COMPLETED_PAYOUT_FINAL',
      'DISPUTE_REQUIRED_FOR_PERFORMANCE_EXCEPTION',
    ]);
  });

  it('describes the block/release boundary for an open dispute', () => {
    const result = deriveFundsFinalityGuidance({
      collaborationStatus: 'DISPUTED',
      openDispute: true,
      unfinishedSettlementLineCount: 2,
    });
    expect(result.map((item) => item.code)).toContain('OPEN_DISPUTE_BLOCKS_SETTLEMENT');
    expect(result.map((item) => item.code)).not.toContain('UNFINISHED_SETTLEMENT_REMAINS_FROZEN');
  });
});
