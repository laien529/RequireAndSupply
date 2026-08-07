import { describe, expect, it } from 'vitest';

import { DomainError } from '@creator-collab/shared';

import { assessmentTags, assertManualAssessment } from './creator-roster.policy.js';

describe('MCN creator roster assessment vocabulary', () => {
  it('only exposes explicit manual assessment labels', () => {
    expect(assessmentTags).toEqual(['PREFERRED', 'CAUTION', 'NOT_RECOMMENDED']);
    expect(assessmentTags).not.toContain('AUTO_REJECT');
  });

  it('requires a human reason and never permits an arbitrary label', () => {
    expect(() => assertManualAssessment('PREFERRED', '按时交付，近三次审核无返工。')).not.toThrow();
    expect(() => assertManualAssessment('AUTO_REJECT', '系统判断')).toThrow(DomainError);
    expect(() => assertManualAssessment('CAUTION', '   ')).toThrow(DomainError);
  });
});
