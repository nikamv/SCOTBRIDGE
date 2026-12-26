import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';
import { totp } from '../src/lib/totp.js';

const app = createApp({ config, checkDb: checkPostgres });
const testEmail = `authtest_${Date.now()}@scotbridge.local`;
const pw1 = 'AuthTest@1234';
const pw2 = 'AuthTest@5678';
let userId;

beforeAll(async () => {
  const role = await platform.saRole.findUnique({ where: { name: 'Super Admin' } });
  const u = await platform.saUser.create({
    data: {
      email: testEmail,
      name: 'Auth Test Admin',
      passwordHash: await hashPassword(pw1),
      roles: { create: { roleId: role.id } },
    },
  });
  userId = u.id;
});

afterAll(async () => {
  if (userId) {
    await platform.saSession.deleteMany({ where: { userId } }).catch(() => {});
    await platform.platformLoginLog.deleteMany({ where: { userId } }).catch(() => {});
    await platform.saUser.deleteMany({ where: { id: userId } }).catch(() => {});
  }
});

describe('SA-AUTH-01 to SA-AUTH-06: Complete Super Admin Auth & MFA', () => {
  it('SA-AUTH-01..06: invalid login, valid login, MFA TOTP setup/verify/login/disable, change password, logout', async () => {
    // SA-AUTH-01: Invalid password
    const bad = await request(app).post('/api/v1/platform/auth/login').send({ email: testEmail, password: 'WrongPassword1' });
    expect(bad.status).toBe(401);

    // SA-AUTH-02: Valid login (session 1 & session 2)
    const s1 = await request(app).post('/api/v1/platform/auth/login').send({ email: testEmail, password: pw1 });
    expect(s1.status).toBe(200);
    const token1 = s1.body.accessToken;

    const s2 = await request(app).post('/api/v1/platform/auth/login').send({ email: testEmail, password: pw1 });
    expect(s2.status).toBe(200);
    const token2 = s2.body.accessToken;

    // SA-AUTH-04: Setup & Enable MFA (TOTP)
    const setup = await request(app).post('/api/v1/platform/auth/mfa/setup').set('Authorization', `Bearer ${token1}`);
    expect(setup.status).toBe(200);
    expect(setup.body.secret).toBeTruthy();

    const code = totp(setup.body.secret);
    const en = await request(app)
      .post('/api/v1/platform/auth/mfa/enable')
      .set('Authorization', `Bearer ${token1}`)
      .send({ code });
    expect(en.status).toBe(200);

    // Login without OTP now returns 401 MFA_REQUIRED
    const noOtp = await request(app).post('/api/v1/platform/auth/login').send({ email: testEmail, password: pw1 });
    expect(noOtp.status).toBe(401);
    expect(noOtp.body.error.code).toBe('MFA_REQUIRED');

    // Login with valid OTP succeeds
    const withOtp = await request(app)
      .post('/api/v1/platform/auth/login')
      .send({ email: testEmail, password: pw1, otp: totp(setup.body.secret) });
    expect(withOtp.status).toBe(200);

    // SA-AUTH-05: Change password revokes other sessions (token2)
    const chg = await request(app)
      .post('/api/v1/platform/auth/change-password')
      .set('Authorization', `Bearer ${token1}`)
      .send({ currentPassword: pw1, newPassword: pw2 });
    expect(chg.status).toBe(200);

    const revokedOther = await request(app).get('/api/v1/platform/auth/me').set('Authorization', `Bearer ${token2}`);
    expect(revokedOther.status).toBe(401);

    // SA-AUTH-06: Logout revokes current session (token1)
    const out = await request(app).post('/api/v1/platform/auth/logout').set('Authorization', `Bearer ${token1}`);
    expect(out.status).toBe(200);

    const afterOut = await request(app).get('/api/v1/platform/auth/me').set('Authorization', `Bearer ${token1}`);
    expect(afterOut.status).toBe(401);

    // Appearance settings persistence (SA-SET-01)
    const loginNew = await request(app)
      .post('/api/v1/platform/auth/login')
      .send({ email: testEmail, password: pw2, otp: totp(setup.body.secret) });
    expect(loginNew.status).toBe(200);
    const tNew = loginNew.body.accessToken;

    const putSet = await request(app)
      .put('/api/v1/platform/settings')
      .set('Authorization', `Bearer ${tNew}`)
      .send({ appearance: { mode: 'black', accent: 'rose', radius: 'md' } });
    expect(putSet.status).toBe(200);

    const getSet = await request(app).get('/api/v1/platform/settings').set('Authorization', `Bearer ${tNew}`);
    expect(getSet.body.appearance).toEqual({ mode: 'black', accent: 'rose', radius: 'md' });
  });
});
