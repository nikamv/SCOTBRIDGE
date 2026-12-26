import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { dropDatabase } from '@scotbridge/database';
import { hashPassword } from '../src/lib/password.js';
import { createTestSuperAdmin } from './helpers.js';

const app = createApp({ config, checkDb: checkPostgres });
let sa;
let adminToken;
let adminRefresh;
let viewerEmail = `viewer_${Date.now()}@scotbridge.local`;
let createdTenantId;
const testSub = `testsa${Date.now().toString().slice(-6)}`;

beforeAll(async () => {
  sa = await createTestSuperAdmin('plat');
  // Ensure Viewer test user exists
  const viewerRole = await platform.saRole.findUnique({ where: { name: 'Viewer' } });
  if (viewerRole) {
    await platform.saUser.create({
      data: {
        email: viewerEmail,
        name: 'Test Viewer',
        passwordHash: await hashPassword('Viewer@12345'),
        roles: { create: { roleId: viewerRole.id } },
      },
    });
  }
});

afterAll(async () => {
  if (createdTenantId) {
    const dbRec = await platform.tenantDatabase.findUnique({ where: { tenantId: createdTenantId } });
    if (dbRec) await dropDatabase(config, dbRec.databaseName).catch(() => {});
    await platform.tenant.delete({ where: { id: createdTenantId } }).catch(() => {});
  }
  await platform.saUser.deleteMany({ where: { email: viewerEmail } }).catch(() => {});
  await sa?.cleanup();
});

describe('platform auth & security', () => {
  it('rejects invalid password', async () => {
    const res = await request(app).post('/api/v1/platform/auth/login').send({
      email: sa.email,
      password: 'WrongPassword1',
    });
    expect(res.status).toBe(401);
  });

  it('logs in, rotates refresh token, detects reuse, and logs out', async () => {
    const login = await request(app).post('/api/v1/platform/auth/login').send({
      email: sa.email,
      password: sa.password,
    });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toBeTruthy();
    adminToken = login.body.accessToken;
    adminRefresh = login.body.refreshToken;

    const me = await request(app).get('/api/v1/platform/auth/me').set('Authorization', `Bearer ${adminToken}`);
    expect(me.status).toBe(200);
    expect(me.body.permissions).toContain('tenants.create');

    // Rotate
    const rot = await request(app).post('/api/v1/platform/auth/refresh').send({ refreshToken: adminRefresh });
    expect(rot.status).toBe(200);
    expect(rot.body.refreshToken).not.toBe(adminRefresh);

    // Reuse old token => 401 and revokes family
    const reuse = await request(app).post('/api/v1/platform/auth/refresh').send({ refreshToken: adminRefresh });
    expect(reuse.status).toBe(401);

    // Re-login for remaining tests
    const again = await request(app).post('/api/v1/platform/auth/login').send({
      email: sa.email,
      password: sa.password,
    });
    adminToken = again.body.accessToken;
  });

  it('enforces RBAC: Viewer cannot create tenants', async () => {
    const login = await request(app).post('/api/v1/platform/auth/login').send({
      email: viewerEmail,
      password: 'Viewer@12345',
    });
    expect(login.status).toBe(200);
    const res = await request(app)
      .post('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({});
    expect(res.status).toBe(403);
  });
});

describe('platform dashboard, catalog & provisioning', () => {
  it('loads dashboard and industries', async () => {
    const dash = await request(app).get('/api/v1/platform/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.byIndustry.length).toBeGreaterThanOrEqual(7);

    const inds = await request(app).get('/api/v1/platform/industries').set('Authorization', `Bearer ${adminToken}`);
    expect(inds.status).toBe(200);
    expect(inds.body.items.length).toBeGreaterThanOrEqual(7);
  });

  it('creates and provisions a new customer tenant database end-to-end', async () => {
    const inds = await request(app).get('/api/v1/platform/industries').set('Authorization', `Bearer ${adminToken}`);
    const medical = inds.body.items.find((i) => i.code === 'MEDICAL');

    const res = await request(app)
      .post('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessName: 'Test Medical Care',
        ownerName: 'Dr Test',
        email: `owner_${testSub}@example.com`,
        mobile: '9876543210',
        industryId: medical.id,
        subdomain: testSub,
        limits: { maxFirms: 3, maxBranches: 5, maxStaff: 20 },
      });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.provisioning.ok, res.body.provisioning.error).toBe(true);
    expect(res.body.tenant.status).toBe('ACTIVE');
    createdTenantId = res.body.tenant.id;

    // Verify firms endpoint queries the new tenant DB
    const firms = await request(app)
      .get(`/api/v1/platform/tenants/${createdTenantId}/firms`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(firms.status).toBe(200);
    expect(firms.body).toHaveLength(1);
    expect(firms.body[0].name).toBe('Test Medical Care');

    // Verify migration status endpoint sees it as UPDATED
    const migs = await request(app).get('/api/v1/platform/migrations').set('Authorization', `Bearer ${adminToken}`);
    expect(migs.status).toBe(200);
    const mine = migs.body.find((m) => m.tenantId === createdTenantId);
    expect(mine.status).toBe('UPDATED');
  }, 180000);
});
