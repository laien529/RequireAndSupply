import { describe, expect, it } from 'vitest';

import { HealthController } from './health.controller.js';
import type { HealthService } from './health.service.js';

describe('HealthController', () => {
  it('reports liveness without external dependencies', () => {
    const controller = new HealthController({ isReady: async () => true } as unknown as HealthService);

    expect(controller.live()).toEqual({ status: 'ok' });
  });
});
