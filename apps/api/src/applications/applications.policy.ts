import { DomainError } from '@creator-collab/shared';

export type ApplicationState = 'APPLIED' | 'WITHDRAWN' | 'SELECTED' | 'REJECTED';
export type InvitationState = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
export type McnProjectApplicationState = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
export type McnProjectApplicationRole = 'MCN_OPERATOR' | 'MCN_SUPPLIER';

export function assertTaskRecruiting(status: string): void {
  if (status !== 'RECRUITING') {
    throw conflict('TASK_NOT_RECRUITING', '任务当前未开放招募');
  }
}

export function assertApplicationWithdrawable(status: ApplicationState): void {
  if (status !== 'APPLIED') {
    throw conflict('APPLICATION_STATE_CONFLICT', '当前申请不能撤回');
  }
}

export function assertApplicationSelectable(status: ApplicationState): void {
  if (status !== 'APPLIED') {
    throw conflict('APPLICATION_STATE_CONFLICT', '当前申请不能被选择');
  }
}

export function assertApplicationRejectable(status: ApplicationState): void {
  if (status !== 'APPLIED') {
    throw conflict('APPLICATION_STATE_CONFLICT', '当前申请不能驳回');
  }
}

export function assertApplicationReopenable(status: ApplicationState): void {
  if (status !== 'REJECTED') {
    throw conflict('APPLICATION_STATE_CONFLICT', '当前申请不能重开');
  }
}

export function assertMcnProjectApplicationRole(role: string): asserts role is McnProjectApplicationRole {
  if (role !== 'MCN_OPERATOR' && role !== 'MCN_SUPPLIER') {
    throw new DomainError({
      code: 'MCN_PROJECT_APPLICATION_ROLE_INVALID',
      title: '服务商只能申请项目运营方或达人供应方角色',
      status: 400,
    });
  }
}

export function assertMcnProjectApplicationReviewable(status: McnProjectApplicationState): void {
  if (status !== 'PENDING_REVIEW') {
    throw conflict('MCN_PROJECT_APPLICATION_STATE_CONFLICT', '当前服务商申请不能审核');
  }
}

export function assertMcnProjectApplicationReopenable(status: McnProjectApplicationState): void {
  if (status !== 'REJECTED') {
    throw conflict('MCN_PROJECT_APPLICATION_STATE_CONFLICT', '当前服务商申请不能重开');
  }
}

export function assertCampaignAvailableForMcnAssociation(hasAvailableFundedTask: boolean): void {
  if (!hasAvailableFundedTask) {
    throw conflict('CAMPAIGN_ESCROW_REQUIRED', '项目完成资金托管后才能公开或关联服务商');
  }
}

export function assertInvitationRespondable(
  status: InvitationState,
  expiresAt: Date,
  now: Date,
): void {
  if (status === 'EXPIRED' || expiresAt.valueOf() <= now.valueOf()) {
    throw conflict('INVITATION_EXPIRED', '邀请已过期');
  }
  if (status !== 'PENDING') {
    throw conflict('INVITATION_STATE_CONFLICT', '当前邀请不能响应');
  }
}

export function assertCapacityAvailable(capacity: number, selectedCount: number): void {
  if (selectedCount >= capacity) {
    throw conflict('TASK_CAPACITY_FULL', '任务名额已满');
  }
}

export function assertSelectionExpiry(expiresAt: Date, now: Date): void {
  if (expiresAt.valueOf() <= now.valueOf()) {
    throw new DomainError({
      code: 'SELECTION_EXPIRY_INVALID',
      title: '选择确认期限必须晚于当前时间',
      status: 400,
    });
  }
}

function conflict(code: string, title: string): DomainError {
  return new DomainError({ code, title, status: 409 });
}
