import { describe, expect, it } from 'vitest';

import { DomainError } from '@creator-collab/shared';

import {
  assertEffectivePeriod,
  assertRelationTransition,
  validateDefaultFeeRule,
} from './creator-management-relation.policy.js';

describe('CreatorManagementRelation policy', () => {
  it('accepts the two supported quote-input fee shapes without using floating point', () => {
    expect(() =>
      validateDefaultFeeRule({ mode: 'PERCENTAGE', commissionRateBasisPoints: 2000 }),
    ).not.toThrow();
    expect(() =>
      validateDefaultFeeRule({ mode: 'FIXED_PER_COLLABORATION', fixedFeeAmountMinor: '50000' }),
    ).not.toThrow();
  });

  it('rejects a fee shape that would be ambiguous at commercial-preview time', () => {
    expect(() =>
      validateDefaultFeeRule({
        mode: 'PERCENTAGE',
        commissionRateBasisPoints: 2000,
        fixedFeeAmountMinor: '1',
      }),
    ).toThrow(DomainError);
    expect(() =>
      validateDefaultFeeRule({ mode: 'FIXED_PER_COLLABORATION', fixedFeeAmountMinor: '-1' }),
    ).toThrow(DomainError);
  });

  it('only permits the explicit DRAFT → ACTIVE → SUSPENDED → TERMINATED lifecycle', () => {
    expect(assertRelationTransition('DRAFT', 'activate')).toBe('ACTIVE');
    expect(assertRelationTransition('ACTIVE', 'suspend')).toBe('SUSPENDED');
    expect(assertRelationTransition('SUSPENDED', 'terminate')).toBe('TERMINATED');
    expect(() => assertRelationTransition('SUSPENDED', 'activate')).toThrow(DomainError);
    expect(() => assertRelationTransition('TERMINATED', 'terminate')).toThrow(DomainError);
  });

  it('requires an ordered UTC effective period', () => {
    const start = new Date('2026-07-01T00:00:00.000Z');
    expect(() => assertEffectivePeriod(start, new Date('2026-07-02T00:00:00.000Z'))).not.toThrow();
    expect(() => assertEffectivePeriod(start, new Date('2026-07-01T00:00:00.000Z'))).toThrow(
      DomainError,
    );
  });
});
