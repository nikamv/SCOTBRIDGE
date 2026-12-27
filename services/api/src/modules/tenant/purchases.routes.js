import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { idParam, listQuery } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, firmScope, logErpActivity } from '../../middleware/tenantAuth.js';

const toPaise = (n) => Math.round(Number(n) * 100);
const fromPaise = (p) => Number((p / 100).toFixed(2));

async function nextPurchaseNumber(tx, firmId, branchId) {
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const fy = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  const seq = await tx.numberSequence.upsert({
    where: { firmId_branchId_docType_fy: { firmId, branchId: branchId || '', docType: 'PURCHASE', fy } },
    update: { next: { increment: 1 } },
    create: { firmId, branchId: branchId || '', docType: 'PURCHASE', fy, prefix: 'PUR', next: 2 },
  });
  return `${seq.prefix}-${fy}-${String(seq.next - 1).padStart(5, '0')}`;
}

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
        include: { supplier: { select: { id: true, name: true, mobile: true, gstin: true, address: true } }, items: { include: { product: { select: { name: true, sku: true, hsn: true, unit: { select: { symbol: true } } } } } }, payments: true },
      }),
      req.db.purchase.count({ where }),
    ]);
    const metaRows = items.length
      ? await req.db.industrySetting.findMany({ where: { key: { in: items.map((x) => `meta_PURCHASE_${x.id}`) } } })
      : [];
    const metaMap = new Map(metaRows.map((m) => [m.key, m.value]));
    res.json(
      paged(
        items.map((x) => ({
          ...x,
          subtotal: Number(x.subtotal),
          tax: Number(x.tax),
          total: Number(x.total),
          paid: Number(x.paid),
          customData: metaMap.get(`meta_PURCHASE_${x.id}`) || null,
        })),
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
      billNo: z.string().trim().max(60).optional(),
      items: z
        .array(
          z
            .object({
              productId: z.string().uuid().optional(),
              productName: z.string().trim().min(1).max(160).optional(),
              categoryName: z.string().trim().max(80).nullable().optional(),
              brandName: z.string().trim().max(80).nullable().optional(),
              retailPrice: z.coerce.number().min(0).optional(),
              minStock: z.coerce.number().min(0).default(5),
              quantity: z.coerce.number().positive(),
              price: z.coerce.number().min(0),
              taxRate: z.coerce.number().min(0).max(100).default(0),
            })
            .refine((it) => Boolean(it.productId || it.productName), {
              message: 'Select a product or enter a new product name',
            }),
        )
        .min(1),
      payments: z.array(z.object({ method: z.string().min(1), amount: z.coerce.number().positive() })).default([]),
      customValues: z.record(z.string(), z.any()).optional(),
      customData: z.any().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const [wh, supplier] = await Promise.all([
      req.db.warehouse.findUnique({ where: { id: req.body.warehouseId } }),
      req.db.supplier.findUnique({ where: { id: req.body.supplierId } }),
    ]);
    if (!wh || wh.firmId !== req.body.firmId) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found for this firm');
    if (!supplier || supplier.firmId !== req.body.firmId) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Supplier not found for this firm');

    let subtotalP = 0;
    let taxP = 0;
    const rawItems = req.body.items.map((it) => {
      const baseP = Math.round(Number(it.quantity) * toPaise(it.price));
      const tP = Math.round((baseP * Number(it.taxRate)) / 100);
      subtotalP += baseP;
      taxP += tP;
      return { ...it, total: fromPaise(baseP + tP) };
    });
    const totalP = subtotalP + taxP;
    const paidP = req.body.payments.reduce((s, p) => s + toPaise(p.amount), 0);
    if (paidP > totalP) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Paid amount cannot exceed total bill amount');
    }

    const purchase = await req.db.$transaction(async (tx) => {
      const resolvedItems = [];
      let prodCount = await tx.product.count();
      const maxProducts = req.tenant.limits?.maxProducts ?? 1000;

      for (const it of rawItems) {
        let productId = it.productId;
        if (productId) {
          const existing = await tx.product.findUnique({ where: { id: productId } });
          if (!existing || existing.firmId !== req.body.firmId) {
            throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Selected product does not belong to this firm');
          }
          if (Number(it.price) > 0) {
            await tx.product.update({ where: { id: productId }, data: { purchasePrice: it.price } });
          }
        } else {
          const name = it.productName.trim();
          const byName = await tx.product.findFirst({
            where: { firmId: req.body.firmId, name: { equals: name, mode: 'insensitive' } },
          });
          if (byName) {
            productId = byName.id;
            if (Number(it.price) > 0) {
              await tx.product.update({ where: { id: productId }, data: { purchasePrice: it.price } });
            }
          } else {
            if (prodCount >= maxProducts) {
              throw new AppError(403, ERROR_CODES.FORBIDDEN, `Product limit (${maxProducts}) reached`);
            }
            let categoryId = null;
            if (it.categoryName?.trim()) {
              const exCat = await tx.category.findFirst({
                where: { firmId: req.body.firmId, name: { equals: it.categoryName.trim(), mode: 'insensitive' } },
              });
              const cat = exCat || (await tx.category.create({ data: { firmId: req.body.firmId, name: it.categoryName.trim() } }));
              categoryId = cat.id;
            }
            let brandId = null;
            if (it.brandName?.trim()) {
              const exBrand = await tx.brand.findFirst({
                where: { firmId: req.body.firmId, name: { equals: it.brandName.trim(), mode: 'insensitive' } },
              });
              const br = exBrand || (await tx.brand.create({ data: { firmId: req.body.firmId, name: it.brandName.trim() } }));
              brandId = br.id;
            }
            const sku = `SKU-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
            const createdProd = await tx.product.create({
              data: {
                firmId: req.body.firmId,
                name,
                sku,
                categoryId,
                brandId,
                purchasePrice: it.price,
                retailPrice: it.retailPrice ?? it.price,
                taxRate: it.taxRate,
                minStock: it.minStock ?? 5,
              },
            });
            productId = createdProd.id;
            prodCount += 1;
          }
        }
        resolvedItems.push({
          productId,
          quantity: it.quantity,
          price: it.price,
          taxRate: it.taxRate,
          total: it.total,
        });
      }

      const branchId = req.body.branchId ?? wh.branchId;
      const billNo = req.body.billNo?.trim() || (await nextPurchaseNumber(tx, req.body.firmId, branchId));
      const created = await tx.purchase.create({
        data: {
          firmId: req.body.firmId,
          branchId,
          warehouseId: wh.id,
          supplierId: req.body.supplierId,
          billNo,
          status: 'CONFIRMED',
          subtotal: fromPaise(subtotalP),
          tax: fromPaise(taxP),
          total: fromPaise(totalP),
          paid: fromPaise(paidP),
          createdBy: req.erpUser.id,
          items: { create: resolvedItems },
          payments: { create: req.body.payments },
        },
        include: { items: { include: { product: { select: { name: true, sku: true, hsn: true, unit: { select: { symbol: true } } } } } }, payments: true, supplier: true },
      });
      if (req.body.customData) {
        await tx.industrySetting.create({
          data: { firmId: req.body.firmId, key: `meta_PURCHASE_${created.id}`, value: req.body.customData },
        });
      }
      if (req.body.customValues && typeof req.body.customValues === 'object') {
        const entries = Object.entries(req.body.customValues).filter(([, v]) => v !== '' && v !== null && v !== undefined);
        if (entries.length) {
          await tx.customFieldValue.createMany({
            data: entries.map(([customFieldId, value]) => ({ customFieldId, entityId: created.id, value: String(value) })),
          });
        }
      }
      for (const it of resolvedItems) {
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
