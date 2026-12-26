import { PLATFORM_PERMISSIONS, PLATFORM_ROLE_PRESETS } from '@scotbridge/shared';
import { config } from '../services/api/src/config/index.js';
import { getPlatformClient } from '../packages/database/src/index.js';
import { hashPassword } from '../services/api/src/lib/password.js';

const platform = getPlatformClient(config);

async function main() {
  for (const [code, label] of Object.entries(PLATFORM_PERMISSIONS)) {
    await platform.saPermission.upsert({ where: { code }, update: { label }, create: { code, label } });
  }
  const allPerms = await platform.saPermission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  let superAdminRoleId = null;
  for (const [name, codes] of Object.entries(PLATFORM_ROLE_PRESETS)) {
    const role = await platform.saRole.upsert({ where: { name }, update: {}, create: { name, description: `${name} preset role` } });
    if (name === 'Super Admin') superAdminRoleId = role.id;
    await platform.saRolePermission.deleteMany({ where: { roleId: role.id } });
    await platform.saRolePermission.createMany({
      data: codes.map((c) => ({ roleId: role.id, permissionId: permByCode.get(c) })).filter((x) => x.permissionId),
      skipDuplicates: true,
    });
  }

  const adminUser = await platform.saUser.upsert({
    where: { email: 'admin@scotbridge.local' },
    update: {},
    create: { email: 'admin@scotbridge.local', name: 'Platform Super Admin', passwordHash: await hashPassword('Admin@123456'), isActive: true },
  });
  await platform.saUserRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRoleId } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRoleId },
  });

  const industries = [
    { code: 'MEDICAL', name: 'Medical & Pharmacy', description: 'Pharmacies, medical stores, clinics & distributors' },
    { code: 'KIRANA', name: 'Kirana & Supermarket', description: 'Supermarkets, kirana & general provisioning stores' },
    { code: 'JEWELLERY', name: 'Jewellery', description: 'Gold, silver, diamond & ornament retail/wholesale' },
    { code: 'MENS_WEAR', name: "Men's Wear & Apparel", description: 'Clothing, garments & fashion showrooms' },
    { code: 'WOMENS_WEAR', name: "Women's Wear & Boutique", description: 'Sarees, kurtis, boutique & fashion retail' },
    { code: 'KIDS_WEAR', name: 'Kids Wear & Baby Shop', description: 'Children apparel, toys & baby care' },
    { code: 'FOOTWEAR', name: 'Footwear', description: 'Shoe stores & footwear distributors' },
    { code: 'HARDWARE', name: 'Hardware & Building', description: 'Hardware, sanitary, timber & construction supplies' },
    { code: 'ELECTRONICS', name: 'Electronics & Mobile', description: 'Mobiles, appliances, IT & service centers' },
    { code: 'COSMETICS', name: 'Cosmetics & Beauty', description: 'Cosmetics, beauty parlour & personal care' },
    { code: 'BAKERY', name: 'Bakery & Confectionery', description: 'Bakeries, sweet marts & packaged foods' },
    { code: 'RESTAURANT', name: 'Restaurant & Cafe', description: 'Restaurants, cafes, QSR & cloud kitchens' },
    { code: 'STATIONERY', name: 'Stationery & Books', description: 'Bookstores, office & school supplies' },
    { code: 'AUTO_PARTS', name: 'Automobile & Spare Parts', description: 'Auto parts, tyres, batteries & workshops' },
    { code: 'FURNITURE', name: 'Furniture & Home Decor', description: 'Furniture showrooms & interior goods' },
    { code: 'OPTICAL', name: 'Optical & Eyewear', description: 'Optical shops, lenses & frames' },
    { code: 'WHOLESALE_DIST', name: 'Wholesale & Distribution', description: 'B2B distributors, agencies & stockists' },
  ];
  const industryIds = {};
  for (const ind of industries) {
    const row = await platform.industry.upsert({ where: { code: ind.code }, update: { name: ind.name, description: ind.description }, create: ind });
    industryIds[ind.code] = row.id;
  }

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
    // Real Retail & Wholesale extra features
    { code: 'BULK_STOCK_IMPORT', name: 'Bulk Stock & Product Import (CSV)', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'BARCODE_LABEL_PRINT', name: 'Barcode & Price Tag Label Printing', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'RFID_SCANNING', name: 'RFID Tagging & Bulk Scan', moduleCode: 'INVENTORY', industries: allCodes },
    { code: 'LOYALTY_POINTS', name: 'Customer Loyalty Points & Rewards', moduleCode: 'CRM', industries: allCodes },
    { code: 'COUPONS_DISCOUNTS', name: 'Promo Coupons & Discount Rules', moduleCode: 'SALES', industries: allCodes },
    { code: 'WHOLESALE_PRICE_LISTS', name: 'Wholesale Price Tiers & Credit Limits', moduleCode: 'SALES', industries: allCodes },
    { code: 'QUOTATION_ESTIMATE', name: 'Quotations, Estimates & Proforma', moduleCode: 'SALES', industries: allCodes },
    { code: 'HOLD_RESUME_POS', name: 'POS Hold / Resume & Split Payment', moduleCode: 'SALES', industries: allCodes },
    { code: 'MULTI_FIRM', name: 'Multi-Firm & Multi-Branch Sync', moduleCode: 'SALES', industries: allCodes },
    { code: 'WHATSAPP_SHARE', name: 'WhatsApp Invoice & Payment Reminders', moduleCode: 'COMMUNICATION', industries: allCodes },
    { code: 'E_INVOICE_EWAY', name: 'GST E-Invoice & E-Way Bill Ready', moduleCode: 'ACCOUNTING', industries: allCodes },
    { code: 'NON_GST_MODE', name: 'Non-GST Firm & Hidden Mode', moduleCode: 'SALES', industries: allCodes },
    { code: 'ONLINE_CATALOGUE', name: 'Online Store & Order Sync', moduleCode: 'ECOMMERCE', industries: allCodes },
    // Industry-specific features
    { code: 'BATCH_EXPIRY', name: 'Batch & Expiry Tracking', moduleCode: 'INVENTORY', industries: ['MEDICAL', 'KIRANA', 'COSMETICS', 'BAKERY', 'WHOLESALE_DIST'] },
    { code: 'SERIAL_WARRANTY', name: 'IMEI / Serial & Warranty', moduleCode: 'INVENTORY', industries: ['ELECTRONICS', 'AUTO_PARTS', 'OPTICAL'] },
    { code: 'GOLD_RATES', name: 'Metal Rates & Making Charges', moduleCode: 'SALES', industries: ['JEWELLERY'] },
    { code: 'SIZE_COLOR_MATRIX', name: 'Size & Color Variants', moduleCode: 'INVENTORY', industries: ['MENS_WEAR', 'WOMENS_WEAR', 'KIDS_WEAR', 'FOOTWEAR'] },
    { code: 'DIMENSION_CUTTING', name: 'Dimensions & Cutting', moduleCode: 'INVENTORY', industries: ['HARDWARE', 'FURNITURE'] },
  ];

  // Clean out old redundant codes that are now part of core or renamed
  for (const oldCode of ['POS_BILLING', 'PRINTING_ENGINE', 'INVOICE_DESIGNER', 'STOCK_TALLY', 'BARCODE_SCANNING']) {
    await platform.feature.deleteMany({ where: { code: oldCode } }).catch(() => {});
  }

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

  console.log('Platform seeded with 17 industries & retail/wholesale features.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => platform.$disconnect());
