import { DomainError } from '@creator-collab/shared';

export type ApplicationState = 'APPLIED' | 'WITHDRAWN' | 'SELECTED' | 'REJECTED';
export type InvitationState = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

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
