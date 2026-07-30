import { DomainError } from '@creator-collab/shared';

export const relationStatuses = ['DRAFT', 'ACTIVE', 'SUSPENDED', 'TERMINATED'] as const;
export const relationshipTypes = [
  'EXCLUSIVE_SIGNED',
  'NON_EXCLUSIVE',
  'PROJECT_BASED',
  'MANAGED_ACCOUNT',
] as const;
export const defaultFeeModes = ['NONE', 'PERCENTAGE', 'FIXED_PER_COLLABORATION'] as const;

export type RelationStatus = (typeof relationStatuses)[number];
export type RelationshipType = (typeof relationshipTypes)[number];
export type DefaultFeeMode = (typeof defaultFeeModes)[number];

export interface DefaultFeeRule {
  mode: DefaultFeeMode;
  commissionRateBasisPoints?: number;
  fixedFeeAmountMinor?: string;
}

export function validateDefaultFeeRule(rule: DefaultFeeRule): void {
  if (!defaultFeeModes.includes(rule.mode)) {
    throw validationError('defaultFeeMode 无效');
  }
  if (
    rule.mode === 'NONE' &&
    rule.commissionRateBasisPoints === undefined &&
    rule.fixedFeeAmountMinor === undefined
  ) {
    return;
  }
  if (
    rule.mode === 'PERCENTAGE' &&
    Number.isInteger(rule.commissionRateBasisPoints) &&
    rule.commissionRateBasisPoints !== undefined &&
    rule.commissionRateBasisPoints >= 0 &&
    rule.commissionRateBasisPoints <= 10_000 &&
    rule.fixedFeeAmountMinor === undefined
  ) {
    return;
  }
  if (
    rule.mode === 'FIXED_PER_COLLABORATION' &&
    isNonNegativeMinor(rule.fixedFeeAmountMinor) &&
    rule.commissionRateBasisPoints === undefined
  ) {
    return;
  }
  throw validationError('默认收费规则与收费模式不匹配');
}

export function assertRelationTransition(
  current: RelationStatus,
  action: 'activate' | 'suspend' | 'terminate',
): RelationStatus {
  if (action === 'activate' && current === 'DRAFT') {
    return 'ACTIVE';
  }
  if (action === 'suspend' && current === 'ACTIVE') {
    return 'SUSPENDED';
  }
  if (
    action === 'terminate' &&
    (current === 'DRAFT' || current === 'ACTIVE' || current === 'SUSPENDED')
  ) {
    return 'TERMINATED';
  }
  throw new DomainError({
    code: 'MCN_RELATION_STATE_CONFLICT',
    title: '当前 MCN 关系不能执行该动作',
    detail: `状态 ${current} 不允许 ${action}`,
    status: 409,
  });
}

export function assertEffectivePeriod(effectiveFrom: Date, effectiveTo: Date | undefined): void {
  if (effectiveTo && effectiveTo <= effectiveFrom) {
    throw validationError('effectiveTo 必须晚于 effectiveFrom');
  }
}

export function isNonNegativeMinor(value: unknown): value is string {
  return typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value);
}

function validationError(detail: string): DomainError {
  return new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
