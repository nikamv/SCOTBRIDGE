import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { config } from '../src/config/index.js';
import { createApp } from '../src/app.js';
import { checkPostgres } from '../src/db-check.js';
import { platform } from '../src/lib/db.js';
import { dropDatabase } from '@scotbridge/database';
import { createTestSuperAdmin } from './helpers.js';

const app = createApp({ config, checkDb: checkPostgres });
const subA = `erpa${Date.now().toString().slice(-6)}`;
const subB = `erpb${Date.now().toString().slice(-6)}`;
let sa;
let adminToken;
let tenantAId;
let tenantBId;
let ownerTokenA;
let firmAId;
let warehouseAId;
let productAId;
let supplierAId;
let customerAId;
let saleAId;

beforeAll(async () => {
  sa = await createTestSuperAdmin('erp');
  const login = await request(app).post('/api/v1/platform/auth/login').send({
    email: sa.email,
    password: sa.password,
  });
  adminToken = login.body.accessToken;

  const inds = await request(app).get('/api/v1/platform/industries').set('Authorization', `Bearer ${adminToken}`);
  const medical = inds.body.items.find((i) => i.code === 'MEDICAL');
  const jewellery = inds.body.items.find((i) => i.code === 'JEWELLERY');

  const resA = await request(app)
    .post('/api/v1/platform/tenants')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      businessName: 'ERP Test Medical',
      ownerName: 'Owner A',
      email: `owner_${subA}@example.com`,
      industryId: medical.id,
      subdomain: subA,
      ownerPassword: 'OwnerA@12345',
      limits: { maxFirms: 3, maxBranches: 5, maxStaff: 10, maxProducts: 1000, maxWarehouses: 3 },
    });
  tenantAId = resA.body.tenant.id;

  const resB = await request(app)
    .post('/api/v1/platform/tenants')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      businessName: 'ERP Test Jewellery',
      ownerName: 'Owner B',
      email: `owner_${subB}@example.com`,
      industryId: jewellery.id,
      subdomain: subB,
      ownerPassword: 'OwnerB@12345',
    });
  tenantBId = resB.body.tenant.id;
}, 180000);

afterAll(async () => {
  for (const tid of [tenantAId, tenantBId]) {
    if (!tid) continue;
    const dbRec = await platform.tenantDatabase.findUnique({ where: { tenantId: tid } });
    if (dbRec) await dropDatabase(config, dbRec.databaseName).catch(() => {});
    await platform.tenant.delete({ where: { id: tid } }).catch(() => {});
  }
  await sa?.cleanup();
});

const authA = () => ({ Authorization: `Bearer ${ownerTokenA}` });

describe('Customer ERP End-to-End', () => {
  it('resolves tenant by domain, rejects unknown domain, logs in owner', async () => {
    const badDom = await request(app).post('/api/v1/auth/login').send({
      domain: 'unknown-xyz-nope',
      email: `owner_${subA}@example.com`,
      password: 'OwnerA@12345',
    });
    expect([401, 404]).toContain(badDom.status);

    const login = await request(app).post('/api/v1/auth/login').send({
      domain: subA,
      email: `owner_${subA}@example.com`,
      password: 'OwnerA@12345',
    });
    expect(login.status).toBe(200);
    ownerTokenA = login.body.accessToken;

    const me = await request(app).get('/api/v1/auth/me').set(authA());
    expect(me.status).toBe(200);
    expect(me.body.tenant.industry).toBe('MEDICAL');
    firmAId = me.body.firms[0].id;
    warehouseAId = me.body.firms[0].warehouses[0].id;
  });

  it('rejects blocked tenant immediately', async () => {
    await request(app)
      .patch(`/api/v1/platform/tenants/${tenantBId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'BLOCKED' });

    const blk = await request(app).post('/api/v1/auth/login').send({
      domain: subB,
      email: `owner_${subB}@example.com`,
      password: 'OwnerB@12345',
    });
    expect(blk.status).toBe(403);
  });

  it('enforces staff permissions (Cashier cannot create products)', async () => {
    const roles = await request(app).get('/api/v1/roles').set(authA());
    const cashierRole = roles.body.find((r) => r.name === 'Cashier');

    const staffRes = await request(app)
      .post('/api/v1/users')
      .set(authA())
      .send({
        name: 'Cashier One',
        email: `cashier_${subA}@example.com`,
        password: 'Cashier@1234',
        firmIds: [firmAId],
        roleIds: [cashierRole.id],
      });
    expect(staffRes.status).toBe(201);

    const cLogin = await request(app).post('/api/v1/auth/login').send({
      domain: subA,
      email: `cashier_${subA}@example.com`,
      password: 'Cashier@1234',
    });
    expect(cLogin.status).toBe(200);

    const denied = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${cLogin.body.accessToken}`)
      .send({ firmId: firmAId, name: 'Test', sku: 'T1' });
    expect(denied.status).toBe(403);
  });

  it('handles products, purchases (+stock), sales (-stock, tax, idempotency, concurrency), returns & stock tally', async () => {
    const p = await request(app)
      .post('/api/v1/products')
      .set(authA())
      .send({
        firmId: firmAId,
        name: 'Paracetamol 500mg',
        sku: 'PARA-500',
        barcode: '8901234567890',
        purchasePrice: 10,
        retailPrice: 20,
        wholesalePrice: 15,
        mrp: 22,
        taxRate: 12,
        openingStock: 50,
        warehouseId: warehouseAId,
      });
    expect(p.status).toBe(201);
    productAId = p.body.id;

    const supp = await request(app)
      .post('/api/v1/suppliers')
      .set(authA())
      .send({ firmId: firmAId, name: 'Cipla Pharma' });
    supplierAId = supp.body.id;

    const cust = await request(app)
      .post('/api/v1/customers')
      .set(authA())
      .send({ firmId: firmAId, name: 'Walk-in Patient', mobile: '9999999999' });
    customerAId = cust.body.id;

    // Purchase +10 => stock = 60
    const pur = await request(app)
      .post('/api/v1/purchases')
      .set(authA())
      .send({
        firmId: firmAId,
        warehouseId: warehouseAId,
        supplierId: supplierAId,
        billNo: 'BILL-001',
        items: [{ productId: productAId, quantity: 10, price: 10, taxRate: 12 }],
      });
    expect(pur.status).toBe(201);

    // Concurrent sales (2 x 5 units) => unique invoice numbers, stock = 50
    const [s1, s2] = await Promise.all([
      request(app)
        .post('/api/v1/sales')
        .set(authA())
        .send({
          firmId: firmAId,
          warehouseId: warehouseAId,
          customerId: customerAId,
          type: 'RETAIL',
          idempotencyKey: `idem-${subA}-1`,
          items: [{ productId: productAId, quantity: 5, price: 20, taxRate: 12 }],
          payments: [{ method: 'CASH', amount: 112 }],
        }),
      request(app)
        .post('/api/v1/sales')
        .set(authA())
        .send({
          firmId: firmAId,
          warehouseId: warehouseAId,
          customerId: customerAId,
          type: 'RETAIL',
          idempotencyKey: `idem-${subA}-2`,
          items: [{ productId: productAId, quantity: 5, price: 20, taxRate: 12 }],
          payments: [{ method: 'UPI', amount: 112 }],
        }),
    ]);
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    expect(s1.body.invoiceNo).not.toBe(s2.body.invoiceNo);
    expect(Number(s1.body.total)).toBe(112);
    saleAId = s1.body.id;

    // Idempotent retry returns 200 with same sale
    const retry = await request(app)
      .post('/api/v1/sales')
      .set(authA())
      .send({
        firmId: firmAId,
        warehouseId: warehouseAId,
        type: 'RETAIL',
        idempotencyKey: `idem-${subA}-1`,
        items: [{ productId: productAId, quantity: 5, price: 20, taxRate: 12 }],
      });
    expect(retry.status).toBe(200);
    expect(retry.body.id).toBe(saleAId);

    // Sales return +2 => stock = 52
    const ret = await request(app)
      .post(`/api/v1/sales/${saleAId}/return`)
      .set(authA())
      .send({ reason: 'Excess', items: [{ productId: productAId, quantity: 2, amount: 40 }] });
    expect(ret.status).toBe(201);

    // Stock Tally: systemQty=52 -> physicalQty=55 -> approve -> stock=55
    const tally = await request(app)
      .post('/api/v1/stock-tally')
      .set(authA())
      .send({ firmId: firmAId, warehouseId: warehouseAId, remarks: 'Monthly count' });
    expect(tally.status).toBe(201);

    const updTally = await request(app)
      .put(`/api/v1/stock-tally/${tally.body.id}/items`)
      .set(authA())
      .send({ items: [{ productId: productAId, physicalQty: 55 }], submit: true });
    expect(updTally.status).toBe(200);

    const appTally = await request(app)
      .post(`/api/v1/stock-tally/${tally.body.id}/approve`)
      .set(authA())
      .send({ approve: true });
    expect(appTally.status).toBe(200);

    const inv = await request(app).get(`/api/v1/inventory?firmId=${firmAId}`).set(authA());
    expect(inv.body[0].quantity).toBe(55);
  });

  it('handles accounting vouchers, expenses, communication mock & industry isolation', async () => {
    const groups = await request(app).get('/api/v1/accounts/groups').set(authA());
    const cashGroup = groups.body.find((g) => g.name === 'Cash-in-Hand');
    const expGroup = groups.body.find((g) => g.name === 'Indirect Expenses');

    const l1 = await request(app).post('/api/v1/accounts/ledgers').set(authA()).send({ firmId: firmAId, groupId: cashGroup.id, name: 'Main Cash', opening: 1000 });
    const l2 = await request(app).post('/api/v1/accounts/ledgers').set(authA()).send({ firmId: firmAId, groupId: expGroup.id, name: 'Office Rent', opening: 0 });

    // Unbalanced voucher rejected
    const badV = await request(app).post('/api/v1/accounts/vouchers').set(authA()).send({
      firmId: firmAId,
      type: 'PAYMENT',
      number: 'PAY-1',
      date: new Date().toISOString(),
      entries: [
        { ledgerId: l2.body.id, debit: 500, credit: 0 },
        { ledgerId: l1.body.id, debit: 0, credit: 400 },
      ],
    });
    expect(badV.status).toBe(400);

    // Balanced voucher succeeds
    const goodV = await request(app).post('/api/v1/accounts/vouchers').set(authA()).send({
      firmId: firmAId,
      type: 'PAYMENT',
      number: 'PAY-1',
      date: new Date().toISOString(),
      entries: [
        { ledgerId: l2.body.id, debit: 500, credit: 0 },
        { ledgerId: l1.body.id, debit: 0, credit: 500 },
      ],
    });
    expect(goodV.status).toBe(201);

    // Communication mock send
    const comm = await request(app).post('/api/v1/communication/send').set(authA()).send({
      channel: 'WHATSAPP',
      recipient: '9999999999',
      message: 'Invoice sent',
    });
    expect(comm.status).toBe(200);
    expect(comm.body.status).toBe('SENT_MOCK');

    // Industry isolation: Medical tenant allowed medical, blocked from jewellery
    const med = await request(app).post('/api/v1/industry/medical/batches').set(authA()).send({
      firmId: firmAId,
      productId: productAId,
      batchNo: 'B-101',
      expiry: '2028-12-31',
      mrp: 22,
      quantity: 55,
    });
    expect(med.status).toBe(201);

    const jew = await request(app).get('/api/v1/industry/jewellery/rates').set(authA());
    expect(jew.status).toBe(403);
  });
});
