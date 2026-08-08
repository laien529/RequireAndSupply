import { describe, expect, it } from 'vitest';

import {
  DEMO_STATUSES,
  amountMinorFromYuanInput,
  isPositiveWholeNumber,
  pendingPromotionListStatus,
  yuanInputFromAmountMinor,
  statusPresentation,
} from './demo-workspace';

describe('demo workspace helper utilities', () => {
  it('gives each fixture status a presentation instead of rendering raw status codes', () => {
    for (const status of DEMO_STATUSES) {
      expect(statusPresentation[status].title).not.toBe(status);
    }
  });

  it('shows the merchant the first pending promotion step instead of the completed funding step', () => {
    expect(pendingPromotionListStatus('FUNDED')).toBe('PENDING_SELECTION');
    expect(pendingPromotionListStatus('DRAFT')).toBe('DRAFT');
    expect(pendingPromotionListStatus('PENDING_SELECTION')).toBe('PENDING_SELECTION');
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
