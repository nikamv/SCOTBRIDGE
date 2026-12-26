export const INDUSTRIES = [
  'MEDICAL',
  'KIRANA',
  'JEWELLERY',
  'MENS_WEAR',
  'FOOTWEAR',
  'HARDWARE',
  'ELECTRONICS',
];

export const TENANT_STATUS = [
  'PROVISIONING',
  'ACTIVE',
  'INACTIVE',
  'BLOCKED',
  'SUSPENDED',
  'PROVISIONING_FAILED',
];

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'cancel',
  'print',
  'export',
];

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const ERROR_CODES = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL: 'INTERNAL_ERROR',
};

/** Platform (Super Admin) permission catalogue: code -> label. */
export const PLATFORM_PERMISSIONS = {
  'dashboard.view': 'View dashboard',
  'tenants.view': 'View customers',
  'tenants.create': 'Create customers',
  'tenants.edit': 'Edit customers',
  'tenants.status': 'Change customer status',
  'tenants.impersonate': 'Support login as customer',
  'industries.view': 'View industries',
  'industries.manage': 'Manage industries, modules and features',
  'features.manage': 'Manage customer features and limits',
  'databases.view': 'View databases',
  'databases.manage': 'Run migrations, backups and restores',
  'domains.view': 'View domains',
  'domains.manage': 'Manage domains',
  'staff.view': 'View platform staff',
  'staff.manage': 'Manage platform staff, roles and permissions',
  'support.view': 'View support tickets',
  'support.manage': 'Manage support tickets',
  'reports.view': 'View reports',
  'audit.view': 'View audit logs',
  'settings.view': 'View system settings',
  'settings.manage': 'Manage system settings',
};

export const PLATFORM_ROLE_PRESETS = {
  'Super Admin': Object.keys(PLATFORM_PERMISSIONS),
  Support: [
    'dashboard.view',
    'tenants.view',
    'tenants.impersonate',
    'support.view',
    'support.manage',
    'reports.view',
    'industries.view',
    'domains.view',
  ],
  Viewer: [
    'dashboard.view',
    'tenants.view',
    'industries.view',
    'databases.view',
    'domains.view',
    'reports.view',
  ],
};

export const SUBDOMAIN_RE = /^[a-z0-9]([a-z0-9-]{1,40}[a-z0-9])$/;

/** Tenant (customer ERP) permission modules; actions are PERMISSION_ACTIONS. */
export const TENANT_MODULES = [
  'firms', 'branches', 'warehouses', 'users', 'roles', 'products', 'categories', 'brands',
  'inventory', 'stock_tally', 'stock_transfers', 'sales', 'pos', 'purchases', 'customers',
  'suppliers', 'accounts', 'expenses', 'reports', 'invoices', 'invoice_templates',
  'communication', 'settings', 'hr', 'gst', 'crm', 'ecommerce',
];

const ALL = null;
const only = (mods, actions = PERMISSION_ACTIONS) => ({ mods, actions });
/** role -> permission rules ( null mods = everything ) */
export const TENANT_ROLE_PRESETS = {
  Owner: only(ALL),
  Admin: only(TENANT_MODULES.filter((m) => m !== 'settings')),
  Manager: only(['branches', 'warehouses', 'products', 'categories', 'brands', 'inventory', 'stock_tally', 'stock_transfers', 'sales', 'pos', 'purchases', 'customers', 'suppliers', 'expenses', 'reports', 'invoices'], ['view', 'create', 'edit', 'approve', 'cancel', 'print', 'export']),
  Accountant: only(['accounts', 'expenses', 'reports', 'gst', 'sales', 'purchases', 'customers', 'suppliers', 'invoices'], ['view', 'create', 'edit', 'print', 'export']),
  Salesman: only(['sales', 'customers', 'products', 'invoices'], ['view', 'create', 'print']),
  Cashier: only(['pos', 'sales', 'customers', 'invoices'], ['view', 'create', 'print']),
  'Stock Manager': only(['inventory', 'stock_tally', 'stock_transfers', 'products', 'categories', 'brands', 'warehouses'], ['view', 'create', 'edit', 'approve', 'export']),
  'Purchase Manager': only(['purchases', 'suppliers', 'products', 'inventory'], ['view', 'create', 'edit', 'approve', 'print', 'export']),
};

/** ERP modules & functionalities available for package toggles and tenant access control. */
export const ERP_MODULE_CATALOG = [
  { key: 'dashboard', label: 'Dashboard & KPIs', desc: 'Sales, purchases, profit, stock value & alerts' },
  { key: 'sales', label: 'POS & Sales Billing', desc: 'POS counter, retail, wholesale, estimates & returns' },
  { key: 'purchases', label: 'Purchases', desc: 'Supplier purchase bills & payments' },
  { key: 'products', label: 'Products & Catalog', desc: 'SKUs, barcodes, categories, brands & pricing' },
  { key: 'inventory', label: 'Inventory & Stock Tally', desc: 'Warehouse balances, stock ledger, adjustments & tally' },
  { key: 'customers', label: 'Customers & Suppliers', desc: 'Party profiles, GSTIN, credit limits & balances' },
  { key: 'accounts', label: 'Accounting & Expenses', desc: 'Ledgers, vouchers, expenses, P&L & balance sheet' },
  { key: 'reports', label: 'Reports & GST', desc: 'Sales, purchase, stock valuation, GST & CSV export' },
  { key: 'industry', label: 'Industry-Specific Module', desc: 'Tailored tools (Medical, Jewellery, Mens Wear, etc.)' },
  { key: 'communication', label: 'Communication (SMS/Email/WhatsApp)', desc: 'Messaging adapters, templates & logs' },
  { key: 'firms', label: 'Firms, Branches & Warehouses', desc: 'Multi-firm, multi-branch & warehouse management' },
  { key: 'users', label: 'Staff & Roles', desc: 'Employee accounts, roles & permissions' },
  { key: 'invoice_templates', label: 'Invoice Template Designer', desc: 'Drag-and-drop invoice builder & default formats' },
];
