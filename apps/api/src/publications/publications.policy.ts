import { DomainError } from '@creator-collab/shared';

export const acceptanceWindowMs = 72 * 60 * 60 * 1000;

export function assertPublicationSubmissionState(status: string): void {
  if (status !== 'APPROVED_TO_PUBLISH') {
    throw new DomainError({ code: 'PUBLICATION_SUBMISSION_STATE_CONFLICT', title: '当前合作尚未获准发布', status: 409 });
  }
}

export function assertVerificationState(status: string): void {
  if (status !== 'PUBLISHED') {
    throw new DomainError({ code: 'PUBLICATION_VERIFICATION_STATE_CONFLICT', title: '当前合作不能进行发布验证', status: 409 });
  }
}

export function assertAcceptanceState(status: string): void {
  if (status !== 'AWAITING_ACCEPTANCE') {
    throw new DomainError({ code: 'RESULT_ACCEPTANCE_STATE_CONFLICT', title: '当前合作尚未等待验收', status: 409 });
  }
}

export function assertAutoAcceptanceDue(verifiedAt: Date | null, now: Date): void {
  if (verifiedAt === null || now.valueOf() < verifiedAt.valueOf() + acceptanceWindowMs) {
    throw new DomainError({ code: 'AUTO_ACCEPTANCE_NOT_DUE', title: '尚未达到 72 小时自动验收条件', status: 409 });
  }
}

export function deriveSettlementStatus(lines: readonly string[]): 'COMPLETED' | 'PARTIALLY_SETTLED' | 'FAILED' | 'PENDING' | 'BLOCKED' {
  if (lines.length === 0 || lines.every((status) => status === 'PENDING')) return 'PENDING';
  if (lines.every((status) => status === 'COMPLETED')) return 'COMPLETED';
  if (lines.some((status) => status === 'COMPLETED')) return 'PARTIALLY_SETTLED';
  if (lines.some((status) => status === 'BLOCKED')) return 'BLOCKED';
  return 'FAILED';
}
