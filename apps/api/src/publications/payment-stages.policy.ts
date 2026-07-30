import { DomainError } from '@creator-collab/shared';

export function splitStageAmount(amountMinor: bigint, stageOneRateBasisPoints: number): [bigint, bigint] {
  if (!Number.isInteger(stageOneRateBasisPoints) || stageOneRateBasisPoints < 1 || stageOneRateBasisPoints > 9999)
    throw new DomainError({ code: 'PAYMENT_STAGE_PLAN_INVALID', title: '付款阶段比例无效', status: 409 });
  if (amountMinor < 0n)
    throw new DomainError({ code: 'PAYMENT_STAGE_AMOUNT_INVALID', title: '付款阶段金额无效', status: 409 });
  const first = (amountMinor * BigInt(stageOneRateBasisPoints)) / 10_000n;
  return [first, amountMinor - first];
}

export function derivePaymentStageSettlementStatus(lines: readonly string[]): 'COMPLETED' | 'PARTIALLY_SETTLED' | 'FAILED' | 'PENDING' | 'BLOCKED' {
  if (!lines.length || lines.every((status) => status === 'PENDING')) return 'PENDING';
  if (lines.every((status) => status === 'COMPLETED')) return 'COMPLETED';
  if (lines.some((status) => status === 'COMPLETED')) return 'PARTIALLY_SETTLED';
  if (lines.some((status) => status === 'BLOCKED')) return 'BLOCKED';
  return 'FAILED';
}
