import { Injectable } from '@nestjs/common';
import IORedis from 'ioredis';
import { Pool } from 'pg';

import { AppConfigService } from '../config/app-config.service.js';

@Injectable()
export class HealthService {
  public constructor(private readonly config: AppConfigService) {}

  public async isReady(): Promise<boolean> {
    const [databaseReady, redisReady] = await Promise.all([
      this.isDatabaseReady(),
      this.isRedisReady(),
    ]);

    return databaseReady && redisReady;
  }

  private async isDatabaseReady(): Promise<boolean> {
    const pool = new Pool({ connectionString: this.config.value.DATABASE_URL, connectionTimeoutMillis: 1000 });
    try {
      await pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    } finally {
      await pool.end();
    }
  }

  private async isRedisReady(): Promise<boolean> {
    const client = new IORedis(this.config.value.REDIS_URL, {
      connectTimeout: 1000,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      retryStrategy: () => null,
    });
    // Connection failures are an expected readiness result, not process-level errors.
    client.on('error', () => undefined);

    try {
      await client.connect();
      await client.ping();
      return true;
    } catch {
      return false;
    } finally {
      client.disconnect();
    }
  }
}
