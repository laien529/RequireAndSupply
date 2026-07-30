import type { Request } from 'express';

import { DomainError } from '@creator-collab/shared';

export interface OrganizationContext {
  membershipId: string;
  membershipVersion: number;
  organizationId: string;
  organizationType: string;
  permissions: string[];
}

export interface RequestActor {
  userId: string;
  organizationContext?: OrganizationContext;
}

export function requestActor(request: Request): RequestActor {
  if (!request.actor) {
    throw new DomainError({
      code: 'AUTHENTICATION_REQUIRED',
      title: '需要完成身份验证',
      status: 401,
    });
  }

  return request.actor;
}

export function organizationContext(request: Request): OrganizationContext {
  const actor = requestActor(request);
  if (!actor.organizationContext) {
    throw new DomainError({
      code: 'ORGANIZATION_CONTEXT_REQUIRED',
      title: '需要组织上下文',
      status: 400,
    });
  }

  return actor.organizationContext;
}
