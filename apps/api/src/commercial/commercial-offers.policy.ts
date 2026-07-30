import { DomainError } from '@creator-collab/shared';

export type McnOfferTermInput = {
  relationId: string;
  type: 'MCN_COMMISSION' | 'MCN_SERVICE_FEE';
  calculationMode: 'FIXED' | 'PERCENTAGE';
  amountMinor?: string;
  rateBasisPoints?: number;
};

export type FrozenOfferPrice = {
  type: 'BASE' | 'MCN_COMMISSION' | 'MCN_SERVICE_FEE';
  payerOrganizationId: string;
  beneficiaryOrganizationId: string;
  amountMinor: string;
  currency: string;
  calculationMode: 'FIXED' | 'PERCENTAGE';
  calculationBaseAmountMinor?: string;
  rateBasisPoints?: number;
  visibilityScope: 'ALL_PARTIES' | 'MCN_AND_CREATOR';
  earnedCondition: 'RESULT_ACCEPTED';
  refundPolicy: 'FULLY_REFUNDABLE_UNTIL_EARNED';
  sourcePriceItemIndex?: number;
};

export function validateMcnOfferTerms(terms: readonly McnOfferTermInput[]): void {
  if (terms.length > 2) invalid('一份报价最多两个直接 MCN 条款');
  const commission = terms.filter((term) => term.type === 'MCN_COMMISSION');
  const service = terms.filter((term) => term.type === 'MCN_SERVICE_FEE');
  if (commission.length > 1 || service.length > 1) invalid('每份报价最多一个抽佣和一个服务费');
  for (const term of terms) {
    if (term.type === 'MCN_SERVICE_FEE' && term.calculationMode !== 'FIXED')
      invalid('MCN 服务费必须是固定金额');
    if (term.calculationMode === 'PERCENTAGE') {
      if (!Number.isInteger(term.rateBasisPoints) || (term.rateBasisPoints ?? 0) < 0 || (term.rateBasisPoints ?? 0) > 10_000)
        invalid('抽佣比例必须是 0 至 10000 的整数 basis points');
      if (term.amountMinor !== undefined) invalid('比例抽佣不得同时提交固定金额');
    } else if (!isPositiveMinor(term.amountMinor)) {
      invalid('固定 MCN 金额必须为正整数分字符串');
    }
  }
}

export function buildFrozenOfferPrices(input: {
  creatorFeeAmountMinor: string;
  currency: string;
  merchantOrganizationId: string;
  creatorOrganizationId: string;
  terms: Array<McnOfferTermInput & { mcnOrganizationId: string }>;
}): FrozenOfferPrice[] {
  if (!isPositiveMinor(input.creatorFeeAmountMinor)) invalid('creatorFeeAmountMinor 必须为正整数分字符串');
  validateMcnOfferTerms(input.terms);
  const base = BigInt(input.creatorFeeAmountMinor);
  const commissionTerm = input.terms.find((term) => term.type === 'MCN_COMMISSION');
  const commission = !commissionTerm ? 0n : commissionTerm.calculationMode === 'PERCENTAGE'
    ? (base * BigInt(commissionTerm.rateBasisPoints ?? 0)) / 10_000n
    : BigInt(commissionTerm.amountMinor ?? '0');
  if (commission >= base) invalid('MCN 抽佣必须小于达人合作收入');
  const prices: FrozenOfferPrice[] = [{
    type: 'BASE', payerOrganizationId: input.merchantOrganizationId,
    beneficiaryOrganizationId: input.creatorOrganizationId, amountMinor: (base - commission).toString(),
    currency: input.currency, calculationMode: 'FIXED', visibilityScope: 'ALL_PARTIES',
    earnedCondition: 'RESULT_ACCEPTED', refundPolicy: 'FULLY_REFUNDABLE_UNTIL_EARNED',
  }];
  if (commissionTerm && commission > 0n) prices.push({
    type: 'MCN_COMMISSION', payerOrganizationId: input.merchantOrganizationId,
    beneficiaryOrganizationId: commissionTerm.mcnOrganizationId, amountMinor: commission.toString(),
    currency: input.currency, calculationMode: commissionTerm.calculationMode,
    ...(commissionTerm.calculationMode === 'PERCENTAGE'
      ? { calculationBaseAmountMinor: base.toString(), rateBasisPoints: commissionTerm.rateBasisPoints }
      : {}),
    visibilityScope: 'MCN_AND_CREATOR', earnedCondition: 'RESULT_ACCEPTED',
    refundPolicy: 'FULLY_REFUNDABLE_UNTIL_EARNED', sourcePriceItemIndex: 0,
  });
  const service = input.terms.find((term) => term.type === 'MCN_SERVICE_FEE');
  if (service) prices.push({
    type: 'MCN_SERVICE_FEE', payerOrganizationId: input.merchantOrganizationId,
    beneficiaryOrganizationId: service.mcnOrganizationId, amountMinor: service.amountMinor!,
    currency: input.currency, calculationMode: 'FIXED', visibilityScope: 'ALL_PARTIES',
    earnedCondition: 'RESULT_ACCEPTED', refundPolicy: 'FULLY_REFUNDABLE_UNTIL_EARNED',
  });
  return prices;
}

export function isPositiveMinor(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
}

function invalid(detail: string): never {
  throw new DomainError({ code: 'VALIDATION_ERROR', title: '报价条款无效', detail, status: 400 });
}
