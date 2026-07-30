import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { QueryResultRow } from 'pg';

import { DomainError } from '@creator-collab/shared';

import { DatabaseService } from '../database/database.service.js';
import { requestActor } from '../http/request-actor.js';

interface ContextRow extends QueryResultRow {
  membership_id: string;
  membership_version: number;
  organization_id: string;
  organization_type: string;
  permissions: string[];
}

@Injectable()
export class OrganizationContextGuard implements CanActivate {
  public constructor(private readonly database: DatabaseService) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const actor = requestActor(request);
    const organizationId = request.header('x-organization-id');
    if (!organizationId || !isUuid(organizationId)) {
      throw new DomainError({
        code: 'ORGANIZATION_CONTEXT_REQUIRED',
        title: '需要有效的 X-Organization-Id',
        status: 400,
      });
    }

    const result = await this.database.query<ContextRow>(
      `SELECT
         m.id AS membership_id,
         m.version AS membership_version,
         o.id AS organization_id,
         o.type::text AS organization_type,
         COALESCE(array_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
       FROM memberships m
       JOIN organizations o ON o.id = m.organization_id
       LEFT JOIN membership_roles mr ON mr.membership_id = m.id
       LEFT JOIN role_permissions rp ON rp.role_id = mr.role_id
       LEFT JOIN permissions p ON p.id = rp.permission_id
       WHERE m.user_id = $1 AND m.organization_id = $2
         AND m.status = 'ACTIVE' AND o.status = 'ACTIVE'
       GROUP BY m.id, m.version, o.id, o.type`,
      [actor.userId, organizationId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new DomainError({
        code: 'ORGANIZATION_ACCESS_DENIED',
        title: '无权使用该组织上下文',
        status: 403,
      });
    }

    actor.organizationContext = {
      membershipId: row.membership_id,
      membershipVersion: row.membership_version,
      organizationId: row.organization_id,
      organizationType: row.organization_type,
      permissions: row.permissions,
    };
    return true;
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
