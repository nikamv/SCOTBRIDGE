import { PLATFORM_PERMISSIONS, PLATFORM_ROLE_PRESETS } from '@scotbridge/shared';
import { config } from '../services/api/src/config/index.js';
import { getPlatformClient } from '../packages/database/src/index.js';
import { hashPassword } from '../services/api/src/lib/password.js';

const platform = getPlatformClient(config);

async function main() {
  // 1. Platform Permissions
  for (const [code, label] of Object.entries(PLATFORM_PERMISSIONS)) {
    await platform.saPermission.upsert({
      where: { code },
      update: { label },
      create: { code, label },
    });
  }
  const allPerms = await platform.saPermission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  // 2. Platform Roles
  let superAdminRoleId = null;
  for (const [name, codes] of Object.entries(PLATFORM_ROLE_PRESETS)) {
    const role = await platform.saRole.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} preset role` },
    });
    if (name === 'Super Admin') superAdminRoleId = role.id;
    await platform.saRolePermission.deleteMany({ where: { roleId: role.id } });
    await platform.saRolePermission.createMany({
      data: codes.map((c) => ({ roleId: role.id, permissionId: permByCode.get(c) })).filter((x) => x.permissionId),
      skipDuplicates: true,
    });
  }

  // 3. Default Super Admin User
  const adminEmail = 'admin@scotbridge.local';
  const adminUser = await platform.saUser.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: 'Platform Super Admin',
      passwordHash: await hashPassword('Admin@123456'),
      isActive: true,
    },
  });
  await platform.saUserRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRoleId } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRoleId },
  });

  // 4. Default Industries
  const industries = [
    { code: 'MEDICAL', name: 'Medical & Pharmacy', description: 'Pharmacies, medical stores, clinics & distributors' },
    { code: 'KIRANA', name: 'Kirana & Grocery', description: 'Supermarkets, kirana & general provisioning stores' },
    { code: 'JEWELLERY', name: 'Jewellery', description: 'Gold, silver, diamond & ornament retail/wholesale' },
    { code: 'MENS_WEAR', name: "Men's Wear & Apparel", description: 'Clothing, garments & fashion showrooms' },
    { code: 'FOOTWEAR', name: 'Footwear', description: 'Shoe stores & footwear distributors' },
    { code: 'HARDWARE', name: 'Hardware & Building', description: 'Hardware, sanitary, timber & construction supplies' },
    { code: 'ELECTRONICS', name: 'Electronics & Mobile', description: 'Mobiles, appliances, IT & service centers' },
  ];
  const industryIds = {};
  for (const ind of industries) {
    const row = await platform.industry.upsert({ where: { code: ind.code }, update: { name: ind.name, description: ind.description }, create: ind });
    industryIds[ind.code] = row.id;
  }

  // 5. Default Modules & Features (common + industry-specific)
  const mods = [
    { code: 'INVENTORY', name: 'Inventory & Stock Tally' },
    { code: 'SALES', name: 'Sales & POS Billing' },
    { code: 'PURCHASES', name: 'Purchases & Suppliers' },
    { code: 'ACCOUNTING', name: 'Accounting & GST' },
    { code: 'COMMUNICATION', name: 'SMS, Email & WhatsApp' },
    { code: 'HR', name: 'Employees & Payroll' },
    { code: 'CRM', name: 'CRM & Loyalty' },
    { code: 'ECOMMERCE', name: 'Online Store & Sync' },
  ];
  const modIds = {};
  for (const m of mods) {
    const row = await platform.module.upsert({ where: { code: m.code }, update: { name: m.name }, create: m });
    modIds[m.code] = row.id;
  }

  const allCodes = Object.keys(industryIds);
  const feats = [
    // Common ERP features (available to all industries)
    { code: 'MULTI_FIRM', name: 'Multi-Firm & Branch Management', moduleCode: 'SALES', industries: allCodes },
    { code: 'POS_BILLING', name: 'POS Thermal Billing', moduleCode: 'SALES', industries: allCodes },
    { code: 'PRINTING_ENGINE', name: 'A4 & Thermal Receipt Printing', moduleCode: 'SALES', industries: allCodes },
    { code: 'INVOICE_DESIGNER', name: 'Custom Invoice Designer', moduleCode: 'SALES', industries: allCodes },
    { code: 'STOCK_TALLY', name: 'Physical Stock Tally', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'BARCODE_SCANNING', name: 'Barcode Label & Scanner', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'RFID_SCANNING', name: 'RFID Tagging & Bulk Scan', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'WHATSAPP_SHARE', name: 'WhatsApp Invoice Sharing', moduleCode: 'COMMUNICATION', industries: allCodes },
    // Industry-specific features (never mixed into unrelated industries)
    { code: 'BATCH_EXPIRY', name: 'Batch & Expiry Tracking', moduleCode: 'INVENTORY', industries: ['MEDICAL', 'KIRANA'] },
    { code: 'SERIAL_WARRANTY', name: 'IMEI / Serial & Warranty', moduleCode: 'INVENTORY', industries: ['ELECTRONICS'] },
    { code: 'GOLD_RATES', name: 'Metal Rates & Making Charges', moduleCode: 'SALES', industries: ['JEWELLERY'] },
    { code: 'SIZE_COLOR_MATRIX', name: 'Size & Color Variants', moduleCode: 'INVENTORY', industries: ['MENS_WEAR', 'FOOTWEAR'] },
    { code: 'DIMENSION_CUTTING', name: 'Dimensions & Cutting', moduleCode: 'INVENTORY', industries: ['HARDWARE'] },
  ];

  for (const f of feats) {
    const featRow = await platform.feature.upsert({
      where: { code: f.code },
      update: { name: f.name, moduleId: modIds[f.moduleCode] },
      create: { code: f.code, name: f.name, moduleId: modIds[f.moduleCode] },
    });
    await platform.industryFeature.deleteMany({ where: { featureId: featRow.id } });
    await platform.industryFeature.createMany({
      data: f.industries.map((code) => ({ industryId: industryIds[code], featureId: featRow.id })),
      skipDuplicates: true,
    });
  }

  for (const indId of Object.values(industryIds)) {
    await platform.industryModule.createMany({
      data: Object.values(modIds).map((moduleId) => ({ industryId: indId, moduleId })),
      skipDuplicates: true,
    });
  }

  // 6. Default System Settings
  const defaults = {
    branding: { platformName: 'SCOTBRIDGE', supportEmail: 'support@scotbridge.local', primaryColor: '#2563eb' },
    mainDomain: { domain: 'scotbridge.local' },
    maintenanceMode: { enabled: false, message: '' },
    backupConfig: { autoBackup: false, retentionDays: 30, path: './storage/backups' },
    emailConfig: { enabled: false, host: '', port: 587, fromEmail: 'noreply@scotbridge.local' },
    smsConfig: { enabled: false, provider: 'mock' },
    whatsappConfig: { enabled: false, provider: 'mock' },
    apiConfig: { rateLimitPerMin: 120 },
  };
  for (const [key, value] of Object.entries(defaults)) {
    await platform.systemSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  console.log('Platform seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => platform.$disconnect());
