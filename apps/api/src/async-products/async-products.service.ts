import { Injectable } from '@nestjs/common';
import { DomainError } from '@creator-collab/shared';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { OrganizationContext, RequestActor } from '../http/request-actor.js';
import {
  assertExpectedVersion,
  hashRequest,
  readIdempotency,
  writeEventAuditAndIdempotency,
} from '../organizations/organizations.service.js';
import { canRetryOutboxEvent } from './outbox-retry.policy.js';
import { canEnablePush, isValidPushEndpoint } from './notification-preferences.policy.js';

interface InboxRow extends QueryResultRow {
  id: string;
  version: number;
  read_at: Date | null;
  created_at: Date;
  type: string;
  title: string;
  payload: unknown;
}
@Injectable()
export class AsyncProductsService {
  public constructor(private readonly database: DatabaseService) {}
  public async listInbox(userId: string) {
    const rows = await this.database.query<InboxRow>(
      `SELECT i.id,i.version,i.read_at,i.created_at,n.type,n.title,n.payload FROM user_inbox_entries i JOIN notifications n ON n.id=i.notification_id WHERE i.user_id=$1 ORDER BY i.created_at DESC LIMIT 100`,
      [userId],
    );
    return rows.rows.map((row) => ({
      id: row.id,
      version: row.version,
      readAt: row.read_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
      type: row.type,
      title: row.title,
      payload: row.payload,
    }));
  }
  public async getNotificationPreferences(userId: string) {
    const preference = await this.database.query<QueryResultRow>(
      `SELECT email_enabled,push_enabled,push_endpoint,version,updated_at FROM notification_preferences WHERE user_id=$1`,
      [userId],
    );
    const current = preference.rows[0];
    const deliveries = await this.database.query<QueryResultRow>(
      `SELECT j.id,j.channel,j.destination,j.status,j.attempts,j.available_at,j.delivered_at,j.version,n.type,n.title,(SELECT a.failure_code FROM notification_delivery_attempts a WHERE a.delivery_job_id=j.id AND a.status='FAILED' ORDER BY a.attempted_at DESC LIMIT 1) last_failure_code FROM notification_delivery_jobs j JOIN notifications n ON n.id=j.notification_id WHERE n.user_id=$1 ORDER BY j.created_at DESC LIMIT 20`,
      [userId],
    );
    return {
      emailEnabled: current?.email_enabled ?? true,
      pushEnabled: current?.push_enabled ?? false,
      pushEndpoint: current?.push_endpoint ?? null,
      version: current?.version ?? 1,
      updatedAt: current?.updated_at?.toISOString() ?? null,
      recentDeliveries: deliveries.rows.map((row) => ({
        id: row.id,
        channel: row.channel,
        destination: row.destination,
        status: row.status,
        attempts: row.attempts,
        availableAt: row.available_at.toISOString(),
        deliveredAt: row.delivered_at?.toISOString() ?? null,
        version: row.version,
        type: row.type,
        title: row.title,
        lastFailureCode: row.last_failure_code ?? null,
      })),
    };
  }
  public async updateNotificationPreferences(input: {
    actor: RequestActor;
    context: OrganizationContext;
    emailEnabled: boolean;
    pushEnabled: boolean;
    pushEndpoint: string | null;
    expectedVersion: number;
    idempotencyKey: string;
    traceId: string;
  }) {
    if (input.pushEnabled && !canEnablePush(input.pushEndpoint))
      throw new DomainError({
        code: 'PUSH_ENDPOINT_REQUIRED',
        title: '启用推送通知需要有效的推送地址',
        status: 400,
      });
    if (input.pushEndpoint !== null && !isValidPushEndpoint(input.pushEndpoint))
      throw new DomainError({
        code: 'INVALID_PUSH_ENDPOINT',
        title: '推送地址必须是 HTTPS URL',
        status: 400,
      });
    const scope = `notification-preferences.update:${input.actor.userId}`;
    const requestHash = hashRequest({
      emailEnabled: input.emailEnabled,
      pushEnabled: input.pushEnabled,
      pushEndpoint: input.pushEndpoint,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      // Lock the owning user before the idempotency lookup and preference row. A first-time
      // preference write has no row to lock yet; the user row serializes that creation too.
      await tx.query(`SELECT id FROM users WHERE id=$1 FOR UPDATE`, [input.actor.userId]);
      const replay = await readIdempotency<{
        emailEnabled: boolean;
        pushEnabled: boolean;
        pushEndpoint: string | null;
        version: number;
      }>(tx, scope, input.idempotencyKey, requestHash);
      if (replay) return replay;
      const found = await tx.query<QueryResultRow>(
        `SELECT email_enabled,push_enabled,push_endpoint,version FROM notification_preferences WHERE user_id=$1 FOR UPDATE`,
        [input.actor.userId],
      );
      const current = found.rows[0];
      const version = current?.version ?? 1;
      assertExpectedVersion(version, input.expectedVersion);
      let response: {
        emailEnabled: boolean;
        pushEnabled: boolean;
        pushEndpoint: string | null;
        version: number;
      };
      if (current) {
        const updated = await tx.query<QueryResultRow>(
          `UPDATE notification_preferences SET email_enabled=$2,push_enabled=$3,push_endpoint=$4,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE user_id=$1 RETURNING email_enabled,push_enabled,push_endpoint,version`,
          [input.actor.userId, input.emailEnabled, input.pushEnabled, input.pushEndpoint],
        );
        const row = updated.rows[0]!;
        response = {
          emailEnabled: row.email_enabled,
          pushEnabled: row.push_enabled,
          pushEndpoint: row.push_endpoint,
          version: row.version,
        };
      } else {
        const inserted = await tx.query<QueryResultRow>(
          `INSERT INTO notification_preferences(user_id,email_enabled,push_enabled,push_endpoint,version) VALUES($1,$2,$3,$4,2) RETURNING email_enabled,push_enabled,push_endpoint,version`,
          [input.actor.userId, input.emailEnabled, input.pushEnabled, input.pushEndpoint],
        );
        const row = inserted.rows[0]!;
        response = {
          emailEnabled: row.email_enabled,
          pushEnabled: row.push_enabled,
          pushEndpoint: row.push_endpoint,
          version: row.version,
        };
      }
      await writeEventAuditAndIdempotency(tx, {
        eventType: 'notification.preferences-updated',
        aggregateType: 'NotificationPreference',
        aggregateId: input.actor.userId,
        aggregateVersion: response.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'notification.preferences.update',
        metadata: {
          emailEnabled: response.emailEnabled,
          pushEnabled: response.pushEnabled,
          pushEndpointConfigured: response.pushEndpoint !== null,
        },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }
  public async markRead(input: {
    actor: RequestActor;
    context: OrganizationContext;
    entryId: string;
    expectedVersion: number;
    idempotencyKey: string;
    traceId: string;
  }) {
    const scope = `inbox.read:${input.entryId}`;
    const requestHash = hashRequest({
      entryId: input.entryId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<{ id: string; version: number; readAt: string }>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const found = await tx.query<InboxRow>(
        'SELECT i.id,i.version,i.read_at,i.created_at,n.type,n.title,n.payload FROM user_inbox_entries i JOIN notifications n ON n.id=i.notification_id WHERE i.id=$1 AND i.user_id=$2 FOR UPDATE',
        [input.entryId, input.actor.userId],
      );
      const row = found.rows[0];
      if (!row)
        throw new DomainError({
          code: 'INBOX_ENTRY_NOT_FOUND',
          title: '收件箱消息不存在',
          status: 404,
        });
      assertExpectedVersion(row.version, input.expectedVersion);
      if (row.read_at) {
        const response = { id: row.id, version: row.version, readAt: row.read_at.toISOString() };
        await writeEventAuditAndIdempotency(tx, {
          eventType: 'inbox.entry-read',
          aggregateType: 'InboxEntry',
          aggregateId: row.id,
          aggregateVersion: row.version,
          actorUserId: input.actor.userId,
          organizationId: input.context.organizationId,
          traceId: input.traceId,
          action: 'inbox.entry.read',
          metadata: {},
          scope,
          idempotencyKey: input.idempotencyKey,
          requestHash,
          response,
        });
        return response;
      }
      const updated = await tx.query<{ id: string; version: number; read_at: Date }>(
        `UPDATE user_inbox_entries SET read_at=CURRENT_TIMESTAMP,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id,version,read_at`,
        [row.id],
      );
      const result = updated.rows[0]!;
      const response = {
        id: result.id,
        version: result.version,
        readAt: result.read_at.toISOString(),
      };
      await writeEventAuditAndIdempotency(tx, {
        eventType: 'inbox.entry-read',
        aggregateType: 'InboxEntry',
        aggregateId: result.id,
        aggregateVersion: result.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'inbox.entry.read',
        metadata: {},
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }
  public async getCampaignProgress(campaignId: string, context: OrganizationContext) {
    const allowed = await this.database.query(
      `SELECT 1 FROM campaign_participants WHERE campaign_id=$1 AND organization_id=$2 UNION SELECT 1 FROM campaigns WHERE id=$1 AND owner_organization_id=$2`,
      [campaignId, context.organizationId],
    );
    if (!allowed.rows[0])
      throw new DomainError({
        code: 'CAMPAIGN_ACCESS_DENIED',
        title: '无权查看该推广进度',
        status: 403,
      });
    const row = await this.database.query<QueryResultRow>(
      `SELECT campaign_id,task_count,recruiting_task_count,full_task_count,collaboration_count,active_collaboration_count,settled_collaboration_count,disputed_collaboration_count,last_event_occurred_at,version,updated_at FROM campaign_progress_projections WHERE campaign_id=$1`,
      [campaignId],
    );
    const value = row.rows[0];
    return value
      ? {
          campaignId: value.campaign_id,
          taskCount: value.task_count,
          recruitingTaskCount: value.recruiting_task_count,
          fullTaskCount: value.full_task_count,
          collaborationCount: value.collaboration_count,
          activeCollaborationCount: value.active_collaboration_count,
          settledCollaborationCount: value.settled_collaboration_count,
          disputedCollaborationCount: value.disputed_collaboration_count,
          lastEventOccurredAt: value.last_event_occurred_at,
          version: value.version,
          updatedAt: value.updated_at,
        }
      : { campaignId, projectionPending: true };
  }
  public async getCredit(context: OrganizationContext) {
    const row = await this.database.query<QueryResultRow>(
      `SELECT organization_id,completed_collaboration_count,disputed_collaboration_count,verified_publication_count,score,last_event_occurred_at,version,updated_at FROM organization_credit_metrics WHERE organization_id=$1`,
      [context.organizationId],
    );
    const value = row.rows[0];
    return value
      ? {
          organizationId: value.organization_id,
          completedCollaborationCount: value.completed_collaboration_count,
          disputedCollaborationCount: value.disputed_collaboration_count,
          verifiedPublicationCount: value.verified_publication_count,
          score: value.score,
          lastEventOccurredAt: value.last_event_occurred_at,
          version: value.version,
          updatedAt: value.updated_at,
        }
      : { organizationId: context.organizationId, projectionPending: true };
  }
  public async getOutboxHealth(context: OrganizationContext) {
    if (context.organizationType !== 'PLATFORM')
      throw new DomainError({
        code: 'PLATFORM_ACCESS_REQUIRED',
        title: '仅平台组织可查看异步运营状态',
        status: 403,
      });
    const row = await this.database.query<QueryResultRow>(
      `SELECT count(*) FILTER (WHERE published_at IS NULL)::int AS pending_count,count(*) FILTER (WHERE published_at IS NULL AND attempts >= 5)::int AS retry_attention_count,count(*) FILTER (WHERE locked_at IS NOT NULL)::int AS locked_count,max(last_error_at) AS latest_failure_at FROM outbox_events`,
    );
    const failures = await this.database.query<QueryResultRow>(
      `SELECT id,version,event_type,aggregate_type,aggregate_id,attempts,last_error,last_error_at,available_at FROM outbox_events WHERE published_at IS NULL AND last_error IS NOT NULL ORDER BY last_error_at DESC LIMIT 50`,
    );
    const summary = row.rows[0] ?? {};
    return {
      summary: {
        pendingCount: summary.pending_count,
        retryAttentionCount: summary.retry_attention_count,
        lockedCount: summary.locked_count,
        latestFailureAt: summary.latest_failure_at,
      },
      failures: failures.rows.map((item) => ({
        id: item.id,
        version: item.version,
        eventType: item.event_type,
        aggregateType: item.aggregate_type,
        aggregateId: item.aggregate_id,
        attempts: item.attempts,
        lastError: item.last_error,
        lastErrorAt: item.last_error_at,
        availableAt: item.available_at,
      })),
    };
  }
  public async retryOutboxEvent(input: {
    actor: RequestActor;
    context: OrganizationContext;
    eventId: string;
    expectedVersion: number;
    idempotencyKey: string;
    traceId: string;
  }) {
    if (input.context.organizationType !== 'PLATFORM')
      throw new DomainError({
        code: 'PLATFORM_ACCESS_REQUIRED',
        title: '仅平台组织可重新调度异步投递',
        status: 403,
      });
    const scope = `outbox.retry:${input.eventId}`;
    const requestHash = hashRequest({
      eventId: input.eventId,
      expectedVersion: input.expectedVersion,
    });
    return this.database.transaction(async (tx) => {
      const replay = await readIdempotency<{ id: string; version: number; availableAt: string }>(
        tx,
        scope,
        input.idempotencyKey,
        requestHash,
      );
      if (replay) return replay;
      const result = await tx.query<{
        id: string;
        version: number;
        published_at: Date | null;
        last_error: string | null;
        locked_at: Date | null;
      }>(
        `SELECT id,version,published_at,last_error,locked_at FROM outbox_events WHERE id=$1 FOR UPDATE`,
        [input.eventId],
      );
      const current = result.rows[0];
      if (!current)
        throw new DomainError({
          code: 'OUTBOX_EVENT_NOT_FOUND',
          title: '异步事件不存在',
          status: 404,
        });
      assertExpectedVersion(current.version, input.expectedVersion);
      if (
        !canRetryOutboxEvent(
          {
            publishedAt: current.published_at,
            lastError: current.last_error,
            lockedAt: current.locked_at,
          },
          new Date(),
        )
      )
        throw new DomainError({
          code: 'OUTBOX_EVENT_NOT_RETRYABLE',
          title: '事件尚未失败、租约未过期或已发布',
          status: 409,
        });
      const updated = await tx.query<{ id: string; version: number; available_at: Date }>(
        `UPDATE outbox_events SET available_at=CURRENT_TIMESTAMP,locked_at=NULL,locked_by=NULL,last_error=NULL,last_error_at=NULL,version=version+1 WHERE id=$1 RETURNING id,version,available_at`,
        [current.id],
      );
      const row = updated.rows[0]!;
      const response = {
        id: row.id,
        version: row.version,
        availableAt: row.available_at.toISOString(),
      };
      await writeEventAuditAndIdempotency(tx, {
        eventType: 'outbox.retry-requested',
        aggregateType: 'OutboxEvent',
        aggregateId: row.id,
        aggregateVersion: row.version,
        actorUserId: input.actor.userId,
        organizationId: input.context.organizationId,
        traceId: input.traceId,
        action: 'outbox.retry',
        metadata: { expectedVersion: input.expectedVersion },
        scope,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        response,
      });
      return response;
    });
  }
}
