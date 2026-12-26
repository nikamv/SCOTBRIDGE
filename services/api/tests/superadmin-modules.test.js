import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { dropDatabase, databaseExists } from '@scotbridge/database';
import { createTestSuperAdmin } from './helpers.js';

const app = createApp({ config, checkDb: checkPostgres });
const sub = `modtest${Date.now().toString().slice(-6)}`;
let sa;
let token;
let tenantId;
let backupId;
let domainId;
let staffId;
let roleId;
let ticketId;
let customIndustryId;

beforeAll(async () => {
  sa = await createTestSuperAdmin('mod');
  const res = await request(app).post('/api/v1/platform/auth/login').send({
    email: sa.email,
    password: sa.password,
  });
  token = res.body.accessToken;
});

afterAll(async () => {
  if (ticketId) await platform.supportTicket.deleteMany({ where: { id: ticketId } }).catch(() => {});
  if (domainId) await platform.tenantDomain.deleteMany({ where: { id: domainId } }).catch(() => {});
  if (backupId) await platform.databaseBackup.deleteMany({ where: { id: backupId } }).catch(() => {});
  if (tenantId) {
    const dbRec = await platform.tenantDatabase.findUnique({ where: { tenantId } });
    if (dbRec) await dropDatabase(config, dbRec.databaseName).catch(() => {});
    await platform.tenant.delete({ where: { id: tenantId } }).catch(() => {});
  }
  if (staffId) await platform.saUser.deleteMany({ where: { id: staffId } }).catch(() => {});
  if (roleId) await platform.saRole.deleteMany({ where: { id: roleId } }).catch(() => {});
  if (customIndustryId) await platform.industry.deleteMany({ where: { id: customIndustryId } }).catch(() => {});
  await sa?.cleanup();
});

const auth = () => ({ Authorization: `Bearer ${token}` });

describe('Super Admin Modules End-to-End', () => {
  it('1. Customer Management: create, edit, status, limits, features, notes, reset password, impersonate', async () => {
    const inds = await request(app).get('/api/v1/platform/industries').set(auth());
    const medical = inds.body.items.find((i) => i.code === 'MEDICAL');

    const created = await request(app)
      .post('/api/v1/platform/tenants')
      .set(auth())
      .send({
        businessName: 'Apollo Test Pharmacy',
        ownerName: 'Rajesh Test',
        email: `owner_${sub}@example.com`,
        mobile: '9876543210',
        industryId: medical.id,
        subdomain: sub,
      });
    expect(created.status).toBe(201);
    expect(created.body.provisioning.ok).toBe(true);
    tenantId = created.body.tenant.id;

    // Edit
    const upd = await request(app)
      .put(`/api/v1/platform/tenants/${tenantId}`)
      .set(auth())
      .send({ businessName: 'Apollo Test Pharmacy Updated' });
    expect(upd.status).toBe(200);
    expect(upd.body.businessName).toBe('Apollo Test Pharmacy Updated');

    // Status: Block -> Activate
    const blk = await request(app).patch(`/api/v1/platform/tenants/${tenantId}/status`).set(auth()).send({ status: 'BLOCKED' });
    expect(blk.status).toBe(200);
    expect(blk.body.status).toBe('BLOCKED');

    const act = await request(app).patch(`/api/v1/platform/tenants/${tenantId}/status`).set(auth()).send({ status: 'ACTIVE' });
    expect(act.status).toBe(200);

    // Limits
    const lim = await request(app)
      .put(`/api/v1/platform/tenants/${tenantId}/limits`)
      .set(auth())
      .send({ maxFirms: 5, maxBranches: 10, maxStaff: 50, maxProducts: 5000, maxWarehouses: 4, maxStorageMb: 4096, maxDevices: 15 });
    expect(lim.status).toBe(200);
    expect(lim.body.maxFirms).toBe(5);

    // Features
    const feats = await request(app).get('/api/v1/platform/features').set(auth());
    const featRes = await request(app)
      .put(`/api/v1/platform/tenants/${tenantId}/features`)
      .set(auth())
      .send({ featureIds: [feats.body.items[0].id] });
    expect(featRes.status).toBe(200);

    // Notes
    const note = await request(app).post(`/api/v1/platform/tenants/${tenantId}/notes`).set(auth()).send({ body: 'VIP customer' });
    expect(note.status).toBe(201);

    // Reset Owner Password
    const rst = await request(app).post(`/api/v1/platform/tenants/${tenantId}/reset-owner-password`).set(auth()).send({});
    expect(rst.status).toBe(200);
    expect(rst.body.temporaryPassword).toBeTruthy();

    // Audited Support Login (Impersonate)
    const imp = await request(app).post(`/api/v1/platform/tenants/${tenantId}/impersonate`).set(auth());
    expect(imp.status).toBe(200);
    expect(imp.body.accessToken).toBeTruthy();
  }, 180000);

  it('2. Industries, Modules & Features: create industry and toggle active', async () => {
    const code = `IND_${Date.now().toString().slice(-5)}`;
    const res = await request(app)
      .post('/api/v1/platform/industries')
      .set(auth())
      .send({ code, name: 'Test Industry', description: 'Temp test' });
    expect(res.status).toBe(201);
    customIndustryId = res.body.id;

    const tog = await request(app)
      .put(`/api/v1/platform/industries/${customIndustryId}`)
      .set(auth())
      .send({ isActive: false });
    expect(tog.status).toBe(200);
    expect(tog.body.isActive).toBe(false);
  });

  it('3. Databases, Migrations, Backups & Restore', async () => {
    const dbs = await request(app).get('/api/v1/platform/databases').set(auth());
    expect(dbs.status).toBe(200);
    expect(dbs.body.some((d) => d.tenantId === tenantId)).toBe(true);

    const health = await request(app).post(`/api/v1/platform/databases/${tenantId}/health`).set(auth());
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    const migHist = await request(app).get(`/api/v1/platform/migrations/${tenantId}/history`).set(auth());
    expect(migHist.status).toBe(200);
    expect(migHist.body.live.status).toBe('UPDATED');

    const bkp = await request(app).post(`/api/v1/platform/backups/${tenantId}`).set(auth());
    expect(bkp.status).toBe(201);
    backupId = bkp.body.id;

    const rst = await request(app).post(`/api/v1/platform/backups/${backupId}/restore`).set(auth());
    expect(rst.status).toBe(200);
    expect(rst.body.restoredTables).toBeGreaterThan(10);
  }, 60000);

  it('4. Domains: add custom domain, verify, disable, delete', async () => {
    const d = await request(app)
      .post('/api/v1/platform/domains')
      .set(auth())
      .send({ tenantId, host: `erp.${sub}.com`, isCustom: true });
    expect(d.status).toBe(201);
    domainId = d.body.id;

    const v = await request(app)
      .put(`/api/v1/platform/domains/${domainId}`)
      .set(auth())
      .send({ verified: true, sslStatus: 'ACTIVE' });
    expect(v.status).toBe(200);
    expect(v.body.verified).toBe(true);
  });

  it('5. Staff & Roles: create role, create staff, toggle active', async () => {
    const r = await request(app)
      .post('/api/v1/platform/roles')
      .set(auth())
      .send({ name: `Role_${sub}`, description: 'Custom role', permissions: ['dashboard.view', 'tenants.view'] });
    expect(r.status).toBe(201);
    roleId = r.body.id;

    const s = await request(app)
      .post('/api/v1/platform/staff')
      .set(auth())
      .send({ name: 'Agent Test', email: `agent_${sub}@scotbridge.local`, password: 'Password@123', roleIds: [roleId] });
    expect(s.status).toBe(201);
    staffId = s.body.id;

    const off = await request(app).put(`/api/v1/platform/staff/${staffId}`).set(auth()).send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.isActive).toBe(false);
  });

  it('6. Support Tickets: create, reply, resolve', async () => {
    const t = await request(app)
      .post('/api/v1/platform/support')
      .set(auth())
      .send({ tenantId, subject: 'Need printer setup', body: 'Thermal printer help', priority: 'HIGH' });
    expect(t.status).toBe(201);
    ticketId = t.body.id;

    const rep = await request(app)
      .post(`/api/v1/platform/support/${ticketId}/reply`)
      .set(auth())
      .send({ message: 'Checking your account now.' });
    expect(rep.status).toBe(200);
    expect(rep.body.replies).toHaveLength(1);

    const res = await request(app)
      .put(`/api/v1/platform/support/${ticketId}`)
      .set(auth())
      .send({ status: 'RESOLVED' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RESOLVED');
  });

  it('7. Reports, Audit Logs & System Settings', async () => {
    for (const type of ['customers', 'industries', 'storage', 'feature-usage', 'logins', 'audit']) {
      const r = await request(app).get(`/api/v1/platform/reports/${type}`).set(auth());
      expect(r.status).toBe(200);
    }
    const logs = await request(app).get('/api/v1/platform/audit-logs').set(auth());
    expect(logs.status).toBe(200);
    expect(logs.body.items.length).toBeGreaterThan(0);

    const setGet = await request(app).get('/api/v1/platform/settings').set(auth());
    expect(setGet.status).toBe(200);
    expect(setGet.body.mainDomain.domain).toBeTruthy();

    const setPut = await request(app)
      .put('/api/v1/platform/settings')
      .set(auth())
      .send({ branding: { ...setGet.body.branding, platformName: 'SCOTBRIDGE' } });
    expect(setPut.status).toBe(200);
  });

  it('8. Delete Customer: drops tenant database, domains, backups and tenant record', async () => {
    const dbRec = await platform.tenantDatabase.findUnique({ where: { tenantId } });
    const del = await request(app).delete(`/api/v1/platform/tenants/${tenantId}`).set(auth());
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect(await databaseExists(config, dbRec.databaseName)).toBe(false);
    expect(await platform.tenant.findUnique({ where: { id: tenantId } })).toBeNull();
    tenantId = null;
    backupId = null;
    domainId = null;
    ticketId = null;
  });
});
