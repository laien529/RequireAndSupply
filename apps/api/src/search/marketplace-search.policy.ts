import { DomainError } from '@creator-collab/shared';

const requirementTypes = ['TEXT', 'URL', 'ASSET', 'CHECKLIST'] as const;
const bigintMaximum = 9_223_372_036_854_775_807n;

export type RequirementTypeFilter = (typeof requirementTypes)[number];

export interface MarketplaceSearchFilters {
  query?: string;
  currency?: string;
  minimumCreatorFeeAmountMinor?: string;
  maximumCreatorFeeAmountMinor?: string;
  requirementTypes: RequirementTypeFilter[];
  limit: number;
}

export function normalizeMarketplaceSearchFilters(input: {
  query?: string | string[];
  currency?: string | string[];
  minimumCreatorFeeAmountMinor?: string | string[];
  maximumCreatorFeeAmountMinor?: string | string[];
  requirementTypes?: string | string[];
  limit?: string | string[];
}): MarketplaceSearchFilters {
  const minimumCreatorFeeAmountMinor = optionalAmount(input.minimumCreatorFeeAmountMinor);
  const maximumCreatorFeeAmountMinor = optionalAmount(input.maximumCreatorFeeAmountMinor);
  if (
    minimumCreatorFeeAmountMinor !== undefined &&
    maximumCreatorFeeAmountMinor !== undefined &&
    BigInt(minimumCreatorFeeAmountMinor) > BigInt(maximumCreatorFeeAmountMinor)
  ) {
    throw invalid('minimumCreatorFeeAmountMinor 不能大于 maximumCreatorFeeAmountMinor');
  }
  return {
    query: optionalText(input.query, 'query', 120),
    currency: optionalCurrency(input.currency),
    minimumCreatorFeeAmountMinor,
    maximumCreatorFeeAmountMinor,
    requirementTypes: normalizeRequirementTypes(input.requirementTypes),
    limit: optionalLimit(input.limit),
  };
}

function optionalText(value: string | string[] | undefined, field: string, maximum: number) {
  const text = single(value, field);
  if (text === undefined) return undefined;
  const normalized = text.trim();
  if (!normalized || normalized.length > maximum) throw invalid(`${field} 无效`);
  return normalized;
}

function optionalCurrency(value: string | string[] | undefined) {
  const currency = single(value, 'currency');
  if (currency === undefined) return undefined;
  if (!/^[A-Za-z]{3}$/.test(currency)) throw invalid('currency 必须是三位货币代码');
  return currency.toUpperCase();
}

function optionalAmount(value: string | string[] | undefined) {
  const amount = single(value, '金额');
  if (amount === undefined) return undefined;
  if (!/^\d+$/.test(amount) || BigInt(amount) > bigintMaximum) throw invalid('金额必须是非负 BIGINT');
  return amount;
}

function normalizeRequirementTypes(value: string | string[] | undefined): RequirementTypeFilter[] {
  if (value === undefined) return [];
  const raw = (Array.isArray(value) ? value : [value])
    .flatMap((part) => part.split(','))
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean);
  const unique = [...new Set(raw)];
  if (
    unique.length === 0 ||
    unique.length > requirementTypes.length ||
    unique.some((type) => !requirementTypes.includes(type as RequirementTypeFilter))
  ) {
    throw invalid('requirementTypes 必须是 TEXT、URL、ASSET 或 CHECKLIST');
  }
  return unique as RequirementTypeFilter[];
}

function optionalLimit(value: string | string[] | undefined) {
  const raw = single(value, 'limit');
  if (raw === undefined) return 20;
  if (!/^\d+$/.test(raw)) throw invalid('limit 必须是 1 至 100 的整数');
  const limit = Number(raw);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw invalid('limit 必须是 1 至 100 的整数');
  return limit;
}

function single(value: string | string[] | undefined, field: string) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) throw invalid(`${field} 只能提供一次`);
  return value;
}

function invalid(detail: string): DomainError {
  return new DomainError({ code: 'VALIDATION_ERROR', title: '搜索参数无效', detail, status: 400 });
}
