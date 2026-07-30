import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { DomainError } from '@creator-collab/shared';

import { organizationContext } from '../http/request-actor.js';
import { requiredPermissionsKey } from './permissions.decorator.js';

@Injectable()
export class PermissionGuard implements CanActivate {
  public constructor(private readonly reflector: Reflector) {}

  public canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(requiredPermissionsKey, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const current = organizationContext(context.switchToHttp().getRequest());
    const missing = requiredPermissions.filter(
      (permission) => !current.permissions.includes(permission),
    );
    if (missing.length > 0) {
      throw new DomainError({
        code: 'PERMISSION_DENIED',
        title: '当前组织角色没有执行此操作的权限',
        detail: `缺少权限：${missing.join(', ')}`,
        status: 403,
      });
    }
    return true;
  }
}
