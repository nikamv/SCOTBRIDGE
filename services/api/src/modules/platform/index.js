import { Router } from 'express';
import { requirePlatformAuth } from '../../middleware/platformAuth.js';
import authRoutes from './auth.routes.js';
import { industries, modules, features } from './catalog.routes.js';
import { staff, roles } from './staff.routes.js';
import tenantsRoutes from './tenants.routes.js';
import { databases, migrations, backups, provisioning } from './databases.routes.js';
import domainsRoutes from './domains.routes.js';
import supportRoutes from './support.routes.js';
import packagesRoutes from './packages.routes.js';
import leadsRoutes from './leads.routes.js';
import websiteRoutes from './website.routes.js';
import { dashboard, reports, auditLogs, settings } from './dashboard.routes.js';

const router = Router();

router.use('/auth', authRoutes);

// All remaining platform routes require authenticated Super Admin staff
router.use(requirePlatformAuth);
router.use('/dashboard', dashboard);
router.use('/tenants', tenantsRoutes);
router.use('/industries', industries);
router.use('/modules', modules);
router.use('/features', features);
router.use('/staff', staff);
router.use('/roles', roles);
router.use('/databases', databases);
router.use('/migrations', migrations);
router.use('/backups', backups);
router.use('/provisioning', provisioning);
router.use('/domains', domainsRoutes);
router.use('/support', supportRoutes);
router.use('/packages', packagesRoutes);
router.use('/leads', leadsRoutes);
router.use('/website', websiteRoutes);
router.use('/reports', reports);
router.use('/audit-logs', auditLogs);
router.use('/settings', settings);

export default router;
