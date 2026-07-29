import { describe, expect, it } from 'vitest';
import { DomainError } from '@creator-collab/shared';

import { normalizeMarketplaceSearchFilters } from './marketplace-search.policy.js';
import { buildSearchQuery } from './marketplace-search.service.js';

describe('marketplace task matching policy', () => {
  it('uses only explicit creator filters and preserves BIGINT fee values as strings', () => {
    const filters = normalizeMarketplaceSearchFilters({
      query: '  夏季发布  ',
      currency: 'cny',
      minimumCreatorFeeAmountMinor: '59900',
      maximumCreatorFeeAmountMinor: '120000',
      requirementTypes: ['url', 'ASSET'],
      limit: '10',
    });
    expect(filters).toEqual({
      query: '夏季发布',
      currency: 'CNY',
      minimumCreatorFeeAmountMinor: '59900',
      maximumCreatorFeeAmountMinor: '120000',
      requirementTypes: ['URL', 'ASSET'],
      limit: 10,
    });
  });

  it('rejects impossible fee ranges and unsupported requirement types', () => {
    expect(errorCode(() => normalizeMarketplaceSearchFilters({
      minimumCreatorFeeAmountMinor: '2',
      maximumCreatorFeeAmountMinor: '1',
    }))).toBe('VALIDATION_ERROR');
    expect(errorCode(() => normalizeMarketplaceSearchFilters({
      requirementTypes: 'AUDIENCE_SCORE',
    }))).toBe('VALIDATION_ERROR');
  });

  it('queries only the rebuildable task-search projection and never credit metrics', () => {
    const query = buildSearchQuery(
      normalizeMarketplaceSearchFilters({ requirementTypes: 'URL', limit: '5' }),
    );
    expect(query.text).toContain('marketplace_task_search_projections');
    expect(query.text).not.toContain('organization_credit_metrics');
    expect(query.values).toEqual([['URL'], 5]);
  });
});

function errorCode(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    return (error as DomainError).code;
  }
  throw new Error('expected a domain error');
}
