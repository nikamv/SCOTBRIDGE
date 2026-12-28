import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, '../../../..');

// The ONLY active env file: <repo root>/.env
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const opt = z.string().optional().default('');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().default('SCOTBRIDGE'),
  APP_ENV: z.string().default('local'),
  APP_PORT: z.coerce.number().int().default(5000),
  APP_URL: z.string().url(),
  SUPER_ADMIN_URL: z.string().url(),
  ERP_WEB_URL: z.string().url(),
  DATABASE_HOST: z.string().min(1),
  DATABASE_PORT: z.coerce.number().int(),
  DATABASE_USER: z.string().min(1),
  DATABASE_PASSWORD: z.string().min(1),
  DATABASE_SSL: bool.default('false'),
  PLATFORM_DATABASE_URL: z.string().startsWith('postgresql://'),
  TENANT_DATABASE_HOST: z.string().min(1),
  TENANT_DATABASE_PORT: z.coerce.number().int(),
  TENANT_DATABASE_USER: z.string().min(1),
  TENANT_DATABASE_PASSWORD: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  ENCRYPTION_KEY: z.string().min(32, 'must be at least 32 characters'),
  REDIS_URL: opt,
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_COUNTRY: z.string().default('IN'),
  FILE_STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  LOCAL_UPLOAD_PATH: z.string().default('./storage/uploads'),
  S3_BUCKET: opt,
  S3_REGION: z.string().default('ap-south-1'),
  S3_ACCESS_KEY_ID: opt,
  S3_SECRET_ACCESS_KEY: opt,
  S3_PUBLIC_URL: opt,
  SMTP_HOST: opt,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: opt,
  SMTP_PASSWORD: opt,
  SMTP_FROM_EMAIL: opt,
  SMTP_FROM_NAME: opt,
  SMS_PROVIDER: opt,
  SMS_API_KEY: opt,
  SMS_API_SECRET: opt,
  WHATSAPP_PROVIDER: opt,
  WHATSAPP_ACCESS_TOKEN: opt,
  WHATSAPP_PHONE_NUMBER_ID: opt,
  WHATSAPP_BUSINESS_ACCOUNT_ID: opt,
  LOG_LEVEL: z.enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(
      `Invalid or missing configuration in ${path.join(ROOT_DIR, '.env')}:\n${lines.join('\n')}\n` +
        'Copy .env.example to .env and fill in the values.',
    );
  }
  return Object.freeze(result.data);
}

