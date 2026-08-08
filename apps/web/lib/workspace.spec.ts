import { describe, expect, it } from 'vitest';

import {
  WORKFLOW_STATUSES,
  amountMinorFromYuanInput,
  isPositiveWholeNumber,
  pendingPromotionListStatus,
  promotionMetadata,
  promotionSelectionSummary,
  unrestrictedPromotionTaskRequirements,
  yuanInputFromAmountMinor,
  statusPresentation,
} from './workspace';

describe('workspace helper utilities', () => {
  it('gives each workflow status a presentation title and badge style', () => {
    for (const status of WORKFLOW_STATUSES) {
      expect(statusPresentation[status].title).not.toBe(status);
      expect(statusPresentation[status].title).toBeTruthy();
    }
  });

  it('calculates the next promotion list pending status correctly', () => {
    expect(pendingPromotionListStatus('FUNDED')).toBe('PENDING_SELECTION');
    expect(pendingPromotionListStatus('DRAFT')).toBe('DRAFT');
    expect(pendingPromotionListStatus('PENDING_SELECTION')).toBe('PENDING_SELECTION');
  });

  it('requires an explicit promotion expansion once selected creators exceed the preset', () => {
    expect(promotionSelectionSummary(12, 12)).toEqual({ additionalCreatorCount: 0, isExpanded: false });
    expect(promotionSelectionSummary(14, 12)).toEqual({ additionalCreatorCount: 2, isExpanded: true });

    const sampleSettings = {
      budgetAmountMinor: '4800000',
      targetCreatorCount: 12,
      existingSelectedCreatorCount: 8,
      taskDescription: '',
      attachments: [],
      taskRequirements: unrestrictedPromotionTaskRequirements,
    };

    expect(promotionMetadata(sampleSettings, 14)).toEqual([
      '预算 ¥48,000',
      '已选择 14 / 预设 12 名额',
      '已扩充 2 位达人',
      '发布平台：不限',
    ]);
  });

  it('validates money inputs and whole-number limits without floating-point conversion', () => {
    expect(amountMinorFromYuanInput('48000')).toBe('4800000');
    expect(amountMinorFromYuanInput('12.34')).toBe('1234');
    expect(amountMinorFromYuanInput('12.345')).toBeNull();
    expect(amountMinorFromYuanInput('0')).toBeNull();
    expect(yuanInputFromAmountMinor('1234')).toBe('12.34');
    expect(isPositiveWholeNumber('12')).toBe(true);
    expect(isPositiveWholeNumber('1.5')).toBe(false);
  });
});
