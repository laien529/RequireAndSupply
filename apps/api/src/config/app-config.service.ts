import { Injectable } from '@nestjs/common';
import { loadRuntimeConfig, type RuntimeConfig } from '@creator-collab/shared';

@Injectable()
export class AppConfigService {
  public readonly value: RuntimeConfig;

  public constructor() {
    this.value = loadRuntimeConfig();
  }
}
