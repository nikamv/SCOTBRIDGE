import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { loadEnv } from '../src/config/env.js';

const base = {
  APP_URL: 'http://localhost:5000',
  SUPER_ADMIN_URL: 'http://localhost:5173',
  ERP_WEB_URL: 'http://localhost:5174',
  DATABASE_HOST: 'localhost',
  DATABASE_PORT: '5432',
  DATABASE_USER: 'u',
  DATABASE_PASSWORD: 'p',
  PLATFORM_DATABASE_URL: 'postgresql://u:p@localhost:5432/x',
  TENANT_DATABASE_HOST: 'localhost',
  TENANT_DATABASE_PORT: '5432',
  TENANT_DATABASE_USER: 'u',
  TENANT_DATABASE_PASSWORD: 'p',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  ENCRYPTION_KEY: 'c'.repeat(32),
};

describe('env validation', () => {
  it('accepts valid config', () => expect(loadEnv(base).APP_PORT).toBe(5000));
  it('rejects missing/short secrets with clear message', () => {
    expect(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
  });
});

describe('http', () => {
  it('health, db health, 404', async () => {
    process.env.LOG_LEVEL = 'silent';
    Object.assign(process.env, base);
    const { createApp } = await import('../src/app.js');
    const app = createApp({
      config: loadEnv(base),
      checkDb: async () => ({ ok: false, error: 'mock' }),
    });
    expect((await request(app).get('/api/v1/health')).body.status).toBe('ok');
    expect((await request(app).get('/api/v1/health/db')).status).toBe(503);
    const nf = await request(app).get('/nope');
    expect(nf.status).toBe(404);
    expect(nf.body.error.code).toBe('NOT_FOUND');
  });
});

