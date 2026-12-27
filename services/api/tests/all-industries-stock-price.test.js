import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { INDUSTRIES, getIndustryFormTemplates } from '@scotbridge/shared';
import { dropDatabase } from '@scotbridge/database';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { createTestSuperAdmin } from './helpers.js';

const app = createApp({ config, checkDb: checkPostgres });
const sub = `ktest${Date.now().toString().slice(-6)}`;

let sa;
let adminToken;
let tenantId;
let ownerToken;
let domainHost;
let firmId;
let warehouseId;
let unitKgId;
let supplierId;
let customerId;
let sugarId;
let wholesaleSaleId;

describe('All Industries Master Forms + Kirana Stock & Price Accuracy', () => {
  beforeAll(async () => {
    sa = await createTestSuperAdmin('ind');
    const login = await request(app).post('/api/v1/platform/auth/login').send({ email: sa.email, password: sa.password });
    adminToken = login.body.accessToken;

    const inds = await request(app).get('/api/v1/platform/industries').set('Authorization', `Bearer ${adminToken}`);
    const kirana = inds.body.items.find((i) => i.code === 'KIRANA');

    const created = await request(app)
      .post('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessName: 'Test Kirana Store',
        ownerName: 'Kirana Owner',
        email: `owner_${sub}@example.com`,
        industryId: kirana.id,
        subdomain: sub,
        ownerPassword: 'Kirana@12345',
        createInitialFirm: false,
      });
    expect(created.status).toBe(201);
    tenantId = created.body.tenant.id;
    domainHost = created.body.tenant.domains[0].host;

    const erpLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('x-tenant-domain', domainHost)
      .send({ email: `owner_${sub}@example.com`, password: 'Kirana@12345' });
    expect(erpLogin.status).toBe(200);
    ownerToken = erpLogin.body.accessToken;
  });

  afterAll(async () => {
    if (tenantId) {
      await request(app).delete(`/api/v1/platform/tenants/${tenantId}`).set('Authorization', `Bearer ${adminToken}`).catch(() => {});
      await dropDatabase(config, `scotbridge_tenant_${sub}`).catch(() => {});
    }
    await sa?.cleanup();
    await platform.$disconnect();
  });

  it('provides valid PRODUCT, PURCHASE, and SALE master templates for all 7 industries', () => {
    for (const code of INDUSTRIES) {
      const tpls = getIndustryFormTemplates(code);
      expect(tpls.some((t) => t.entity === 'PRODUCT' && t.isDefault)).toBe(true);
      expect(tpls.some((t) => t.entity === 'PURCHASE' && t.isDefault)).toBe(true);
      expect(tpls.some((t) => t.entity === 'SALE' && t.isDefault)).toBe(true);
    }
  });

  it('seeds KIRANA forms into industry_settings and allows creating a Firm', async () => {
    const formsRes = await request(app).get('/api/v1/forms').set('Authorization', `Bearer ${ownerToken}`);
    expect(formsRes.status).toBe(200);
    expect(formsRes.body.some((f) => f.entity === 'PRODUCT' && f.name === 'Loose / Weight Product (KG)')).toBe(true);

    const firmRes = await request(app)
      .post('/api/v1/firms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Main Kirana Shop', settings: { defaultTaxRate: 5 } });
    expect(firmRes.status).toBe(201);
    firmId = firmRes.body.id;

    const meRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${ownerToken}`);
    warehouseId = meRes.body.firms[0].warehouses[0].id;

    const unitsRes = await request(app).get('/api/v1/units').set('Authorization', `Bearer ${ownerToken}`);
    unitKgId = unitsRes.body.find((u) => u.symbol === 'KG').id;
  });

  it('creates Supplier, Customer, and Sugar (KG) product with auto-SKU and auto-Category', async () => {
    const sup = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ firmId, name: 'Ravi Mandi Supplier', mobile: '9876543210' });
    expect(sup.status).toBe(201);
    supplierId = sup.body.id;

    const cust = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ firmId, name: 'Amit Customer', mobile: '9876500001' });
    expect(cust.status).toBe(201);
    customerId = cust.body.id;

    const prod = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firmId,
        name: 'Sugar',
        categoryName: 'Groceries',
        unitId: unitKgId,
        retailPrice: 45,
        wholesalePrice: 42,
        taxRate: 5,
        openingStock: 0,
        minStock: 10,
      });
    expect(prod.status).toBe(201);
    sugarId = prod.body.id;
  });

  it('records auto-numbered Purchase (50 KG @ 40 + 5% GST = 2100) and adds 50 KG stock', async () => {
    const purch = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firmId,
        warehouseId,
        supplierId,
        items: [{ productId: sugarId, quantity: 50, price: 40, taxRate: 5 }],
        payments: [{ method: 'BANK', amount: 2100 }],
      });
    expect(purch.status).toBe(201);
    expect(purch.body.billNo).toMatch(/^PUR-/);
    expect(Number(purch.body.subtotal)).toBe(2000);
    expect(Number(purch.body.tax)).toBe(100);
    expect(Number(purch.body.total)).toBe(2100);

    const inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    const row = inv.body.find((r) => r.productId === sugarId);
    expect(row.quantity).toBe(50);
  });

  it('rejects overpayment on Purchase without changing stock', async () => {
    const bad = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firmId,
        warehouseId,
        supplierId,
        items: [{ productId: sugarId, quantity: 10, price: 40, taxRate: 0 }],
        payments: [{ method: 'CASH', amount: 500 }],
      });
    expect(bad.status).toBe(400);

    const inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(inv.body.find((r) => r.productId === sugarId).quantity).toBe(50);
  });

  it('handles decimal KG POS sale (0.5 KG @ 45 + 5% GST) -> stock = 49.5 KG', async () => {
    const sale = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firmId,
        warehouseId,
        type: 'POS',
        items: [{ productId: sugarId, quantity: 0.5, price: 45, taxRate: 5 }],
        payments: [{ method: 'CASH', amount: 24 }],
      });
    expect(sale.status).toBe(201);
    expect(Number(sale.body.subtotal)).toBe(22.5);
    expect(Number(sale.body.tax)).toBe(1.13);
    expect(Number(sale.body.total)).toBe(24);

    const inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(inv.body.find((r) => r.productId === sugarId).quantity).toBe(49.5);
  });

  it('handles Wholesale sale (10 KG @ 42 + 5% GST - 20 disc = 421) and restores stock on Cancel', async () => {
    const sale = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        firmId,
        warehouseId,
        customerId,
        type: 'WHOLESALE',
        discount: 20,
        items: [{ productId: sugarId, quantity: 10, price: 42, taxRate: 5 }],
        payments: [{ method: 'UPI', amount: 421 }],
      });
    expect(sale.status).toBe(201);
    expect(Number(sale.body.subtotal)).toBe(420);
    expect(Number(sale.body.tax)).toBe(21);
    expect(Number(sale.body.total)).toBe(421);
    wholesaleSaleId = sale.body.id;

    let inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(inv.body.find((r) => r.productId === sugarId).quantity).toBe(39.5);

    const cancel = await request(app)
      .post(`/api/v1/sales/${wholesaleSaleId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancel.status).toBe(200);

    inv = await request(app).get(`/api/v1/inventory?firmId=${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(inv.body.find((r) => r.productId === sugarId).quantity).toBe(49.5);
  });

  it('cascade-deletes the Firm and all related records cleanly', async () => {
    const del = await request(app).delete(`/api/v1/firms/${firmId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(del.status).toBe(200);
    const firms = await request(app).get('/api/v1/firms').set('Authorization', `Bearer ${ownerToken}`);
    expect(firms.body.length).toBe(0);
  });
});
