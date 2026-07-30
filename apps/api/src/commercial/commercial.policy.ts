import { DomainError } from '@creator-collab/shared';

export function assertMcnRelationActiveEffective(
  relation: { status: string; effectiveFrom: Date; effectiveTo: Date | null },
  now: Date,
): void {
  if (
    relation.status !== 'ACTIVE' ||
    relation.effectiveFrom > now ||
    (relation.effectiveTo !== null && relation.effectiveTo <= now)
  ) {
    throw new DomainError({
      code: 'MCN_RELATION_NOT_ACTIVE_EFFECTIVE',
      title: 'MCN 关系未处于有效期，必须重新报价',
      status: 409,
    });
  }
}

export function assertEscrowAvailable(input: {
  fundedAmountMinor: bigint;
  releasedAmountMinor: bigint;
  refundedAmountMinor: bigint;
  reservedAmountMinor: bigint;
  requiredAmountMinor: bigint;
}): void {
  const available =
    input.fundedAmountMinor -
    input.releasedAmountMinor -
    input.refundedAmountMinor -
    input.reservedAmountMinor;
  if (available < input.requiredAmountMinor) {
    throw new DomainError({
      code: 'ESCROW_INSUFFICIENT',
      title: '托管资金不足以接受该合作',
      status: 409,
    });
  }
}
