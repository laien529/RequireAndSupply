import { DomainError } from '@creator-collab/shared';

const terminalCollaborationStatuses = new Set(['SETTLED', 'NEGOTIATION_CLOSED']);

export function assertTaskClosureCollaborationStatus(status: string): void {
  if (!terminalCollaborationStatuses.has(status)) {
    throw new DomainError({
      code: 'TASK_CLOSE_COLLABORATION_OUTSTANDING',
      title: '仍有未完成或争议中的合作，不能关闭任务',
      status: 409,
    });
  }
}

export function deriveRefundableAmount(
  fundedAmountMinor: bigint,
  releasedAmountMinor: bigint,
  refundedAmountMinor: bigint,
): bigint {
  const amount = fundedAmountMinor - releasedAmountMinor - refundedAmountMinor;
  if (amount < 0n)
    throw new DomainError({ code: 'ESCROW_BALANCE_INVALID', title: '托管余额不一致', status: 409 });
  return amount;
}
