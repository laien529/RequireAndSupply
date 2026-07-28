import { Controller, Get } from '@nestjs/common';

import { DomainError } from '@creator-collab/shared';

import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  public constructor(private readonly healthService: HealthService) {}

  @Get('live')
  public live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  public async ready(): Promise<{ status: 'ok' }> {
    const isReady = await this.healthService.isReady();
    if (!isReady) {
      throw new DomainError({
        code: 'DEPENDENCY_NOT_READY',
        title: '依赖服务尚未就绪',
        status: 503,
      });
    }

    return { status: 'ok' };
  }
}
