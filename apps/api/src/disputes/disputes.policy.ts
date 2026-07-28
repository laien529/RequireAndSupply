import { DomainError } from '@creator-collab/shared';

const disputableStates = new Set([
  'IN_PROGRESS',
  'CONTENT_SUBMITTED',
  'REVISION_REQUIRED',
  'APPROVED_TO_PUBLISH',
  'PUBLISHED',
  'VERIFYING',
  'AWAITING_ACCEPTANCE',
  'SETTLING',
  'PARTIALLY_SETTLED',
]);

export function assertDisputeOpenable(collaborationStatus: string): void {
  if (!disputableStates.has(collaborationStatus)) {
    throw new DomainError({ code: 'DISPUTE_OPEN_STATE_CONFLICT', title: '当前合作状态不能发起争议', status: 409 });
  }
}

export function assertOpenDispute(status: string): void {
  if (status !== 'OPEN') {
    throw new DomainError({ code: 'DISPUTE_STATE_CONFLICT', title: '争议已结束，不能再执行该动作', status: 409 });
  }
}

export function deriveBlockedSettlementStatus(lineStatuses: readonly string[]): 'PENDING' | 'FAILED' | 'PARTIALLY_SETTLED' | 'COMPLETED' | 'BLOCKED' {
  if (lineStatuses.length === 0 || lineStatuses.every((status) => status === 'PENDING')) return 'PENDING';
  if (lineStatuses.every((status) => status === 'COMPLETED')) return 'COMPLETED';
  if (lineStatuses.some((status) => status === 'COMPLETED')) return 'PARTIALLY_SETTLED';
  if (lineStatuses.some((status) => status === 'BLOCKED')) return 'BLOCKED';
  return 'FAILED';
}
