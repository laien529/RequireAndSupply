import { DomainError } from '@creator-collab/shared';

export function assertClassifiedNewRequirement(issueStatus: string): void {
  if (issueStatus !== 'CLASSIFIED_AS_NEW_REQUIREMENT') {
    throw new DomainError({
      code: 'CHANGE_PROPOSAL_SOURCE_NOT_CLASSIFIED',
      title: '商业变更只能来源于已归类的新增需求',
      status: 409,
    });
  }
}

export function assertProposalActionable(status: string, expiresAt: Date, now: Date): void {
  if (expiresAt <= now) {
    throw new DomainError({
      code: 'CHANGE_PROPOSAL_EXPIRED',
      title: '商业变更提案已过期',
      status: 409,
    });
  }
  if (status !== 'PROPOSED') {
    throw new DomainError({
      code: 'CHANGE_PROPOSAL_STATE_CONFLICT',
      title: '商业变更提案当前不能由达人决策',
      status: 409,
    });
  }
}

export function additionalFundingRequired(input: {
  requiredAmountMinor: bigint;
  fundedAmountMinor: bigint;
  releasedAmountMinor: bigint;
  refundedAmountMinor: bigint;
  reservedAmountMinor: bigint;
}): bigint {
  const available =
    input.fundedAmountMinor -
    input.releasedAmountMinor -
    input.refundedAmountMinor -
    input.reservedAmountMinor;
  return input.requiredAmountMinor > available ? input.requiredAmountMinor - available : 0n;
}
