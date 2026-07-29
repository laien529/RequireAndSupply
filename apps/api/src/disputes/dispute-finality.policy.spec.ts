import { describe, expect, it } from 'vitest';

import { deriveDisputeFinalityGuidance } from './dispute-finality.policy.js';

describe('deriveDisputeFinalityGuidance', () => {
  it('requires manual operations after a merchant-refund decision', () => {
    const guidance = deriveDisputeFinalityGuidance({
      disputeStatus: 'RESOLVED_REFUNDED',
      blockedLineCount: 2,
      escrowAvailableAmountMinor: 100n,
    });
    expect(guidance.map((item) => item.code)).toContain('REFUND_RESIDUAL_REQUIRES_MANUAL_OPERATIONS');
    expect(guidance.map((item) => item.code)).toContain('BLOCKED_LINES_REQUIRE_EXPLICIT_EXISTING_DECISION');
  });

  it('never suggests an allocation refund when no escrow remains', () => {
    const guidance = deriveDisputeFinalityGuidance({
      disputeStatus: 'OPEN',
      blockedLineCount: 0,
      escrowAvailableAmountMinor: 0n,
    });
    expect(guidance.map((item) => item.code)).toContain('NO_ESCROW_AVAILABLE_FOR_ADDITIONAL_REFUND');
    expect(guidance.map((item) => item.code)).toContain('NO_ALLOCATION_REFUND_OR_RECIPIENT_REPLACEMENT');
  });
});
