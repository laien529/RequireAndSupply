import { DomainError } from '@creator-collab/shared';

export const assessmentTags = ['PREFERRED', 'CAUTION', 'NOT_RECOMMENDED'] as const;
export type AssessmentTag = (typeof assessmentTags)[number];

export function assertManualAssessment(tag: string, reason: string): asserts tag is AssessmentTag {
  if (!assessmentTags.includes(tag as AssessmentTag)) {
    throw validationError('tag 仅支持 PREFERRED、CAUTION 或 NOT_RECOMMENDED');
  }
  if (reason.trim().length === 0 || reason.length > 1_000) {
    throw validationError('reason 必须填写且不超过 1000 个字符');
  }
}

function validationError(detail: string): DomainError {
  return new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
