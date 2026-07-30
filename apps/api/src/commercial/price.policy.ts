import { DomainError } from '@creator-collab/shared';

export interface PreviewPrice {
  type: 'BASE' | 'MCN_SERVICE_FEE' | 'MCN_COMMISSION';
  amountMinor: bigint;
  payerOrganizationId: string;
  beneficiaryOrganizationId: string;
  calculationMode: 'FIXED' | 'PERCENTAGE';
  calculationBaseAmountMinor?: bigint;
  rateBasisPoints?: number;
}

export function calculateMcnCommission(input: {
  creatorFeeAmountMinor: bigint;
  merchantOrganizationId: string;
  creatorOrganizationId: string;
  mcnOrganizationId: string;
  mode: 'NONE' | 'PERCENTAGE' | 'FIXED_PER_COLLABORATION';
  rateBasisPoints?: number | null;
  fixedFeeAmountMinor?: bigint | null;
}): PreviewPrice[] {
  const base: PreviewPrice = {
    type: 'BASE',
    amountMinor: input.creatorFeeAmountMinor,
    payerOrganizationId: input.merchantOrganizationId,
    beneficiaryOrganizationId: input.creatorOrganizationId,
    calculationMode: 'FIXED',
  };
  if (input.mode === 'NONE') return [base];
  const commission =
    input.mode === 'PERCENTAGE'
      ? (input.creatorFeeAmountMinor * BigInt(input.rateBasisPoints ?? -1)) / 10_000n
      : (input.fixedFeeAmountMinor ?? -1n);
  if (commission < 0n || commission > input.creatorFeeAmountMinor)
    throw new DomainError({
      code: 'MCN_COMMISSION_INVALID',
      title: 'MCN 抽佣不得使达人应收为负',
      status: 409,
    });
  return [
    { ...base, amountMinor: input.creatorFeeAmountMinor - commission },
    {
      type: 'MCN_COMMISSION',
      amountMinor: commission,
      payerOrganizationId: input.merchantOrganizationId,
      beneficiaryOrganizationId: input.mcnOrganizationId,
      calculationMode: input.mode === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED',
      ...(input.mode === 'PERCENTAGE'
        ? {
            calculationBaseAmountMinor: input.creatorFeeAmountMinor,
            rateBasisPoints: input.rateBasisPoints ?? 0,
          }
        : {}),
    },
  ];
}
