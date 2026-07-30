export type DisputeFinalityGuidance = {
  code: string;
  title: string;
  detail: string;
};

export function deriveDisputeFinalityGuidance(input: {
  disputeStatus: string;
  blockedLineCount: number;
  escrowAvailableAmountMinor: bigint;
}): DisputeFinalityGuidance[] {
  const guidance: DisputeFinalityGuidance[] = [
    {
      code: 'NO_MIXED_ARBITRATION_AUTOMATION',
      title: '混合裁决必须人工处理',
      detail: '系统不会在部分退款后自动放行、重分配或取消其余冻结资金。',
    },
    {
      code: 'NO_ALLOCATION_REFUND_OR_RECIPIENT_REPLACEMENT',
      title: '冻结分配与收款人不可改写',
      detail: 'Fund Allocation 不能退款、替换受益方或转换为另一笔结算。',
    },
    {
      code: 'COMPLETED_PAYOUT_FINAL',
      title: '已完成放款不可追回',
      detail: '不得执行 clawback、跨受益方净额或对已付款收款方追索。',
    },
  ];
  if (input.blockedLineCount > 0) {
    guidance.push({
      code: 'BLOCKED_LINES_REQUIRE_EXPLICIT_EXISTING_DECISION',
      title: '阻断结算行不会自动恢复',
      detail: '仅现有的 release-settlement 仲裁可按记录的原状态放行；商家退款裁决会保留阻断。',
    });
  }
  if (input.disputeStatus === 'RESOLVED_REFUNDED') {
    guidance.push({
      code: 'REFUND_RESIDUAL_REQUIRES_MANUAL_OPERATIONS',
      title: '退款后的剩余资金需要人工运营处理',
      detail: '本视图不推导退款资格，也不生成剩余资金的自动释放、退款或重分配。',
    });
  }
  if (input.escrowAvailableAmountMinor === 0n) {
    guidance.push({
      code: 'NO_ESCROW_AVAILABLE_FOR_ADDITIONAL_REFUND',
      title: '没有可用托管支持额外退款',
      detail: '即使存在未完成结算，也不得通过 allocation 退款或 clawback 补足资金。',
    });
  }
  return guidance;
}
