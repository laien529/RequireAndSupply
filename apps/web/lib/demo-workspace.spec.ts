import { describe, expect, it } from 'vitest';

import {
  DEMO_STATUSES,
  amountMinorFromYuanInput,
  filterActiveCreators,
  initialCreatorListFilters,
  isPositiveWholeNumber,
  pendingPromotionListStatus,
  platformCreators,
  promotionMetadata,
  promotionSelectionSummary,
  promotionSettings,
  yuanInputFromAmountMinor,
  portalModules,
  statusPresentation,
} from './demo-workspace';
import { PORTALS } from './demo-accounts';
import { portalContent } from './portal';

describe('demo workspace fixtures', () => {
  it('covers every non-home navigation module for all portals', () => {
    for (const portal of PORTALS) {
      expect(portalModules[portal].map((module) => module.name)).toEqual(portalContent[portal].navigation.slice(1));
    }
  });

  it('gives each fixture status a presentation instead of rendering raw status codes', () => {
    for (const status of DEMO_STATUSES) {
      expect(statusPresentation[status].title).not.toBe(status);
    }
  });

  it('only exposes active registered creators to merchants', () => {
    const creators = filterActiveCreators(initialCreatorListFilters, []);

    expect(creators).toHaveLength(5);
    expect(creators.every((creator) => creator.lifecycle === 'ACTIVE')).toBe(true);
    expect(creators.map((creator) => creator.id)).not.toContain('creator-disabled');
    expect(creators.map((creator) => creator.id)).not.toContain('creator-cancelled');
    expect(platformCreators).toHaveLength(7);
  });

  it('combines creator filters with the merchant favorites list', () => {
    const creators = filterActiveCreators(
      { ...initialCreatorListFilters, category: '穿搭', favoritesOnly: true, platform: '小红书' },
      ['creator-lin', 'creator-tang'],
    );

    expect(creators.map((creator) => creator.id)).toEqual(['creator-lin']);
  });

  it('shows the merchant the first pending promotion step instead of the completed funding step', () => {
    expect(pendingPromotionListStatus('FUNDED')).toBe('PENDING_SELECTION');
    expect(pendingPromotionListStatus('DRAFT')).toBe('DRAFT');
    expect(pendingPromotionListStatus('PENDING_SELECTION')).toBe('PENDING_SELECTION');
  });

  it('does not expose funding states in the service-provider commercial-project source', () => {
    const commercialProjects = portalModules.mcn.find((module) => module.name === '商业项目');

    expect(commercialProjects?.rows.map((row) => row.status)).not.toContain('PENDING_FUNDING');
  });

  it('sends every home dashboard metric to the complete target list', () => {
    for (const content of Object.values(portalContent)) {
      expect(content.metrics.every((metric) => !('statusFilter' in metric))).toBe(true);
    }
  });

  it('requires an explicit promotion expansion once selected creators exceed the preset', () => {
    expect(promotionSelectionSummary(12, 12)).toEqual({ additionalCreatorCount: 0, isExpanded: false });
    expect(promotionSelectionSummary(14, 12)).toEqual({ additionalCreatorCount: 2, isExpanded: true });
    expect(promotionMetadata(promotionSettings['campaign-autumn']!, 14)).toEqual([
      '预算 ¥48,000',
      '已选择 14 / 预设 12 名额',
      '已扩充 2 位达人',
      '发布平台：不限',
    ]);
  });

  it('validates manually entered promotion money and whole-number limits without floating-point conversion', () => {
    expect(amountMinorFromYuanInput('48000')).toBe('4800000');
    expect(amountMinorFromYuanInput('12.34')).toBe('1234');
    expect(amountMinorFromYuanInput('12.345')).toBeNull();
    expect(amountMinorFromYuanInput('0')).toBeNull();
    expect(yuanInputFromAmountMinor('1234')).toBe('12.34');
    expect(isPositiveWholeNumber('12')).toBe(true);
    expect(isPositiveWholeNumber('1.5')).toBe(false);
  });
});
