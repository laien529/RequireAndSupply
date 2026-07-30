import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService } from '../database/database.service.js';
import type { OrganizationContext } from '../http/request-actor.js';
import { deriveDisputeFinalityGuidance } from './dispute-finality.policy.js';

interface CaseRow extends QueryResultRow {
  dispute_id: string;
  dispute_status: string;
  dispute_version: number;
  collaboration_id: string;
  collaboration_status: string;
  currency: string;
  funded_amount_minor: string;
  released_amount_minor: string;
  refunded_amount_minor: string;
}
interface MoneyRow extends QueryResultRow {
  frozen_allocation_amount_minor: string;
  merchant_refund_adjustment_amount_minor: string;
}
interface LineRow extends QueryResultRow {
  blocked_line_count: string;
  completed_line_count: string;
  unfinished_line_count: string;
}

@Injectable()
export class DisputeFinalityService {
  public constructor(private readonly database: DatabaseService) {}

  public async getFinality(input: { disputeId: string; context: OrganizationContext }) {
    requirePlatform(input.context);
    const dispute = await this.case(input.disputeId);
    const [money, lines] = await Promise.all([
      this.money(dispute.dispute_id, dispute.collaboration_id),
      this.lines(dispute.collaboration_id),
    ]);
    const escrowAvailableAmountMinor =
      BigInt(dispute.funded_amount_minor) -
      BigInt(dispute.released_amount_minor) -
      BigInt(dispute.refunded_amount_minor);
    if (escrowAvailableAmountMinor < 0n)
      throw new DomainError({ code: 'ESCROW_BALANCE_INVALID', title: '托管余额不一致', status: 409 });
    const blockedLineCount = Number(lines.blocked_line_count);
    return {
      disputeId: dispute.dispute_id,
      disputeStatus: dispute.dispute_status,
      disputeVersion: dispute.dispute_version,
      collaborationId: dispute.collaboration_id,
      collaborationStatus: dispute.collaboration_status,
      currency: dispute.currency,
      funds: {
        fundedAmountMinor: dispute.funded_amount_minor,
        releasedAmountMinor: dispute.released_amount_minor,
        refundedAmountMinor: dispute.refunded_amount_minor,
        escrowAvailableAmountMinor: escrowAvailableAmountMinor.toString(),
        frozenAllocationAmountMinor: money.frozen_allocation_amount_minor,
        merchantRefundAdjustmentAmountMinor: money.merchant_refund_adjustment_amount_minor,
      },
      settlement: {
        blockedLineCount,
        completedLineCount: Number(lines.completed_line_count),
        unfinishedLineCount: Number(lines.unfinished_line_count),
      },
      guidance: deriveDisputeFinalityGuidance({
        disputeStatus: dispute.dispute_status,
        blockedLineCount,
        escrowAvailableAmountMinor,
      }),
    };
  }

  private async case(disputeId: string): Promise<CaseRow> {
    const result = await this.database.query<CaseRow>(
      `SELECT d.id dispute_id,d.status::text dispute_status,d.version dispute_version,
              c.id collaboration_id,c.status::text collaboration_status,e.currency,
              e.funded_amount_minor::text,e.released_amount_minor::text,e.refunded_amount_minor::text
       FROM disputes d JOIN collaborations c ON c.id=d.collaboration_id
       JOIN escrow_balances e ON e.task_id=c.task_id WHERE d.id=$1`,
      [disputeId],
    );
    return required(result.rows[0], 'DISPUTE_NOT_FOUND', 404);
  }

  private async money(disputeId: string, collaborationId: string): Promise<MoneyRow> {
    const result = await this.database.query<MoneyRow>(
      `SELECT COALESCE((SELECT SUM(amount_minor) FROM fund_allocations WHERE collaboration_id=$2),0)::text frozen_allocation_amount_minor,
              COALESCE((SELECT SUM(amount_minor) FROM financial_adjustments WHERE dispute_id=$1),0)::text merchant_refund_adjustment_amount_minor`,
      [disputeId, collaborationId],
    );
    return required(result.rows[0], 'DISPUTE_FINALITY_MONEY_SUMMARY_FAILED');
  }

  private async lines(collaborationId: string): Promise<LineRow> {
    const result = await this.database.query<LineRow>(
      `WITH lines AS (
         SELECT sl.status::text status FROM settlement_lines sl JOIN settlements s ON s.id=sl.settlement_id WHERE s.collaboration_id=$1
         UNION ALL
         SELECT sl.status::text status FROM payment_stage_settlement_lines sl JOIN payment_stage_settlements ss ON ss.id=sl.payment_stage_settlement_id JOIN payment_stages ps ON ps.id=ss.payment_stage_id WHERE ps.collaboration_id=$1
       ) SELECT COUNT(*) FILTER (WHERE status='BLOCKED')::text blocked_line_count,
                COUNT(*) FILTER (WHERE status='COMPLETED')::text completed_line_count,
                COUNT(*) FILTER (WHERE status <> 'COMPLETED')::text unfinished_line_count FROM lines`,
      [collaborationId],
    );
    return required(result.rows[0], 'DISPUTE_FINALITY_SETTLEMENT_SUMMARY_FAILED');
  }
}

function requirePlatform(context: OrganizationContext): void {
  if (context.organizationType !== 'PLATFORM')
    throw new DomainError({ code: 'PLATFORM_ARBITRATION_REQUIRED', title: '仅平台仲裁角色可读取终局资金摘要', status: 403 });
}

function required<T>(value: T | undefined, code: string, status = 500): T {
  if (value) return value;
  throw new DomainError({ code, title: '争议终局视图读取失败', status });
}
