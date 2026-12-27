import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { idParam, listQuery } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, firmScope, logErpActivity } from '../../middleware/tenantAuth.js';

const toPaise = (n) => Math.round(Number(n) * 100);
const fromPaise = (p) => Number((p / 100).toFixed(2));

export const purchases = Router();

purchases.get(
  '/',
  requireErpPerm('purchases', 'view'),
  validate({ query: listQuery.extend({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...firmScope(req, req.query.firmId),
      ...(req.query.search ? { billNo: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      req.db.purchase.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: { supplier: { select: { id: true, name: true } }, items: { include: { product: { select: { name: true, sku: true } } } }, payments: true },
      }),
      req.db.purchase.count({ where }),
    ]);
    res.json(
      paged(
        items.map((x) => ({ ...x, subtotal: Number(x.subtotal), tax: Number(x.tax), total: Number(x.total), paid: Number(x.paid) })),
        total,
        p,
      ),
    );
  }),
);

purchases.post(
  '/',
  requireErpPerm('purchases', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      branchId: z.string().uuid().nullable().optional(),
      warehouseId: z.string().uuid(),
      supplierId: z.string().uuid(),
      billNo: z.string().trim().min(1).max(60),
      items: z
        .array(
          z.object({
            productId: z.string().uuid(),
            quantity: z.coerce.number().positive(),
            price: z.coerce.number().min(0),
            taxRate: z.coerce.number().min(0).max(100).default(0),
          }),
        )
        .min(1),
      payments: z.array(z.object({ method: z.string().min(1), amount: z.coerce.number().positive() })).default([]),
      customValues: z.record(z.string(), z.any()).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const wh = await req.db.warehouse.findUnique({ where: { id: req.body.warehouseId } });
    if (!wh || wh.firmId !== req.body.firmId) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found');

    let subtotalP = 0;
    let taxP = 0;
    const items = req.body.items.map((it) => {
      const baseP = Math.round(Number(it.quantity) * toPaise(it.price));
      const tP = Math.round((baseP * Number(it.taxRate)) / 100);
      subtotalP += baseP;
      taxP += tP;
      return {
        productId: it.productId,
        quantity: it.quantity,
        price: it.price,
        taxRate: it.taxRate,
        total: fromPaise(baseP + tP),
      };
    });
    const totalP = subtotalP + taxP;
    const paidP = req.body.payments.reduce((s, p) => s + toPaise(p.amount), 0);

    const purchase = await req.db.$transaction(async (tx) => {
      const created = await tx.purchase.create({
        data: {
          firmId: req.body.firmId,
          branchId: req.body.branchId ?? wh.branchId,
          warehouseId: wh.id,
          supplierId: req.body.supplierId,
          billNo: req.body.billNo,
          status: 'CONFIRMED',
          subtotal: fromPaise(subtotalP),
          tax: fromPaise(taxP),
          total: fromPaise(totalP),
          paid: fromPaise(paidP),
          createdBy: req.erpUser.id,
          items: { create: items },
          payments: { create: req.body.payments },
        },
        include: { items: true, payments: true, supplier: true },
      });
      if (req.body.customValues && typeof req.body.customValues === 'object') {
        const entries = Object.entries(req.body.customValues).filter(([, v]) => v !== '' && v !== null && v !== undefined);
        if (entries.length) {
          await tx.customFieldValue.createMany({
            data: entries.map(([customFieldId, value]) => ({ customFieldId, entityId: created.id, value: String(value) })),
          });
        }
      }
      for (const it of items) {
        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: wh.id, productId: it.productId } },
          update: { quantity: { increment: it.quantity } },
          create: { firmId: req.body.firmId, branchId: wh.branchId, warehouseId: wh.id, productId: it.productId, quantity: it.quantity },
        });
        await tx.stockMovement.create({
          data: {
            firmId: req.body.firmId,
            branchId: wh.branchId,
            warehouseId: wh.id,
            productId: it.productId,
            type: 'PURCHASE',
            quantity: it.quantity,
            unitCost: it.price,
            refType: 'PURCHASE',
            refId: created.id,
            createdBy: req.erpUser.id,
          },
        });
      }
      return created;
    });

    await logErpActivity(req, 'purchase.create', 'purchase', purchase.id, purchase.firmId);
    res.status(201).json(purchase);
  }),
);

purchases.post(
  '/:id/payments',
  requireErpPerm('purchases', 'edit'),
  validate({ params: idParam, body: z.object({ method: z.string().min(1), amount: z.coerce.number().positive() }) }),
  asyncHandler(async (req, res) => {
    const p = await req.db.purchase.findUnique({ where: { id: req.params.id } });
    if (!p) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Purchase not found');
    assertFirmAccess(req, p.firmId);
    const updated = await req.db.$transaction(async (tx) => {
      await tx.purchasePayment.create({ data: { purchaseId: p.id, ...req.body } });
      return tx.purchase.update({ where: { id: p.id }, data: { paid: { increment: req.body.amount } }, include: { payments: true } });
    });
    res.json(updated);
  }),
);
