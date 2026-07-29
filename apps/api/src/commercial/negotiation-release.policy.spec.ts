import { describe, expect, it } from 'vitest';

import { assertNegotiationReleasable } from './negotiation-release.policy.js';

describe('Phase 15 negotiation release policy', () => {
  it('allows only a selected, zero-money selection to return to the marketplace', () => {
    expect(() => assertNegotiationReleasable({ collaborationStatus: 'SELECTED', applicationStatus: 'SELECTED', hasFinancialFacts: false })).not.toThrow();
  });

  it('rejects accepted/closed collaborations, an inconsistent application, and any frozen finance fact', () => {
    expect(() => assertNegotiationReleasable({ collaborationStatus: 'IN_PROGRESS', applicationStatus: 'SELECTED', hasFinancialFacts: false })).toThrow(/未接受/);
    expect(() => assertNegotiationReleasable({ collaborationStatus: 'SELECTED', applicationStatus: 'APPLIED', hasFinancialFacts: false })).toThrow(/申请/);
    expect(() => assertNegotiationReleasable({ collaborationStatus: 'SELECTED', applicationStatus: 'SELECTED', hasFinancialFacts: true })).toThrow(/资金事实/);
  });
});
