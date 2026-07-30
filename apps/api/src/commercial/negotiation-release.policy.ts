import { DomainError } from '@creator-collab/shared';

export function assertNegotiationReleasable(input: {
  collaborationStatus: string;
  applicationStatus: string;
  hasFinancialFacts: boolean;
}): void {
  if (input.collaborationStatus !== 'SELECTED')
    conflict('NEGOTIATION_NOT_CLOSABLE', '只有未接受的选择可以关闭');
  if (input.applicationStatus !== 'SELECTED')
    conflict('NEGOTIATION_RELEASE_APPLICATION_STATE_INVALID', '选择对应的申请不是已选择状态');
  if (input.hasFinancialFacts)
    conflict('NEGOTIATION_RELEASE_HAS_FINANCIAL_FACTS', '有资金事实的合作不能按未接受选择关闭');
}

function conflict(code: string, title: string): never {
  throw new DomainError({ code, title, status: 409 });
}
