import { platform } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

export async function createTestSuperAdmin(prefix = 'sa') {
  const email = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@scotbridge.local`;
  const password = 'TestAdmin@1234';
  const role = await platform.saRole.findUnique({ where: { name: 'Super Admin' } });
  const user = await platform.saUser.create({
    data: {
      email,
      name: 'Test Super Admin',
      passwordHash: await hashPassword(password),
      roles: { create: { roleId: role.id } },
    },
  });
  return {
    id: user.id,
    email,
    password,
    cleanup: async () => {
      await platform.saSession.deleteMany({ where: { userId: user.id } }).catch(() => {});
      await platform.platformLoginLog.deleteMany({ where: { userId: user.id } }).catch(() => {});
      await platform.platformAuditLog.deleteMany({ where: { userId: user.id } }).catch(() => {});
      await platform.saUser.deleteMany({ where: { id: user.id } }).catch(() => {});
    },
  };
}
