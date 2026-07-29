import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService } from '../database/database.service.js';
import type { OrganizationContext } from '../http/request-actor.js';
import { deriveFundsFinalityGuidance } from './funds-finality.policy.js';

interface CollaborationRow extends QueryResultRow {
  id: string;
  task_id: string;
  status: string;
  owner_organization_id: string;
  creator_organization_id: string;
}
interface EscrowRow extends QueryResultRow {
  funded_amount_minor: string;
  released_amount_minor: string;
  refunded_amount_minor: string;
  currency: string;
}
interface AggregateRow extends QueryResultRow {
  allocated_amount_minor: string;
  recipient_allocated_amount_minor: string;
}
interface LineSummaryRow extends QueryResultRow {
  unfinished_count: string;
  completed_count: string;
  blocked_count: string;
}
interface DisputeRow extends QueryResultRow {
  id: string;
  status: string;
  version: number;
  created_at: Date;
}

@Injectable()
export class FundsFinalityService {
  public constructor(private readonly database: DatabaseService) {}

  public async getCollaborationFundsFinality(input: {
    collaborationId: string;
    context: OrganizationContext;
  }) {
    const collaboration = await this.collaboration(input.collaborationId);
    const scope = await this.visibilityScope(collaboration, input.context);
    const [escrow, allocations, lines, dispute] = await Promise.all([
      this.escrow(collaboration.task_id),
      this.allocations(collaboration.id, input.context.organizationId),
      this.lineSummary(collaboration.id),
      this.openDispute(collaboration.id),
    ]);
    const isFullEscrowViewer = scope === 'PLATFORM' || scope === 'MERCHANT';
    const recipientAllocationAmountMinor = allocations.recipient_allocated_amount_minor;
    const unfinishedSettlementLineCount = Number(lines.unfinished_count);
    return {
      collaborationId: collaboration.id,
      collaborationStatus: collaboration.status,
      visibilityScope: scope,
      currency: escrow?.currency ?? null,
      escrow: isFullEscrowViewer && escrow
        ? {
            fundedAmountMinor: escrow.funded_amount_minor,
            releasedAmountMinor: escrow.released_amount_minor,
            refundedAmountMinor: escrow.refunded_amount_minor,
            uncommittedAmountMinor: (
              BigInt(escrow.funded_amount_minor) -
              BigInt(escrow.released_amount_minor) -
              BigInt(escrow.refunded_amount_minor)
            ).toString(),
          }
        : null,
      allocations: {
        totalAllocatedAmountMinor: isFullEscrowViewer ? allocations.allocated_amount_minor : null,
        recipientAllocatedAmountMinor: recipientAllocationAmountMinor,
      },
      settlement: {
        unfinishedLineCount: unfinishedSettlementLineCount,
        completedLineCount: Number(lines.completed_count),
        blockedLineCount: Number(lines.blocked_count),
      },
      openDispute: dispute
        ? {
            disputeId: dispute.id,
            status: dispute.status,
            version: dispute.version,
            openedAt: dispute.created_at.toISOString(),
          }
        : null,
      guidance: deriveFundsFinalityGuidance({
        collaborationStatus: collaboration.status,
        openDispute: Boolean(dispute),
        unfinishedSettlementLineCount,
      }),
    };
  }

  private async collaboration(collaborationId: string): Promise<CollaborationRow> {
    const result = await this.database.query<CollaborationRow>(
      `SELECT c.id,c.task_id,c.status::text,c.creator_organization_id,campaign.owner_organization_id
       FROM collaborations c JOIN campaigns campaign ON campaign.id=c.campaign_id WHERE c.id=$1`,
      [collaborationId],
    );
    return required(result.rows[0], 'COLLABORATION_NOT_FOUND', 404);
  }

  private async visibilityScope(
    collaboration: CollaborationRow,
    context: OrganizationContext,
  ): Promise<'PLATFORM' | 'MERCHANT' | 'CREATOR' | 'BENEFICIARY'> {
    if (context.organizationType === 'PLATFORM') return 'PLATFORM';
    if (context.organizationId === collaboration.owner_organization_id) return 'MERCHANT';
    if (context.organizationId === collaboration.creator_organization_id) return 'CREATOR';
    const recipient = await this.database.query<QueryResultRow>(
      `SELECT 1 FROM fund_allocations WHERE collaboration_id=$1 AND beneficiary_organization_id=$2 LIMIT 1`,
      [collaboration.id, context.organizationId],
    );
    if (recipient.rows[0]) return 'BENEFICIARY';
    throw new DomainError({
      code: 'FUNDS_FINALITY_ACCESS_DENIED',
      title: '当前组织不是该合作的资金可见参与方',
      status: 403,
    });
  }

  private async escrow(taskId: string): Promise<EscrowRow | undefined> {
    const result = await this.database.query<EscrowRow>(
      `SELECT funded_amount_minor::text,released_amount_minor::text,refunded_amount_minor::text,currency
       FROM escrow_balances WHERE task_id=$1`,
      [taskId],
    );
    return result.rows[0];
  }

  private async allocations(collaborationId: string, organizationId: string): Promise<AggregateRow> {
    const result = await this.database.query<AggregateRow>(
      `SELECT COALESCE(SUM(amount_minor),0)::text allocated_amount_minor,
              COALESCE(SUM(amount_minor) FILTER (WHERE beneficiary_organization_id=$2::uuid),0)::text recipient_allocated_amount_minor
       FROM fund_allocations WHERE collaboration_id=$1`,
      [collaborationId, organizationId],
    );
    return required(result.rows[0], 'FUNDS_FINALITY_ALLOCATION_SUMMARY_FAILED');
  }

  private async lineSummary(collaborationId: string): Promise<LineSummaryRow> {
    const result = await this.database.query<LineSummaryRow>(
      `WITH lines AS (
         SELECT sl.status::text status FROM settlement_lines sl JOIN settlements s ON s.id=sl.settlement_id WHERE s.collaboration_id=$1
         UNION ALL
         SELECT sl.status::text status FROM payment_stage_settlement_lines sl JOIN payment_stage_settlements ss ON ss.id=sl.payment_stage_settlement_id JOIN payment_stages ps ON ps.id=ss.payment_stage_id WHERE ps.collaboration_id=$1
       )
       SELECT COUNT(*) FILTER (WHERE status <> 'COMPLETED')::text unfinished_count,
              COUNT(*) FILTER (WHERE status = 'COMPLETED')::text completed_count,
              COUNT(*) FILTER (WHERE status = 'BLOCKED')::text blocked_count FROM lines`,
      [collaborationId],
    );
    return required(result.rows[0], 'FUNDS_FINALITY_SETTLEMENT_SUMMARY_FAILED');
  }

  private async openDispute(collaborationId: string): Promise<DisputeRow | undefined> {
    const result = await this.database.query<DisputeRow>(
      `SELECT id,status::text,version,created_at FROM disputes WHERE collaboration_id=$1 AND status='OPEN' ORDER BY created_at DESC LIMIT 1`,
      [collaborationId],
    );
    return result.rows[0];
  }
}

function required<T>(value: T | undefined, code: string, status = 500): T {
  if (value) return value;
  throw new DomainError({ code, title: '资金终局性视图读取失败', status });
}
