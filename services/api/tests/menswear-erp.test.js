import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { dropDatabase } from '@scotbridge/database';
import { createTestSuperAdmin } from './helpers.js';

const app = createApp({ config, checkDb: checkPostgres });
const sub = `mens${Date.now().toString().slice(-6)}`;
let sa;
let adminToken;
let tenantId;
let ownerToken;
let firmId;
let warehouseId;
let catId;
let brandId;
let prodId;
let suppId;
let custId;
let saleId;

beforeAll(async () => {
  sa = await createTestSuperAdmin('mw');
  const login = await request(app).post('/api/v1/platform/auth/login').send({ email: sa.email, password: sa.password });
  adminToken = login.body.accessToken;

  const inds = await request(app).get('/api/v1/platform/industries').set('Authorization', `Bearer ${adminToken}`);
  const mensWear = inds.body.items.find((i) => i.code === 'MENS_WEAR');

  const res = await request(app)
    .post('/api/v1/platform/tenants')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      businessName: 'SkipLive Mens Wear',
      ownerName: 'Rushi',
      email: `owner_${sub}@example.com`,
      industryId: mensWear.id,
      subdomain: sub,
      ownerPassword: 'MensWear@1234',
      limits: { maxFirms: 3, maxBranches: 5, maxStaff: 10, maxProducts: 1000, maxWarehouses: 3 },
    });
  tenantId = res.body.tenant.id;
}, 180000);

afterAll(async () => {
  if (tenantId) {
    const dbRec = await platform.tenantDatabase.findUnique({ where: { tenantId } });
    if (dbRec) await dropDatabase(config, dbRec.databaseName).catch(() => {});
    await platform.tenant.delete({ where: { id: tenantId } }).catch(() => {});
  }
  await sa?.cleanup();
});

const auth = () => ({ Authorization: `Bearer ${ownerToken}` });

describe('Mens Wear Shop (MENS_WEAR) Complete ERP Flow', () => {
  it('1. Logs in via subdomain host header and via email-only localhost', async () => {
    const byHost = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Host', `${sub}.localhost`)
      .send({ email: `owner_${sub}@example.com`, password: 'MensWear@1234' });
    expect(byHost.status).toBe(200);

    const byEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: `owner_${sub}@example.com`, password: 'MensWear@1234' });
    expect(byEmail.status).toBe(200);
    ownerToken = byEmail.body.accessToken;

    const me = await request(app).get('/api/v1/auth/me').set(auth());
    expect(me.body.tenant.industry).toBe('MENS_WEAR');
    firmId = me.body.firms[0].id;
    warehouseId = me.body.firms[0].warehouses[0].id;
  });

  it('2. Creates Category, Brand, Product (+opening stock) and Size/Color variants', async () => {
    const c = await request(app).post('/api/v1/categories').set(auth()).send({ firmId, name: 'Formal Shirts' });
    expect(c.status).toBe(201);
    catId = c.body.id;

    const b = await request(app).post('/api/v1/brands').set(auth()).send({ firmId, name: 'Raymond' });
    expect(b.status).toBe(201);
    brandId = b.body.id;

    const p = await request(app).post('/api/v1/products').set(auth()).send({
      firmId,
      name: 'Cotton Formal Shirt',
      sku: 'RAY-WHT-01',
      barcode: '8905555123456',
      categoryId: catId,
      brandId,
      purchasePrice: 600,
      retailPrice: 1200,
      wholesalePrice: 950,
      taxRate: 5,
      openingStock: 40,
      warehouseId,
    });
    expect(p.status).toBe(201);
    prodId = p.body.id;

    const v = await request(app).post('/api/v1/industry/apparel/variants').set(auth()).send({
      productId: prodId,
      size: 'L',
      color: 'White',
      barcode: '8905555123456-L',
      quantity: 15,
    });
    expect(v.status).toBe(201);

    const listV = await request(app).get(`/api/v1/industry/apparel/variants?productId=${prodId}`).set(auth());
    expect(listV.status).toBe(200);
    expect(listV.body).toHaveLength(1);

    // Unrelated industry blocked
    const med = await request(app).get(`/api/v1/industry/medical/batches?firmId=${firmId}`).set(auth());
    expect(med.status).toBe(403);
  });

  it('3. Parties, Purchase (+20=60), POS Sale (-5=55), Cancel (+5=60), Stock Tally (=62)', async () => {
    const s = await request(app).post('/api/v1/suppliers').set(auth()).send({ firmId, name: 'Surat Textiles' });
    suppId = s.body.id;
    const cu = await request(app).post('/api/v1/customers').set(auth()).send({ firmId, name: 'Amit Sharma', mobile: '9876500001' });
    custId = cu.body.id;

    const pur = await request(app).post('/api/v1/purchases').set(auth()).send({
      firmId,
      warehouseId,
      supplierId: suppId,
      billNo: 'SUP-101',
      items: [{ productId: prodId, quantity: 20, price: 600, taxRate: 5 }],
    });
    expect(pur.status).toBe(201);

    const sale = await request(app).post('/api/v1/sales').set(auth()).send({
      firmId,
      warehouseId,
      customerId: custId,
      type: 'POS',
      items: [{ productId: prodId, quantity: 5, price: 1200, taxRate: 5 }],
      payments: [{ method: 'UPI', amount: 6300 }],
    });
    expect(sale.status).toBe(201);
    expect(Number(sale.body.total)).toBe(6300);
    saleId = sale.body.id;

    const cancel = await request(app).post(`/api/v1/sales/${saleId}/cancel`).set(auth());
    expect(cancel.status).toBe(200);

    const tally = await request(app).post('/api/v1/stock-tally').set(auth()).send({ firmId, warehouseId });
    await request(app).put(`/api/v1/stock-tally/${tally.body.id}/items`).set(auth()).send({
      items: [{ productId: prodId, physicalQty: 62 }],
      submit: true,
    });
    await request(app).post(`/api/v1/stock-tally/${tally.body.id}/approve`).set(auth()).send({ approve: true });

    const inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set(auth());
    expect(inv.body[0].quantity).toBe(62);
  });

  it('4. Expenses, Invoice Template, Reports, Communication & Dashboard', async () => {
    const exp = await request(app).post('/api/v1/expenses').set(auth()).send({
      firmId,
      amount: 1500,
      method: 'CASH',
      note: 'Shop electricity',
      date: new Date().toISOString(),
    });
    expect(exp.status).toBe(201);

    const tpl = await request(app).post('/api/v1/invoice-templates').set(auth()).send({
      firmId,
      docType: 'POS',
      name: 'Mens Wear Thermal',
      isDefault: true,
      config: { paperSize: 'THERMAL_80MM', fontSize: 12, showLogo: true, showGstin: true, showHsn: true, showTaxBreakup: true, showSignature: false, headerText: 'SkipLive', footerText: 'Visit Again!', terms: '' },
    });
    expect(tpl.status).toBe(201);

    const rep = await request(app).get(`/api/v1/reports/stock?firmId=${firmId}`).set(auth());
    expect(rep.status).toBe(200);
    expect(rep.body[0].quantity).toBe(62);

    const msg = await request(app).post('/api/v1/communication/send').set(auth()).send({
      channel: 'WHATSAPP',
      recipient: '9876500001',
      message: 'Thanks for shopping at SkipLive!',
    });
    expect(msg.status).toBe(200);

    const dash = await request(app).get(`/api/v1/dashboard?firmId=${firmId}`).set(auth());
    expect(dash.status).toBe(200);
    expect(dash.body.expenses).toBe(1500);
  });
});
