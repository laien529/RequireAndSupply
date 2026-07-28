import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';
import { DatabaseService } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import { hashRequest, readIdempotency, writeEventAuditAndIdempotency } from '../organizations/organizations.service.js';

export interface RequirementInput { type: 'TEXT' | 'URL' | 'ASSET' | 'CHECKLIST'; title: string; detail: string; required: boolean }
export interface QuickCampaignDto { campaignId: string; campaignVersion: number; taskId: string; taskVersion: number; status: string }
interface Row extends QueryResultRow { id: string; version: number; status?: string; owner_organization_id?: string; currency?: string; creator_fee_amount_minor?: string; funded_amount_minor?: string; campaign_id?: string }

@Injectable()
export class CampaignsService {
  public constructor(private readonly database: DatabaseService) {}

  public async createQuick(input: { actor: RequestActor; context: OrganizationContext; traceId: string; idempotencyKey: string; title: string; taskTitle: string; creatorFeeAmountMinor: string; currency: string; capacity: number; requirements: RequirementInput[] }): Promise<QuickCampaignDto> {
    if (input.context.organizationType !== 'BRAND') throw forbidden('BRAND_ORGANIZATION_REQUIRED', '仅商家组织可以创建推广');
    const requestHash = hashRequest({ title: input.title, taskTitle: input.taskTitle, creatorFeeAmountMinor: input.creatorFeeAmountMinor, currency: input.currency, capacity: input.capacity, requirements: input.requirements });
    const scope = `campaign.quick.create:${input.context.organizationId}`;
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<QuickCampaignDto>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const campaignId = randomUUID(); const taskId = randomUUID();
      const campaign = await tx.query<Row>(`INSERT INTO campaigns (id, owner_organization_id, mode, status, title) VALUES ($1,$2,'QUICK','DRAFT',$3) RETURNING id,version,status::text`, [campaignId, input.context.organizationId, input.title]);
      const campaignRow = row(campaign.rows[0], 'CAMPAIGN_CREATE_FAILED');
      const task = await tx.query<Row>(`INSERT INTO tasks (id,campaign_id,title,creator_fee_amount_minor,currency,capacity,status) VALUES ($1,$2,$3,$4::bigint,$5,$6,'DRAFT') RETURNING id,version,status::text`, [taskId, campaignId, input.taskTitle, input.creatorFeeAmountMinor, input.currency, input.capacity]);
      const taskRow = row(task.rows[0], 'TASK_CREATE_FAILED');
      await tx.query(`INSERT INTO campaign_participants (id,campaign_id,organization_id,role) VALUES ($1,$2,$3,'BRAND_OWNER') ON CONFLICT DO NOTHING`, [randomUUID(), campaignId, input.context.organizationId]);
      for (const [sortOrder, requirement] of input.requirements.entries()) await tx.query(`INSERT INTO task_requirements (id,task_id,type,title,detail,required,sort_order) VALUES ($1,$2,$3::"RequirementType",$4,$5,$6,$7)`, [randomUUID(), taskId, requirement.type, requirement.title, requirement.detail, requirement.required, sortOrder]);
      const response = { campaignId, campaignVersion: campaignRow.version, taskId, taskVersion: taskRow.version, status: taskRow.status ?? 'DRAFT' };
      await writeEventAuditAndIdempotency(tx, { eventType: 'campaign.quick-created', aggregateType: 'Campaign', aggregateId: campaignId, aggregateVersion: campaignRow.version, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action: 'campaign.quick.create', metadata: { taskId, requirementCount: input.requirements.length }, scope, idempotencyKey: input.idempotencyKey, requestHash, response });
      return response;
    });
  }

  public async openRecruitment(input: { actor: RequestActor; context: OrganizationContext; traceId: string; idempotencyKey: string; taskId: string; expectedVersion: number }): Promise<{ taskId: string; version: number; status: string }> {
    const scope = `task.open-recruitment:${input.taskId}`; const requestHash = hashRequest({ taskId: input.taskId, expectedVersion: input.expectedVersion });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<{ taskId: string; version: number; status: string }>(tx, scope, input.idempotencyKey, requestHash); if (replay) return replay;
      const task = await tx.query<Row>(`SELECT t.id,t.version,t.status::text,t.campaign_id,c.owner_organization_id FROM tasks t JOIN campaigns c ON c.id=t.campaign_id WHERE t.id=$1 FOR UPDATE`, [input.taskId]);
      const current = row(task.rows[0], 'TASK_NOT_FOUND', 404); if (current.owner_organization_id !== input.context.organizationId) throw forbidden('TASK_ACCESS_DENIED', '无权开放该任务');
      if (current.version !== input.expectedVersion) throw conflict('VERSION_CONFLICT', '任务已被其他操作更新');
      if (current.status !== 'DRAFT') throw conflict('TASK_STATE_CONFLICT', '仅草稿任务可以开放招募');
      const balance = await tx.query<Row>('SELECT task_id AS id, funded_amount_minor::text FROM escrow_balances WHERE task_id=$1 FOR UPDATE', [input.taskId]);
      if (!balance.rows[0] || BigInt(balance.rows[0].funded_amount_minor ?? '0') <= 0n) throw conflict('ESCROW_FUNDING_REQUIRED', '任务必须先完成资金托管');
      const updated = await tx.query<Row>(`UPDATE tasks SET status='RECRUITING',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id,version,status::text`, [input.taskId]); const result = row(updated.rows[0], 'TASK_OPEN_FAILED');
      await tx.query(`UPDATE campaigns SET status='RECRUITING',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1`, [current.campaign_id]);
      const response = { taskId: result.id, version: result.version, status: result.status ?? 'RECRUITING' };
      await writeEventAuditAndIdempotency(tx, { eventType: 'task.recruitment-opened', aggregateType: 'Task', aggregateId: result.id, aggregateVersion: result.version, actorUserId: input.actor.userId, organizationId: input.context.organizationId, traceId: input.traceId, action: 'task.open-recruitment', metadata: {}, scope, idempotencyKey: input.idempotencyKey, requestHash, response }); return response;
    });
  }
}
function row<T>(value: T | undefined, code: string, status = 409): T { if (!value) throw new DomainError({ code, title: '操作无法完成', status }); return value; }
function forbidden(code: string, title: string): DomainError { return new DomainError({ code, title, status: 403 }); }
function conflict(code: string, title: string): DomainError { return new DomainError({ code, title, status: 409 }); }
