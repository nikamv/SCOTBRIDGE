import crypto from 'node:crypto';
import {
  TENANT_MODULES,
  TENANT_ROLE_PRESETS,
  PERMISSION_ACTIONS,
  getIndustryFormTemplates,
} from '@scotbridge/shared';
import {
  createDatabase,
  databaseSize,
  encryptSecret,
  getMigrationStatus,
  migrateTenant,
  tenantUrl,
  TenantClient,
} from '@scotbridge/database';
import { config } from '../config/index.js';
import { getMainDomain } from '../lib/domain.js';
import { platform } from '../lib/db.js';
import { hashPassword, generatePassword } from '../lib/password.js';
import { logger } from '../logger.js';

function sanitizeSubdomain(s) {
  return s.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

const STALE_JOB_MS = 10 * 60 * 1000;

/** Recover the subdomain requested at creation time from earlier job logs. */
function rememberedSubdomain(jobs) {
  for (const j of jobs) {
    for (const entry of Array.isArray(j.log) ? j.log : []) {
      if (entry?.step === 'init' && entry.detail?.subdomain) return entry.detail.subdomain;
      if (entry?.step === 'create-database' && typeof entry.detail === 'string' && entry.detail.startsWith('scotbridge_tenant_')) {
        return entry.detail.slice('scotbridge_tenant_'.length).replace(/_/g, '-');
      }
    }
  }
  return null;
}

/**
 * Called at API startup: any job still RUNNING was interrupted by a restart/crash.
 * Mark it FAILED and make sure the tenant is not left ACTIVE without a healthy database.
 */
export async function recoverInterruptedProvisioning() {
  const stuck = await platform.provisioningJob.findMany({ where: { status: 'RUNNING' } });
  for (const j of stuck) {
    await platform.provisioningJob.update({
      where: { id: j.id },
      data: { status: 'FAILED', error: `Interrupted at step "${j.step}" (API restarted). Use Retry Provisioning.` },
    });
  }
  const broken = await platform.tenant.findMany({
    where: {
      status: { in: ['ACTIVE', 'PROVISIONING', 'INACTIVE', 'SUSPENDED', 'BLOCKED'] },
      database: { is: null }, // never received a database => provisioning never finished
    },
    select: { id: true },
  });
  if (broken.length) {
    await platform.tenant.updateMany({ where: { id: { in: broken.map((b) => b.id) } }, data: { status: 'PROVISIONING_FAILED' } });
  }
  if (stuck.length || broken.length) {
    logger.warn({ interruptedJobs: stuck.length, tenantsMarkedFailed: broken.length }, 'recovered interrupted provisioning');
  }
}

export async function seedTenantDefaults(tenantPrisma, { ownerEmail, ownerName, ownerMobile, ownerPassword, firmName, industryCode }) {
  // Seed permissions
  const permRows = [];
  for (const mod of TENANT_MODULES) {
    for (const act of PERMISSION_ACTIONS) {
      permRows.push({ module: mod, action: act });
    }
  }
  await tenantPrisma.permission.createMany({ data: permRows, skipDuplicates: true });
  const allPerms = await tenantPrisma.permission.findMany();
  const permMap = new Map(allPerms.map((p) => [`${p.module}:${p.action}`, p.id]));

  // Seed default roles
  let ownerRoleId = null;
  for (const [roleName, rule] of Object.entries(TENANT_ROLE_PRESETS)) {
    const role = await tenantPrisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, isSystem: true },
    });
    if (roleName === 'Owner') ownerRoleId = role.id;

    const targetMods = rule.mods ?? TENANT_MODULES;
    const links = [];
    for (const m of targetMods) {
      for (const a of rule.actions) {
        const pid = permMap.get(`${m}:${a}`);
        if (pid) links.push({ roleId: role.id, permissionId: pid });
      }
    }
    if (links.length) {
      await tenantPrisma.rolePermission.createMany({ data: links, skipDuplicates: true });
    }
  }

  // Seed default units
  await tenantPrisma.unit.createMany({
    data: [
      { name: 'Piece', symbol: 'PCS' },
      { name: 'Kilogram', symbol: 'KG' },
      { name: 'Gram', symbol: 'GM' },
      { name: 'Litre', symbol: 'LTR' },
      { name: 'Box', symbol: 'BOX' },
      { name: 'Meter', symbol: 'MTR' },
    ],
    skipDuplicates: true,
  });

  // Seed default account groups
  await tenantPrisma.accountGroup.createMany({
    data: [
      { name: 'Cash-in-Hand', nature: 'ASSET' },
      { name: 'Bank Accounts', nature: 'ASSET' },
      { name: 'Sundry Debtors', nature: 'ASSET' },
      { name: 'Sundry Creditors', nature: 'LIABILITY' },
      { name: 'Sales Accounts', nature: 'INCOME' },
      { name: 'Purchase Accounts', nature: 'EXPENSE' },
      { name: 'Indirect Expenses', nature: 'EXPENSE' },
      { name: 'Duties & Taxes', nature: 'LIABILITY' },
    ],
    skipDuplicates: true,
  });

  // Seed industry-specific master form templates (PRODUCT, PURCHASE, SALE)
  const existingForms = await tenantPrisma.industrySetting.findFirst({ where: { firmId: null, key: 'dynamic_forms_v1' } });
  if (!existingForms) {
    await tenantPrisma.industrySetting.create({
      data: {
        firmId: null,
        key: 'dynamic_forms_v1',
        value: getIndustryFormTemplates(industryCode, () => crypto.randomUUID()),
      },
    });
  }

  // Create owner user
  const pw = ownerPassword || generatePassword();
  const owner = await tenantPrisma.user.upsert({
    where: { email: ownerEmail.toLowerCase() },
    // On a provisioning retry the owner may already exist from a partial run:
    // reset the password so the newly emailed credentials always work.
    update: { passwordHash: await hashPassword(pw), isActive: true },
    create: {
      email: ownerEmail.toLowerCase(),
      name: ownerName,
      mobile: ownerMobile || null,
      passwordHash: await hashPassword(pw),
      isOwner: true,
      isActive: true,
    },
  });

  // Create initial firm, branch, warehouse if firmName provided
  let firm = null;
  const existingFirm = firmName ? await tenantPrisma.firm.findFirst({ where: { name: firmName } }) : null;
  if (existingFirm) firm = existingFirm; // idempotent on retry
  if (firmName && !existingFirm) {
    firm = await tenantPrisma.firm.create({
      data: { name: firmName, email: ownerEmail.toLowerCase(), phone: ownerMobile || null },
    });
    const branch = await tenantPrisma.branch.create({
      data: { firmId: firm.id, name: 'Main Branch', code: 'MAIN', managerId: owner.id },
    });
    await tenantPrisma.warehouse.create({
      data: { firmId: firm.id, branchId: branch.id, name: 'Main Warehouse', managerId: owner.id },
    });
    await tenantPrisma.userFirm.create({ data: { userId: owner.id, firmId: firm.id } });
    await tenantPrisma.userBranch.create({ data: { userId: owner.id, branchId: branch.id } });
  }

  if (ownerRoleId) {
    await tenantPrisma.userRole.upsert({
      where: { userId_roleId: { userId: owner.id, roleId: ownerRoleId } },
      update: {},
      create: { userId: owner.id, roleId: ownerRoleId, firmId: firm?.id ?? null },
    });
  }

  return { owner, generatedPassword: ownerPassword ? undefined : pw, firm };
}

/**
 * Full 11-step provisioning workflow for a customer tenant.
 */
export async function provisionTenant(tenantId, { subdomain, ownerPassword, createInitialFirm = true } = {}) {
  const tenant = await platform.tenant.findUnique({
    where: { id: tenantId },
    include: { domains: true, database: true, industry: true },
  });
  if (!tenant) throw new Error('Tenant not found');

  if (tenant.status === 'ACTIVE' && tenant.database?.status === 'HEALTHY') {
    return { ok: true, alreadyProvisioned: true, dbName: tenant.database.databaseName };
  }

  // Never run two provisioning jobs for the same tenant at once.
  const prevJobs = await platform.provisioningJob.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } });
  const running = prevJobs.find((j) => j.status === 'RUNNING' && Date.now() - new Date(j.updatedAt).getTime() < STALE_JOB_MS);
  if (running) return { ok: false, jobId: running.id, error: 'Provisioning is already running for this customer. Please wait.' };
  for (const j of prevJobs.filter((x) => x.status === 'RUNNING')) {
    await platform.provisioningJob.update({ where: { id: j.id }, data: { status: 'FAILED', error: 'Interrupted (stale job)' } });
  }

  const sub =
    subdomain ||
    tenant.domains.find((d) => d.isPrimary)?.host.split('.')[0] ||
    rememberedSubdomain(prevJobs) ||
    sanitizeSubdomain(tenant.businessName).replace(/_/g, '-');
  const dbName = tenant.database?.databaseName || `scotbridge_tenant_${sanitizeSubdomain(sub)}`.slice(0, 60);

  await platform.tenant.update({ where: { id: tenantId }, data: { status: 'PROVISIONING' } });
  const logs = [{ step: 'init', detail: { subdomain: sub, dbName }, at: new Date().toISOString() }];
  const job = await platform.provisioningJob.create({
    data: { tenantId, status: 'RUNNING', step: 'init', attempts: prevJobs.length + 1, log: logs },
  });

  const logStep = async (step, detail) => {
    logs.push({ step, detail, at: new Date().toISOString() });
    await platform.provisioningJob.update({ where: { id: job.id }, data: { step, log: logs } });
  };

  let tenantPrisma;
  try {
    await logStep('create-database', dbName);
    await createDatabase(config, dbName);

    await logStep('run-migrations', dbName);
    const migRes = await migrateTenant(config, dbName, {
      onStep: (s) => logger.debug({ tenantId, dbName, step: s }, 'provisioning migration step'),
    });
    if (!migRes.ok) throw new Error(migRes.error || 'Migration failed');

    await logStep('verify-migrations', migRes.after.currentVersion);
    const status = await getMigrationStatus(config, dbName);
    if (!status.reachable || status.status !== 'UPDATED') {
      throw new Error(`Migration verification failed: ${status.status}`);
    }

    await logStep('seed-owner-and-firm', tenant.email);
    const creds = { user: config.TENANT_DATABASE_USER, password: config.TENANT_DATABASE_PASSWORD };
    const url = tenantUrl(config, dbName, creds);
    tenantPrisma = new TenantClient({ datasources: { db: { url } } });
    await tenantPrisma.$connect();

    const seeded = await seedTenantDefaults(tenantPrisma, {
      ownerEmail: tenant.email,
      ownerName: tenant.ownerName,
      ownerMobile: tenant.mobile,
      ownerPassword,
      firmName: createInitialFirm ? tenant.businessName : null,
      industryCode: tenant.industry?.code,
    });

    await logStep('store-database-reference', dbName);
    const credentialsEnc = encryptSecret(JSON.stringify(creds), config.ENCRYPTION_KEY);
    const size = await databaseSize(config, dbName);

    await platform.tenantDatabase.upsert({
      where: { tenantId },
      update: {
        databaseName: dbName,
        host: config.TENANT_DATABASE_HOST,
        port: config.TENANT_DATABASE_PORT,
        credentialsEnc,
        status: 'HEALTHY',
        sizeBytes: BigInt(size),
        lastHealthAt: new Date(),
      },
      create: {
        tenantId,
        databaseName: dbName,
        host: config.TENANT_DATABASE_HOST,
        port: config.TENANT_DATABASE_PORT,
        credentialsEnc,
        status: 'HEALTHY',
        sizeBytes: BigInt(size),
        lastHealthAt: new Date(),
      },
    });

    await platform.tenantDatabaseVersion.create({
      data: {
        tenantId,
        version: status.currentVersion,
        lastMigration: status.applied.at(-1) ?? null,
        status: 'UPDATED',
      },
    });

    await platform.tenantMigrationLog.create({
      data: {
        tenantId,
        migration: status.applied.at(-1) ?? 'init',
        status: 'SUCCEEDED',
        finishedAt: new Date(),
      },
    });

    await logStep('domain-mapping', sub);
    const mainDomain = await getMainDomain(platform);
    const host = `${sub}.${mainDomain}`;
    const existingDomain = await platform.tenantDomain.findFirst({ where: { tenantId, isPrimary: true } });
    if (!existingDomain) {
      await platform.tenantDomain.create({
        data: {
          tenantId,
          host,
          isPrimary: true,
          isCustom: false,
          verified: true,
          sslStatus: config.NODE_ENV === 'production' ? 'ACTIVE' : 'LOCAL',
          isActive: true,
        },
      });
    }

    await logStep('health-check-and-activate', 'ACTIVE');
    await tenantPrisma.$queryRaw`SELECT 1`;

    await platform.tenant.update({ where: { id: tenantId }, data: { status: 'ACTIVE' } });
    await platform.provisioningJob.update({
      where: { id: job.id },
      data: { status: 'SUCCEEDED', step: 'completed', log: logs },
    });

    return { ok: true, jobId: job.id, dbName, subdomain: sub, generatedPassword: seeded.generatedPassword };
  } catch (err) {
    logger.error({ err, tenantId, dbName }, 'tenant provisioning failed');
    await platform.tenant.update({ where: { id: tenantId }, data: { status: 'PROVISIONING_FAILED' } }).catch(() => {});
    await platform.provisioningJob
      .update({
        where: { id: job.id },
        data: { status: 'FAILED', error: err.message, log: logs },
      })
      .catch(() => {});
    return { ok: false, jobId: job.id, error: err.message };
  } finally {
    await tenantPrisma?.$disconnect().catch(() => {});
  }
}
