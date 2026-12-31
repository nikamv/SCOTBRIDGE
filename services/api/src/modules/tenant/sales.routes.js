import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { storeImage } from '../../lib/s3.js';
import { idParam, listQuery } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, firmScope, logErpActivity } from '../../middleware/tenantAuth.js';

const toPaise = (n) => Math.round(Number(n) * 100);
const fromPaise = (p) => Number((p / 100).toFixed(2));

async function nextInvoiceNumber(tx, firmId, branchId, docType) {
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const fy = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  const prefixMap = {
    RETAIL: 'INV',
    WHOLESALE: 'WHL',
    POS: 'POS',
    ESTIMATE: 'EST',
    QUOTATION: 'QTN',
    SALES_ORDER: 'SO',
    DELIVERY_CHALLAN: 'DC',
    PROFORMA: 'PI',
    PURCHASE: 'PUR',
  };
  const seq = await tx.numberSequence.upsert({
    where: { firmId_branchId_docType_fy: { firmId, branchId: branchId || '', docType, fy } },
    update: { next: { increment: 1 } },
    create: { firmId, branchId: branchId || '', docType, fy, prefix: prefixMap[docType] || 'DOC', next: 2 },
  });
  const num = seq.next - 1;
  return `${seq.prefix}-${fy}-${String(num).padStart(5, '0')}`;
}

// ---------------------------------------------------------------------- sales
export const sales = Router();

sales.get(
  '/',
  requireErpPerm('sales', 'view'),
  validate({
    query: listQuery.extend({
      firmId: z.string().uuid().optional(),
      type: z.enum(['RETAIL', 'WHOLESALE', 'POS', 'ESTIMATE', 'QUOTATION', 'SALES_ORDER', 'DELIVERY_CHALLAN', 'PROFORMA']).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...firmScope(req, req.query.firmId),
      ...(req.query.type ? { type: req.query.type } : {}),
      ...(req.query.search
        ? {
            OR: [
              { invoiceNo: { contains: req.query.search, mode: 'insensitive' } },
              { customer: { name: { contains: req.query.search, mode: 'insensitive' } } },
              { customer: { mobile: { contains: req.query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      req.db.sale.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: { customer: { select: { id: true, name: true, mobile: true } }, items: { include: { product: { select: { name: true, sku: true } } } }, payments: true },
      }),
      req.db.sale.count({ where }),
    ]);
    const metaRows = items.length
      ? await req.db.industrySetting.findMany({ where: { key: { in: items.map((s) => `meta_SALE_${s.id}`) } } })
      : [];
    const metaMap = new Map(metaRows.map((m) => [m.key, m.value]));
    res.json(
      paged(
        items.map((s) => ({
          ...s,
          subtotal: Number(s.subtotal),
          discount: Number(s.discount),
          tax: Number(s.tax),
          roundOff: Number(s.roundOff),
          total: Number(s.total),
          paid: Number(s.paid),
          customData: metaMap.get(`meta_SALE_${s.id}`) || null,
        })),
        total,
        p,
      ),
    );
  }),
);

const saleBody = z.object({
  firmId: z.string().uuid(),
  branchId: z.string().uuid().nullable().optional(),
  warehouseId: z.string().uuid(),
  customerId: z.string().uuid().nullable().optional(),
  walkinCustomer: z
    .object({
      name: z.string().trim().min(1).max(120),
      mobile: z.string().trim().max(20).nullable().optional(),
    })
    .optional(),
  type: z.enum(['RETAIL', 'WHOLESALE', 'POS', 'ESTIMATE', 'QUOTATION', 'SALES_ORDER', 'DELIVERY_CHALLAN', 'PROFORMA']).default('RETAIL'),
  discount: z.coerce.number().min(0).default(0),
  idempotencyKey: z.string().max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        price: z.coerce.number().min(0),
        discount: z.coerce.number().min(0).default(0),
        taxRate: z.coerce.number().min(0).max(100).default(0),
      }),
    )
    .min(1),
  payments: z
    .array(z.object({ method: z.string().min(1), amount: z.coerce.number().positive(), reference: z.string().optional() }))
    .default([]),
  customData: z.any().optional(),
});

sales.post(
  '/',
  requireErpPerm('sales', 'create'),
  validate({ body: saleBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    if (req.body.idempotencyKey) {
      const existing = await req.db.sale.findUnique({ where: { idempotencyKey: req.body.idempotencyKey }, include: { items: true, payments: true } });
      if (existing) return res.status(200).json(existing);
    }

    const wh = await req.db.warehouse.findUnique({ where: { id: req.body.warehouseId } });
    if (!wh || wh.firmId !== req.body.firmId) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found');

    let subtotalP = 0;
    let taxP = 0;
    const computedItems = req.body.items.map((it) => {
      const lineBaseP = Math.round(Number(it.quantity) * toPaise(it.price)) - toPaise(it.discount);
      const lineTaxP = Math.round((lineBaseP * Number(it.taxRate)) / 100);
      subtotalP += lineBaseP;
      taxP += lineTaxP;
      return {
        productId: it.productId,
        quantity: it.quantity,
        price: it.price,
        discount: it.discount,
        taxRate: it.taxRate,
        taxAmount: fromPaise(lineTaxP),
        total: fromPaise(lineBaseP + lineTaxP),
      };
    });

    const billDiscountP = toPaise(req.body.discount);
    const exactTotalP = Math.max(0, subtotalP + taxP - billDiscountP);
    const roundedTotalP = Math.round(exactTotalP / 100) * 100;
    const roundOffP = roundedTotalP - exactTotalP;
    const paidP = req.body.payments.reduce((s, p) => s + toPaise(p.amount), 0);

    const deductsStock = ['RETAIL', 'WHOLESALE', 'POS', 'DELIVERY_CHALLAN'].includes(req.body.type);

    const sale = await req.db.$transaction(async (tx) => {
      let resolvedCustomerId = req.body.customerId ?? null;
      if (!resolvedCustomerId && req.body.walkinCustomer?.name) {
        const wName = req.body.walkinCustomer.name.trim();
        const wMobile = req.body.walkinCustomer.mobile?.trim() || null;
        const existingCust = wMobile
          ? await tx.customer.findFirst({ where: { firmId: req.body.firmId, mobile: wMobile } })
          : await tx.customer.findFirst({ where: { firmId: req.body.firmId, name: { equals: wName, mode: 'insensitive' } } });
        const cust =
          existingCust ||
          (await tx.customer.create({
            data: { firmId: req.body.firmId, name: wName, mobile: wMobile },
          }));
        resolvedCustomerId = cust.id;
      }

      const invoiceNo = await nextInvoiceNumber(tx, req.body.firmId, req.body.branchId || wh.branchId, req.body.type);
      const created = await tx.sale.create({
        data: {
          firmId: req.body.firmId,
          branchId: req.body.branchId ?? wh.branchId,
          warehouseId: wh.id,
          customerId: resolvedCustomerId,
          type: req.body.type,
          invoiceNo,
          status: 'CONFIRMED',
          subtotal: fromPaise(subtotalP),
          discount: fromPaise(billDiscountP),
          tax: fromPaise(taxP),
          roundOff: fromPaise(roundOffP),
          total: fromPaise(roundedTotalP),
          paid: fromPaise(paidP),
          idempotencyKey: req.body.idempotencyKey ?? null,
          createdBy: req.erpUser.id,
          items: { create: computedItems },
          payments: { create: req.body.payments },
        },
        include: { items: { include: { product: { select: { name: true, sku: true, hsn: true } } } }, payments: true, customer: true },
      });

      if (deductsStock) {
        for (const it of computedItems) {
          const bal = await tx.stockBalance.findUnique({
            where: { warehouseId_productId: { warehouseId: wh.id, productId: it.productId } },
            include: { product: { select: { name: true, unit: { select: { symbol: true } } } } },
          });
          const available = Number(bal?.quantity ?? 0);
          if (available < Number(it.quantity)) {
            const prod =
              bal?.product ||
              (await tx.product.findUnique({
                where: { id: it.productId },
                select: { name: true, unit: { select: { symbol: true } } },
              }));
            const u = prod?.unit?.symbol ? ` ${prod.unit.symbol}` : '';
            throw new AppError(
              400,
              ERROR_CODES.VALIDATION,
              `Insufficient stock for "${prod?.name || 'Product'}": available ${available}${u}, requested ${it.quantity}${u}`,
            );
          }
          await tx.stockBalance.update({
            where: { warehouseId_productId: { warehouseId: wh.id, productId: it.productId } },
            data: { quantity: { decrement: it.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              firmId: req.body.firmId,
              branchId: wh.branchId,
              warehouseId: wh.id,
              productId: it.productId,
              type: 'SALE',
              quantity: -it.quantity,
              refType: 'SALE',
              refId: created.id,
              createdBy: req.erpUser.id,
            },
          });
        }
      }
      if (req.body.customData) {
        await tx.industrySetting.create({
          data: { firmId: req.body.firmId, key: `meta_SALE_${created.id}`, value: req.body.customData },
        });
      }
      return created;
    });

    await logErpActivity(req, 'sale.create', 'sale', sale.id, sale.firmId);
    res.status(201).json(sale);
  }),
);

sales.post(
  '/:id/payments',
  requireErpPerm('sales', 'edit'),
  validate({ params: idParam, body: z.object({ method: z.string().min(1), amount: z.coerce.number().positive(), reference: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const s = await req.db.sale.findUnique({ where: { id: req.params.id } });
    if (!s) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Sale not found');
    assertFirmAccess(req, s.firmId);
    if (s.status === 'CANCELLED') throw new AppError(400, ERROR_CODES.VALIDATION, 'Cannot record payment on cancelled invoice');
    const updated = await req.db.$transaction(async (tx) => {
      await tx.salePayment.create({ data: { saleId: s.id, ...req.body } });
      return tx.sale.update({ where: { id: s.id }, data: { paid: { increment: req.body.amount } }, include: { payments: true } });
    });
    res.json(updated);
  }),
);

sales.post(
  '/:id/cancel',
  requireErpPerm('sales', 'cancel'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const s = await req.db.sale.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!s) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Sale not found');
    assertFirmAccess(req, s.firmId);
    if (s.status === 'CANCELLED') throw new AppError(400, ERROR_CODES.VALIDATION, 'Invoice already cancelled');

    const deductsStock = ['RETAIL', 'WHOLESALE', 'POS', 'DELIVERY_CHALLAN'].includes(s.type);
    const cancelled = await req.db.$transaction(async (tx) => {
      if (deductsStock) {
        for (const it of s.items) {
          await tx.stockBalance.update({
            where: { warehouseId_productId: { warehouseId: s.warehouseId, productId: it.productId } },
            data: { quantity: { increment: it.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              firmId: s.firmId,
              branchId: s.branchId,
              warehouseId: s.warehouseId,
              productId: it.productId,
              type: 'SALE_RETURN',
              quantity: it.quantity,
              refType: 'SALE_CANCEL',
              refId: s.id,
              createdBy: req.erpUser.id,
            },
          });
        }
      }
      return tx.sale.update({ where: { id: s.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    });
    await logErpActivity(req, 'sale.cancel', 'sale', s.id, s.firmId);
    res.json(cancelled);
  }),
);

sales.post(
  '/:id/return',
  requireErpPerm('sales', 'create'),
  validate({
    params: idParam,
    body: z.object({
      reason: z.string().optional(),
      items: z.array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().positive(), amount: z.coerce.number().min(0) })).min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const s = await req.db.sale.findUnique({ where: { id: req.params.id } });
    if (!s) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Sale not found');
    assertFirmAccess(req, s.firmId);

    const total = fromPaise(req.body.items.reduce((acc, i) => acc + toPaise(i.amount), 0));
    const ret = await req.db.$transaction(async (tx) => {
      const r = await tx.salesReturn.create({
        data: { firmId: s.firmId, saleId: s.id, total, reason: req.body.reason, items: { create: req.body.items } },
        include: { items: true },
      });
      for (const it of req.body.items) {
        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: s.warehouseId, productId: it.productId } },
          update: { quantity: { increment: it.quantity } },
          create: { firmId: s.firmId, branchId: s.branchId, warehouseId: s.warehouseId, productId: it.productId, quantity: it.quantity },
        });
        await tx.stockMovement.create({
          data: {
            firmId: s.firmId,
            branchId: s.branchId,
            warehouseId: s.warehouseId,
            productId: it.productId,
            type: 'SALE_RETURN',
            quantity: it.quantity,
            refType: 'SALES_RETURN',
            refId: r.id,
            createdBy: req.erpUser.id,
          },
        });
      }
      return r;
    });
    res.status(201).json(ret);
  }),
);

// ---------------------------------------------------------- invoice templates
export const invoiceTemplates = Router();

const templateConfigSchema = z.object({
  paperSize: z.enum(['A4', 'A5', 'THERMAL_80MM', 'THERMAL_58MM']).default('A4'),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  fontSize: z.coerce.number().min(8).max(20).default(12),
  accentColor: z.string().max(20).default('#1e293b'),
  margins: z
    .object({
      top: z.coerce.number().min(0).max(50).default(10),
      right: z.coerce.number().min(0).max(50).default(10),
      bottom: z.coerce.number().min(0).max(50).default(10),
      left: z.coerce.number().min(0).max(50).default(10),
    })
    .default({ top: 10, right: 10, bottom: 10, left: 10 }),
  logoUrl: z.string().max(500000).optional().default(''),
  signatureUrl: z.string().max(500000).optional().default(''),
  stampUrl: z.string().max(500000).optional().default(''),
  headerBlocks: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(['LOGO', 'FIRM_NAME', 'FIRM_ADDRESS', 'FIRM_GST_PAN', 'FIRM_CONTACT', 'INVOICE_META', 'PARTY_DETAILS']),
        label: z.string(),
        align: z.enum(['left', 'center', 'right']).default('left'),
        visible: z.boolean().default(true),
      }),
    )
    .default([]),
  columns: z
    .array(
      z.object({
        key: z.enum(['index', 'itemName', 'sku', 'hsn', 'qty', 'rate', 'discount', 'taxRate', 'taxAmount', 'total']),
        label: z.string(),
        widthPct: z.coerce.number().min(4).max(60).default(15),
        align: z.enum(['left', 'center', 'right']).default('left'),
        visible: z.boolean().default(true),
      }),
    )
    .default([]),
  showLogo: z.boolean().default(true),
  showGstin: z.boolean().default(true),
  showHsn: z.boolean().default(true),
  showTaxBreakup: z.boolean().default(true),
  showRoundOff: z.boolean().default(true),
  showPaymentDetails: z.boolean().default(true),
  showSignature: z.boolean().default(true),
  showStamp: z.boolean().default(false),
  headerText: z.string().max(300).default(''),
  footerText: z.string().max(300).default('Thank you for your business!'),
  terms: z.string().max(2000).default(''),
});

const DOC_TYPES = ['RETAIL', 'WHOLESALE', 'POS', 'PURCHASE', 'ESTIMATE', 'QUOTATION', 'DELIVERY_CHALLAN', 'SALES_RETURN', 'CREDIT_NOTE', 'DEBIT_NOTE'];

invoiceTemplates.get(
  '/',
  requireErpPerm('invoice_templates', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional(), docType: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(
      await req.db.invoiceTemplate.findMany({
        where: { ...firmScope(req, req.query.firmId), ...(req.query.docType ? { docType: req.query.docType } : {}) },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      }),
    );
  }),
);

invoiceTemplates.post(
  '/',
  requireErpPerm('invoice_templates', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      docType: z.enum(DOC_TYPES),
      name: z.string().trim().min(1).max(80),
      isDefault: z.boolean().default(false),
      config: templateConfigSchema,
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const existingCount = await req.db.invoiceTemplate.count({ where: { firmId: req.body.firmId, docType: req.body.docType } });
    const makeDefault = req.body.isDefault || existingCount === 0;
    if (makeDefault) {
      await req.db.invoiceTemplate.updateMany({ where: { firmId: req.body.firmId, docType: req.body.docType }, data: { isDefault: false } });
    }
    const cfg = { ...req.body.config };
    if (cfg.logoUrl) cfg.logoUrl = await storeImage(cfg.logoUrl, `tenants/${req.tenant.id}/invoices`);
    if (cfg.signatureUrl) cfg.signatureUrl = await storeImage(cfg.signatureUrl, `tenants/${req.tenant.id}/invoices`);
    res.status(201).json(await req.db.invoiceTemplate.create({ data: { ...req.body, config: cfg, isDefault: makeDefault } }));
  }),
);

invoiceTemplates.put(
  '/:id',
  requireErpPerm('invoice_templates', 'edit'),
  validate({
    params: idParam,
    body: z.object({
      name: z.string().trim().min(1).max(80).optional(),
      isDefault: z.boolean().optional(),
      config: templateConfigSchema.optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.invoiceTemplate.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Template not found');
    assertFirmAccess(req, existing.firmId);
    if (req.body.isDefault) {
      await req.db.invoiceTemplate.updateMany({ where: { firmId: existing.firmId, docType: existing.docType }, data: { isDefault: false } });
    }
    const data = { ...req.body };
    if (data.config) {
      const cfg = { ...data.config };
      if (cfg.logoUrl) cfg.logoUrl = await storeImage(cfg.logoUrl, `tenants/${req.tenant.id}/invoices`);
      if (cfg.signatureUrl) cfg.signatureUrl = await storeImage(cfg.signatureUrl, `tenants/${req.tenant.id}/invoices`);
      data.config = cfg;
    }
    res.json(await req.db.invoiceTemplate.update({ where: { id: existing.id }, data }));
  }),
);

invoiceTemplates.patch(
  '/:id/default',
  requireErpPerm('invoice_templates', 'edit'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.invoiceTemplate.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Template not found');
    assertFirmAccess(req, existing.firmId);
    await req.db.$transaction([
      req.db.invoiceTemplate.updateMany({ where: { firmId: existing.firmId, docType: existing.docType }, data: { isDefault: false } }),
      req.db.invoiceTemplate.update({ where: { id: existing.id }, data: { isDefault: true } }),
    ]);
    res.json({ ok: true });
  }),
);

invoiceTemplates.delete(
  '/:id',
  requireErpPerm('invoice_templates', 'delete'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.invoiceTemplate.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Template not found');
    assertFirmAccess(req, existing.firmId);
    await req.db.invoiceTemplate.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  }),
);
