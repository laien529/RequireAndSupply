import { Body, Controller, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';
import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, pathUuid, requiredInteger, requiredString } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { CampaignsService, type RequirementInput } from './campaigns.service.js';

@Controller()
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
@RequirePermissions('campaign:participant:manage')
export class CampaignsController {
  public constructor(private readonly campaigns: CampaignsService) {}
  @Post('campaigns/quick') public createQuick(@Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); const requirements = parseRequirements(input.requirements);
    const minor = requiredString(input, 'creatorFeeAmountMinor', 30); if (!/^[1-9][0-9]*$/.test(minor)) throw validation('creatorFeeAmountMinor 必须为正整数分字符串');
    const currency = requiredString(input, 'currency', 3); if (!/^[A-Z]{3}$/.test(currency)) throw validation('currency 无效');
    return this.campaigns.createQuick({ actor: requestActor(req), context: organizationContext(req), traceId: req.traceId ?? 'trace-unavailable', idempotencyKey: idempotencyKey(key), title: requiredString(input, 'title', 120), taskTitle: requiredString(input, 'taskTitle', 120), creatorFeeAmountMinor: minor, currency, capacity: requiredInteger(input, 'capacity', 1, 10000), requirements });
  }
  @Post('tasks/:taskId/open-recruitment') public openRecruitment(@Param('taskId') taskId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input = objectInput(body); return this.campaigns.openRecruitment({ actor: requestActor(req), context: organizationContext(req), traceId: req.traceId ?? 'trace-unavailable', idempotencyKey: idempotencyKey(key), taskId: pathUuid(taskId, 'taskId'), expectedVersion: requiredInteger(input, 'expectedVersion', 1, Number.MAX_SAFE_INTEGER) });
  }
}
function parseRequirements(value: unknown): RequirementInput[] { if (!Array.isArray(value) || value.length === 0 || value.length > 50) throw validation('requirements 必须包含 1 至 50 项'); return value.map((item) => { const input = objectInput(item); const type = requiredString(input, 'type', 20); if (!['TEXT','URL','ASSET','CHECKLIST'].includes(type)) throw validation('requirement.type 无效'); if (typeof input.required !== 'boolean') throw validation('requirement.required 无效'); return { type: type as RequirementInput['type'], title: requiredString(input, 'title', 160), detail: requiredString(input, 'detail', 4000), required: input.required }; }); }
function validation(detail: string): never { throw new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 }); }
