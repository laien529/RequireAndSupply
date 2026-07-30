import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const runtimeConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  WEB_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  OBJECT_STORAGE_ENDPOINT: z.string().url(),
  OBJECT_STORAGE_BUCKET: z.string().min(1),
  OBJECT_STORAGE_ACCESS_KEY: z.string().min(1),
  OBJECT_STORAGE_SECRET_KEY: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  SIMULATED_PAYMENT_WEBHOOK_SECRET: z.string().min(1).default('local-simulated-payment-secret'),
  NOTIFICATION_EMAIL_PROVIDER_URL: z.string().url().optional(),
  NOTIFICATION_PUSH_PROVIDER_URL: z.string().url().optional(),
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

export function loadRuntimeConfig(environment: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const candidateRoots = [
    environment.INIT_CWD,
    process.cwd(),
    resolve(__dirname, '../../..'),
  ].filter((root): root is string => Boolean(root));
  const envPath = candidateRoots.map((root) => resolve(root, '.env')).find(existsSync);

  if (envPath) {
    loadDotenv({ path: envPath, override: false });
  }

  return runtimeConfigSchema.parse(environment);
}
