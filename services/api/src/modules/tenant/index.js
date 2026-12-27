import { Router } from 'express';
import { requireTenantAuth } from '../../middleware/tenantAuth.js';
import authRoutes from './auth.routes.js';
import { dashboard, firms, branches, warehouses, users, roles, activityLogs } from './org.routes.js';
import { categories, brands, units, products, customers, suppliers } from './catalog.routes.js';
import { inventory, stockTransfers, stockTally } from './inventory.routes.js';
import { sales, invoiceTemplates } from './sales.routes.js';
import { purchases } from './purchases.routes.js';
import { accounts, expenses, erpReports } from './accounting.routes.js';
import communicationRoutes from './communication.routes.js';
import industryRoutes from './industry.routes.js';
import customFieldsRoutes from './customFields.routes.js';
import formsRoutes from './forms.routes.js';

const router = Router();

router.use('/auth', authRoutes);

// All remaining customer ERP routes require valid tenant session & ACTIVE tenant
router.use(requireTenantAuth);
router.use('/dashboard', dashboard);
router.use('/firms', firms);
router.use('/branches', branches);
router.use('/warehouses', warehouses);
router.use('/users', users);
router.use('/roles', roles);
router.use('/activity-logs', activityLogs);
router.use('/categories', categories);
router.use('/brands', brands);
router.use('/units', units);
router.use('/products', products);
router.use('/customers', customers);
router.use('/suppliers', suppliers);
router.use('/inventory', inventory);
router.use('/stock-transfers', stockTransfers);
router.use('/stock-tally', stockTally);
router.use('/sales', sales);
router.use('/invoice-templates', invoiceTemplates);
router.use('/purchases', purchases);
router.use('/accounts', accounts);
router.use('/expenses', expenses);
router.use('/reports', erpReports);
router.use('/communication', communicationRoutes);
router.use('/industry', industryRoutes);
router.use('/custom-fields', customFieldsRoutes);
router.use('/forms', formsRoutes);

export default router;
