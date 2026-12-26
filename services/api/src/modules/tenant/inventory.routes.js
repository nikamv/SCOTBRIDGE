import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate } from '../../lib/http.js';
import { idParam } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, logErpActivity } from '../../middleware/tenantAuth.js';

// ------------------------------------------------------------------ inventory
export const inventory = Router();

inventory.get(
  '/',
  requireErpPerm('inventory', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid(), warehouseId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.query.firmId);
    const rows = await req.db.stockBalance.findMany({
      where: { firmId: req.query.firmId, ...(req.query.warehouseId ? { warehouseId: req.query.warehouseId } : {}) },
      include: {
        product: { select: { id: true, name: true, sku: true, barcode: true, purchasePrice: true, retailPrice: true, minStock: true } },
        warehouse: { select: { id: true, name: true } },
      },
      orderBy: { product: { name: 'asc' } },
    });
    res.json(
      rows.map((r) => ({
        id: r.id,
        productId: r.productId,
        warehouseId: r.warehouseId,
        warehouse: r.warehouse.name,
        productName: r.product.name,
        sku: r.product.sku,
        barcode: r.product.barcode,
        quantity: Number(r.quantity),
        reserved: Number(r.reserved),
        minStock: Number(r.product.minStock),
        value: Number((Number(r.quantity) * Number(r.product.purchasePrice)).toFixed(2)),
      })),
    );
  }),
);

inventory.get(
  '/movements',
  requireErpPerm('inventory', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid(), productId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.query.firmId);
    const rows = await req.db.stockMovement.findMany({
      where: { firmId: req.query.firmId, ...(req.query.productId ? { productId: req.query.productId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json(rows.map((m) => ({ ...m, quantity: Number(m.quantity), unitCost: m.unitCost ? Number(m.unitCost) : null })));
  }),
);

inventory.post(
  '/adjust',
  requireErpPerm('inventory', 'edit'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      warehouseId: z.string().uuid(),
      reason: z.string().max(300).optional(),
      items: z.array(z.object({ productId: z.string().uuid(), difference: z.coerce.number().refine((n) => n !== 0) })).min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const wh = await req.db.warehouse.findUnique({ where: { id: req.body.warehouseId } });
    if (!wh || wh.firmId !== req.body.firmId) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found');

    const adj = await req.db.$transaction(async (tx) => {
      const a = await tx.stockAdjustment.create({
        data: {
          firmId: req.body.firmId,
          warehouseId: wh.id,
          reason: req.body.reason,
          createdBy: req.erpUser.id,
          items: { create: req.body.items },
        },
        include: { items: true },
      });
      for (const it of req.body.items) {
        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: wh.id, productId: it.productId } },
          update: { quantity: { increment: it.difference } },
          create: { firmId: req.body.firmId, branchId: wh.branchId, warehouseId: wh.id, productId: it.productId, quantity: it.difference },
        });
        await tx.stockMovement.create({
          data: {
            firmId: req.body.firmId,
            branchId: wh.branchId,
            warehouseId: wh.id,
            productId: it.productId,
            type: 'ADJUSTMENT',
            quantity: it.difference,
            refType: 'STOCK_ADJUSTMENT',
            refId: a.id,
            createdBy: req.erpUser.id,
          },
        });
      }
      return a;
    });
    await logErpActivity(req, 'inventory.adjust', 'stock_adjustment', adj.id, req.body.firmId);
    res.status(201).json(adj);
  }),
);

// ------------------------------------------------------------ stock transfers
export const stockTransfers = Router();

stockTransfers.get(
  '/',
  requireErpPerm('stock_transfers', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.query.firmId);
    res.json(
      await req.db.stockTransfer.findMany({
        where: { firmId: req.query.firmId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }),
);

stockTransfers.post(
  '/',
  requireErpPerm('stock_transfers', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      fromWarehouseId: z.string().uuid(),
      toWarehouseId: z.string().uuid(),
      items: z.array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().positive() })).min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    if (req.body.fromWarehouseId === req.body.toWarehouseId) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Source and destination warehouse must differ');
    }
    const [fromWh, toWh] = await Promise.all([
      req.db.warehouse.findUnique({ where: { id: req.body.fromWarehouseId } }),
      req.db.warehouse.findUnique({ where: { id: req.body.toWarehouseId } }),
    ]);
    if (!fromWh || !toWh || fromWh.firmId !== req.body.firmId || toWh.firmId !== req.body.firmId) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found in firm');
    }

    const tr = await req.db.$transaction(async (tx) => {
      const t = await tx.stockTransfer.create({
        data: {
          firmId: req.body.firmId,
          fromWarehouseId: fromWh.id,
          toWarehouseId: toWh.id,
          createdBy: req.erpUser.id,
          items: { create: req.body.items },
        },
        include: { items: true },
      });
      for (const it of req.body.items) {
        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: fromWh.id, productId: it.productId } },
          update: { quantity: { decrement: it.quantity } },
          create: { firmId: req.body.firmId, branchId: fromWh.branchId, warehouseId: fromWh.id, productId: it.productId, quantity: -it.quantity },
        });
        await tx.stockBalance.upsert({
          where: { warehouseId_productId: { warehouseId: toWh.id, productId: it.productId } },
          update: { quantity: { increment: it.quantity } },
          create: { firmId: req.body.firmId, branchId: toWh.branchId, warehouseId: toWh.id, productId: it.productId, quantity: it.quantity },
        });
        await tx.stockMovement.createMany({
          data: [
            { firmId: req.body.firmId, branchId: fromWh.branchId, warehouseId: fromWh.id, productId: it.productId, type: 'TRANSFER_OUT', quantity: -it.quantity, refType: 'TRANSFER', refId: t.id, createdBy: req.erpUser.id },
            { firmId: req.body.firmId, branchId: toWh.branchId, warehouseId: toWh.id, productId: it.productId, type: 'TRANSFER_IN', quantity: it.quantity, refType: 'TRANSFER', refId: t.id, createdBy: req.erpUser.id },
          ],
        });
      }
      return t;
    });
    await logErpActivity(req, 'stock.transfer', 'stock_transfer', tr.id, req.body.firmId);
    res.status(201).json(tr);
  }),
);

// ---------------------------------------------------------------- stock tally
export const stockTally = Router();

stockTally.get(
  '/',
  requireErpPerm('stock_tally', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.query.firmId);
    const sessions = await req.db.stockCountSession.findMany({
      where: { firmId: req.query.firmId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(sessions);
  }),
);

stockTally.post(
  '/',
  requireErpPerm('stock_tally', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      branchId: z.string().uuid().nullable().optional(),
      warehouseId: z.string().uuid(),
      remarks: z.string().max(400).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const products = await req.db.product.findMany({
      where: { firmId: req.body.firmId, isActive: true },
      include: { stock: { where: { warehouseId: req.body.warehouseId } } },
    });
    const session = await req.db.stockCountSession.create({
      data: {
        firmId: req.body.firmId,
        branchId: req.body.branchId ?? null,
        warehouseId: req.body.warehouseId,
        remarks: req.body.remarks,
        createdBy: req.erpUser.id,
        items: {
          create: products.map((p) => ({
            productId: p.id,
            systemQty: p.stock[0]?.quantity ?? 0,
          })),
        },
      },
      include: { items: true },
    });
    res.status(201).json(session);
  }),
);

stockTally.put(
  '/:id/items',
  requireErpPerm('stock_tally', 'edit'),
  validate({
    params: idParam,
    body: z.object({
      items: z.array(z.object({ productId: z.string().uuid(), physicalQty: z.coerce.number().min(0), remarks: z.string().optional() })),
      submit: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const s = await req.db.stockCountSession.findUnique({ where: { id: req.params.id } });
    if (!s) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tally session not found');
    assertFirmAccess(req, s.firmId);
    if (s.status !== 'DRAFT') throw new AppError(400, ERROR_CODES.VALIDATION, 'Only DRAFT tally can be edited');

    for (const it of req.body.items) {
      await req.db.stockCountItem.update({
        where: { sessionId_productId: { sessionId: s.id, productId: it.productId } },
        data: { physicalQty: it.physicalQty, remarks: it.remarks },
      });
    }
    const updated = await req.db.stockCountSession.update({
      where: { id: s.id },
      data: req.body.submit ? { status: 'SUBMITTED' } : {},
      include: { items: true },
    });
    res.json(updated);
  }),
);

stockTally.post(
  '/:id/approve',
  requireErpPerm('stock_tally', 'approve'),
  validate({ params: idParam, body: z.object({ approve: z.boolean().default(true) }) }),
  asyncHandler(async (req, res) => {
    const s = await req.db.stockCountSession.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!s) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tally session not found');
    assertFirmAccess(req, s.firmId);
    if (s.status !== 'SUBMITTED' && s.status !== 'DRAFT') {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Session already finalized');
    }

    if (!req.body.approve) {
      const rej = await req.db.stockCountSession.update({ where: { id: s.id }, data: { status: 'REJECTED', approvedBy: req.erpUser.id } });
      return res.json(rej);
    }

    const wh = await req.db.warehouse.findUnique({ where: { id: s.warehouseId } });
    const result = await req.db.$transaction(async (tx) => {
      const diffs = s.items
        .filter((i) => i.physicalQty !== null)
        .map((i) => ({ productId: i.productId, diff: Number(i.physicalQty) - Number(i.systemQty) }))
        .filter((d) => d.diff !== 0);

      if (diffs.length) {
        const adj = await tx.stockAdjustment.create({
          data: {
            firmId: s.firmId,
            warehouseId: s.warehouseId,
            reason: 'Stock Tally Approval',
            sourceTallyId: s.id,
            createdBy: req.erpUser.id,
            items: { create: diffs.map((d) => ({ productId: d.productId, difference: d.diff })) },
          },
        });
        for (const d of diffs) {
          await tx.stockBalance.upsert({
            where: { warehouseId_productId: { warehouseId: s.warehouseId, productId: d.productId } },
            update: { quantity: { increment: d.diff } },
            create: { firmId: s.firmId, branchId: wh?.branchId ?? null, warehouseId: s.warehouseId, productId: d.productId, quantity: d.diff },
          });
          await tx.stockMovement.create({
            data: {
              firmId: s.firmId,
              branchId: wh?.branchId ?? null,
              warehouseId: s.warehouseId,
              productId: d.productId,
              type: 'ADJUSTMENT',
              quantity: d.diff,
              refType: 'STOCK_TALLY',
              refId: adj.id,
              createdBy: req.erpUser.id,
            },
          });
        }
      }

      return tx.stockCountSession.update({
        where: { id: s.id },
        data: { status: 'APPROVED', approvedBy: req.erpUser.id },
        include: { items: true },
      });
    });

    await logErpActivity(req, 'stock_tally.approve', 'stock_count_session', s.id, s.firmId);
    res.json(result);
  }),
);
