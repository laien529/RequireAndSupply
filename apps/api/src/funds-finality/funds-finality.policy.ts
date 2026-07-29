export type FundsFinalityGuidance = {
  code: string;
  title: string;
  detail: string;
};

const disputableStatuses = new Set([
  'IN_PROGRESS',
  'CONTENT_SUBMITTED',
  'REVISION_REQUIRED',
  'APPROVED_TO_PUBLISH',
  'PUBLISHED',
  'VERIFYING',
  'AWAITING_ACCEPTANCE',
  'SETTLING',
  'PARTIALLY_SETTLED',
]);

export function deriveFundsFinalityGuidance(input: {
  collaborationStatus: string;
  openDispute: boolean;
  unfinishedSettlementLineCount: number;
}): FundsFinalityGuidance[] {
  const guidance: FundsFinalityGuidance[] = [
    {
      code: 'ACCEPTED_COLLABORATION_CANCELLATION_UNAVAILABLE',
      title: '已接受合作不能直接取消',
      detail: '不得以取消、allocation 退款、收款人替换或 clawback 改写冻结的资金事实。',
    },
    {
      code: 'ALLOCATION_REFUND_UNAVAILABLE',
      title: '冻结分配不能退回为未承诺托管',
      detail: 'Task 关闭只处理没有被任何合作承诺的托管余额，不处理已冻结 Fund Allocation。',
    },
    {
      code: 'COMPLETED_PAYOUT_FINAL',
      title: '已完成放款具有终局性',
      detail: '已完成的收款行不得追回、跨受益方抵扣或通过后续款项净额补偿。',
    },
  ];
  if (input.openDispute) {
    guidance.push({
      code: 'OPEN_DISPUTE_BLOCKS_SETTLEMENT',
      title: '开放争议正在阻断未完成结算',
      detail: '仅平台仲裁可按既有 block/release 记录放行，或按来源价格项和可用托管建立退款调整。',
    });
  } else if (disputableStatuses.has(input.collaborationStatus)) {
    guidance.push({
      code: 'DISPUTE_REQUIRED_FOR_PERFORMANCE_EXCEPTION',
      title: '履约例外应通过争议处理',
      detail: '提交不可变证据后，由平台选择放行结算或执行按来源、未释放托管支持的仲裁退款。',
    });
  }
  if (input.unfinishedSettlementLineCount > 0 && !input.openDispute) {
    guidance.push({
      code: 'UNFINISHED_SETTLEMENT_REMAINS_FROZEN',
      title: '未完成结算不能被取消路径绕过',
      detail: '在没有开放争议时，它仍按既有结算流程处理；发生履约例外时必须先开启争议。',
    });
  }
  return guidance;
}
