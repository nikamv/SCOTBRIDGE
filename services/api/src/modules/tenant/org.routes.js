import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES, PERMISSION_ACTIONS, TENANT_MODULES } from '@scotbridge/shared';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { storeImage } from '../../lib/s3.js';
import { hashPassword } from '../../lib/password.js';
import { idParam, listQuery, mobileSchema, passwordSchema } from '../../lib/schemas.js';
import {
  requireErpPerm,
  assertFirmAccess,
  logErpActivity,
} from '../../middleware/tenantAuth.js';

// ------------------------------------------------------------------ dashboard
export const dashboard = Router();

dashboard.get(
  '/',
  validate({ query: z.object({ firmId: z.string().uuid().optional(), branchId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const firmId = req.query.firmId;
    if (firmId) assertFirmAccess(req, firmId);
    const firmFilter = firmId ? { firmId } : req.erpUser.isOwner ? {} : { firmId: { in: req.erpUser.firmIds } };
    const branchFilter = req.query.branchId ? { branchId: req.query.branchId } : {};

    const [salesAgg, purchAgg, expAgg, cashAgg, bankAgg, custs, supps, stockRows, recentSales, salePayByMethod, purchPayByMethod, expByMethod, soldItems] = await Promise.all([
      req.db.sale.aggregate({
        where: { ...firmFilter, ...branchFilter, status: 'CONFIRMED' },
        _sum: { total: true, paid: true },
        _count: true,
      }),
      req.db.purchase.aggregate({
        where: { ...firmFilter, ...branchFilter, status: 'CONFIRMED' },
        _sum: { total: true, paid: true },
        _count: true,
      }),
      req.db.expense.aggregate({
        where: { ...firmFilter, ...branchFilter },
        _sum: { amount: true },
      }),
      req.db.cashAccount.aggregate({ where: firmFilter, _sum: { balance: true } }),
      req.db.bankAccount.aggregate({ where: firmFilter, _sum: { balance: true } }),
      req.db.customer.findMany({ where: firmFilter, select: { openingBalance: true } }),
      req.db.supplier.findMany({ where: firmFilter, select: { openingBalance: true } }),
      req.db.stockBalance.findMany({
        where: firmFilter,
        include: { product: { select: { id: true, name: true, sku: true, purchasePrice: true, minStock: true } } },
      }),
      req.db.sale.findMany({
        where: { ...firmFilter, ...branchFilter },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { customer: { select: { name: true } } },
      }),
      req.db.salePayment.groupBy({
        by: ['method'],
        where: { sale: { ...firmFilter, ...branchFilter, status: 'CONFIRMED' } },
        _sum: { amount: true },
      }),
      req.db.purchasePayment.groupBy({
        by: ['method'],
        where: { purchase: { ...firmFilter, ...branchFilter, status: 'CONFIRMED' } },
        _sum: { amount: true },
      }),
      req.db.expense.groupBy({
        by: ['method'],
        where: { ...firmFilter, ...branchFilter },
        _sum: { amount: true },
      }),
      req.db.saleItem.findMany({
        where: { sale: { ...firmFilter, ...branchFilter, status: 'CONFIRMED' } },
        select: { quantity: true, product: { select: { purchasePrice: true } } },
      }),
    ]);

    const totalSales = Number(salesAgg._sum.total ?? 0);
    const salesPaid = Number(salesAgg._sum.paid ?? 0);
    const totalPurchases = Number(purchAgg._sum.total ?? 0);
    const purchPaid = Number(purchAgg._sum.paid ?? 0);
    const totalExpenses = Number(expAgg._sum.amount ?? 0);

    const custOpening = custs.reduce((s, c) => s + Number(c.openingBalance), 0);
    const suppOpening = supps.reduce((s, c) => s + Number(c.openingBalance), 0);

    let stockValue = 0;
    const lowStock = [];
    for (const sb of stockRows) {
      const qty = Number(sb.quantity);
      stockValue += qty * Number(sb.product.purchasePrice);
      if (qty <= Number(sb.product.minStock)) {
        lowStock.push({ productId: sb.product.id, name: sb.product.name, sku: sb.product.sku, quantity: qty, minStock: Number(sb.product.minStock) });
      }
    }

    const roundedStockValue = Number(stockValue.toFixed(2));
    const cogs = Number(
      soldItems.reduce((s, it) => s + Number(it.quantity) * Number(it.product?.purchasePrice ?? 0), 0).toFixed(2),
    );
    const netProfit = Number((totalSales - cogs - totalExpenses).toFixed(2));
    const netCashAndBank = Number(
      (Number(cashAgg._sum.balance ?? 0) + Number(bankAgg._sum.balance ?? 0) + (salesPaid - purchPaid - totalExpenses)).toFixed(2),
    );

    const payMap = new Map();
    for (const m of ['CASH', 'UPI', 'CARD', 'BANK']) payMap.set(m, { method: m, received: 0, paid: 0, net: 0 });
    for (const r of salePayByMethod) {
      const m = (r.method || 'CASH').toUpperCase();
      const entry = payMap.get(m) || { method: m, received: 0, paid: 0, net: 0 };
      entry.received += Number(r._sum.amount ?? 0);
      payMap.set(m, entry);
    }
    for (const r of [...purchPayByMethod, ...expByMethod]) {
      const m = (r.method || 'CASH').toUpperCase();
      const entry = payMap.get(m) || { method: m, received: 0, paid: 0, net: 0 };
      entry.paid += Number(r._sum.amount ?? 0);
      payMap.set(m, entry);
    }
    const paymentBreakdown = [...payMap.values()].map((x) => ({
      method: x.method,
      received: Number(x.received.toFixed(2)),
      paid: Number(x.paid.toFixed(2)),
      net: Number((x.received - x.paid).toFixed(2)),
    }));

    res.json({
      sales: totalSales,
      salesCount: salesAgg._count,
      purchases: totalPurchases,
      purchasesCount: purchAgg._count,
      expenses: totalExpenses,
      profit: netProfit,
      cashAndBank: netCashAndBank,
      paymentBreakdown,
      customerOutstanding: Number((custOpening + totalSales - salesPaid).toFixed(2)),
      supplierOutstanding: Number((suppOpening + totalPurchases - purchPaid).toFixed(2)),
      stockValue: roundedStockValue,
      lowStockCount: lowStock.length,
      lowStock: lowStock.slice(0, 10),
      recentTransactions: recentSales.map((s) => ({
        id: s.id,
        invoiceNo: s.invoiceNo,
        type: s.type,
        customer: s.customer?.name || 'Walk-in',
        total: Number(s.total),
        status: s.status,
        createdAt: s.createdAt,
      })),
    });
  }),
);

// ---------------------------------------------------------------------- firms
export const firms = Router();

firms.get(
  '/',
  requireErpPerm('firms', 'view'),
  asyncHandler(async (req, res) => {
    const rows = await req.db.firm.findMany({
      where: req.erpUser.isOwner ? {} : { id: { in: req.erpUser.firmIds } },
      include: { _count: { select: { branches: true, warehouses: true, users: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(rows);
  }),
);

const firmBody = z.object({
  name: z.string().trim().min(2).max(120),
  gstin: z.string().max(20).nullable().optional(),
  pan: z.string().max(15).nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  email: z.union([z.string().email(), z.literal('')]).nullable().optional(),
  logoUrl: z.string().max(2_000_000).nullable().optional(),
  financialYearStart: z.coerce.number().int().min(1).max(12).default(4),
  settings: z.any().optional(),
  isActive: z.boolean().optional(),
});

firms.post(
  '/',
  requireErpPerm('firms', 'create'),
  validate({ body: firmBody }),
  asyncHandler(async (req, res) => {
    const count = await req.db.firm.count();
    const max = req.tenant.limits?.maxFirms ?? 1;
    if (count >= max) throw new AppError(403, ERROR_CODES.FORBIDDEN, `Firm limit (${max}) reached for your account`);

    const data = { ...req.body };
    if (data.logoUrl) data.logoUrl = await storeImage(data.logoUrl, `tenants/${req.tenant.id}/firms`);

    const firm = await req.db.$transaction(async (tx) => {
      const f = await tx.firm.create({ data });
      const branch = await tx.branch.create({ data: { firmId: f.id, name: 'Main Branch', code: 'MAIN' } });
      await tx.warehouse.create({ data: { firmId: f.id, branchId: branch.id, name: 'Main Warehouse' } });
      await tx.userFirm.create({ data: { userId: req.erpUser.id, firmId: f.id } });
      await tx.userBranch.create({ data: { userId: req.erpUser.id, branchId: branch.id } });
      return f;
    });
    await logErpActivity(req, 'firm.create', 'firm', firm.id, firm.id);
    res.status(201).json(firm);
  }),
);

firms.put(
  '/:id',
  requireErpPerm('firms', 'edit'),
  validate({ params: idParam, body: firmBody.partial() }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.params.id);
    const data = { ...req.body };
    if (data.logoUrl) data.logoUrl = await storeImage(data.logoUrl, `tenants/${req.tenant.id}/firms`);
    const f = await req.db.firm.update({ where: { id: req.params.id }, data });
    await logErpActivity(req, 'firm.update', 'firm', f.id, f.id);
    res.json(f);
  }),
);

// Cascade-delete a firm and all business data belonging to it.
firms.delete(
  '/:id',
  requireErpPerm('firms', 'delete'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const firmId = req.params.id;
    assertFirmAccess(req, firmId);
    const existing = await req.db.firm.findUnique({ where: { id: firmId } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Firm not found');

    await req.db.$transaction(async (tx) => {
      const [sales, returns, quotes, pos, purchases, preturns, adjs, xfers, counts, prods, branches, vouchers, prescs, medBatches, jItems, serials, emps, custs] =
        await Promise.all([
          tx.sale.findMany({ where: { firmId }, select: { id: true } }),
          tx.salesReturn.findMany({ where: { firmId }, select: { id: true } }),
          tx.quotation.findMany({ where: { firmId }, select: { id: true } }),
          tx.purchaseOrder.findMany({ where: { firmId }, select: { id: true } }),
          tx.purchase.findMany({ where: { firmId }, select: { id: true } }),
          tx.purchaseReturn.findMany({ where: { firmId }, select: { id: true } }),
          tx.stockAdjustment.findMany({ where: { firmId }, select: { id: true } }),
          tx.stockTransfer.findMany({ where: { firmId }, select: { id: true } }),
          tx.stockCountSession.findMany({ where: { firmId }, select: { id: true } }),
          tx.product.findMany({ where: { firmId }, select: { id: true } }),
          tx.branch.findMany({ where: { firmId }, select: { id: true } }),
          tx.voucher.findMany({ where: { firmId }, select: { id: true } }),
          tx.prescription.findMany({ where: { firmId }, select: { id: true } }),
          tx.medicineBatch.findMany({ where: { firmId }, select: { id: true } }),
          tx.jewelleryItem.findMany({ where: { firmId }, select: { id: true } }),
          tx.serialNumber.findMany({ where: { firmId }, select: { id: true } }),
          tx.employee.findMany({ where: { firmId }, select: { id: true } }),
          tx.customer.findMany({ where: { firmId }, select: { id: true } }),
        ]);

      const ids = (arr) => arr.map((x) => x.id);
      const saleIds = ids(sales);
      const retIds = ids(returns);
      const quoteIds = ids(quotes);
      const poIds = ids(pos);
      const purchIds = ids(purchases);
      const pretIds = ids(preturns);
      const adjIds = ids(adjs);
      const xferIds = ids(xfers);
      const countIds = ids(counts);
      const prodIds = ids(prods);
      const branchIds = ids(branches);
      const voucherIds = ids(vouchers);
      const prescIds = ids(prescs);
      const medBatchIds = ids(medBatches);
      const jItemIds = ids(jItems);
      const serialIds = ids(serials);
      const empIds = ids(emps);
      const custIds = ids(custs);

      // Sales & returns
      if (saleIds.length) {
        await tx.saleItem.deleteMany({ where: { saleId: { in: saleIds } } });
        await tx.saleTax.deleteMany({ where: { saleId: { in: saleIds } } });
        await tx.salePayment.deleteMany({ where: { saleId: { in: saleIds } } });
      }
      if (retIds.length) await tx.salesReturnItem.deleteMany({ where: { salesReturnId: { in: retIds } } });
      if (quoteIds.length) await tx.quotationItem.deleteMany({ where: { quotationId: { in: quoteIds } } });
      await tx.creditNote.deleteMany({ where: { firmId } });
      await tx.salesReturn.deleteMany({ where: { firmId } });
      await tx.quotation.deleteMany({ where: { firmId } });
      await tx.sale.deleteMany({ where: { firmId } });

      // Purchases & returns
      if (poIds.length) await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: { in: poIds } } });
      if (purchIds.length) {
        await tx.purchaseItem.deleteMany({ where: { purchaseId: { in: purchIds } } });
        await tx.purchasePayment.deleteMany({ where: { purchaseId: { in: purchIds } } });
      }
      if (pretIds.length) await tx.purchaseReturnItem.deleteMany({ where: { purchaseReturnId: { in: pretIds } } });
      await tx.debitNote.deleteMany({ where: { firmId } });
      await tx.purchaseReturn.deleteMany({ where: { firmId } });
      await tx.purchaseOrder.deleteMany({ where: { firmId } });
      await tx.purchase.deleteMany({ where: { firmId } });

      // Inventory & tally
      if (adjIds.length) await tx.stockAdjustmentItem.deleteMany({ where: { adjustmentId: { in: adjIds } } });
      if (xferIds.length) await tx.stockTransferItem.deleteMany({ where: { transferId: { in: xferIds } } });
      if (countIds.length) await tx.stockCountItem.deleteMany({ where: { sessionId: { in: countIds } } });
      await tx.stockAdjustment.deleteMany({ where: { firmId } });
      await tx.stockTransfer.deleteMany({ where: { firmId } });
      await tx.stockCountSession.deleteMany({ where: { firmId } });
      await tx.stockMovement.deleteMany({ where: { firmId } });
      await tx.stockBalance.deleteMany({ where: { firmId } });
      await tx.productBatch.deleteMany({ where: { firmId } });

      // Industry-specific
      if (prescIds.length) await tx.prescriptionItem.deleteMany({ where: { prescriptionId: { in: prescIds } } });
      await tx.prescription.deleteMany({ where: { firmId } });
      if (medBatchIds.length) await tx.medicineExpiryAlert.deleteMany({ where: { batchId: { in: medBatchIds } } });
      await tx.medicineBatch.deleteMany({ where: { firmId } });
      await tx.groceryBatch.deleteMany({ where: { firmId } });
      if (jItemIds.length) await tx.stoneDetail.deleteMany({ where: { jewelleryItemId: { in: jItemIds } } });
      await tx.jewelleryItem.deleteMany({ where: { firmId } });
      await tx.jobWork.deleteMany({ where: { firmId } });
      await tx.oldGoldExchange.deleteMany({ where: { firmId } });
      await tx.cuttingTransaction.deleteMany({ where: { firmId } });
      if (serialIds.length) await tx.warrantyRecord.deleteMany({ where: { serialNumberId: { in: serialIds } } });
      await tx.serviceRecord.deleteMany({ where: { firmId } });
      await tx.serialNumber.deleteMany({ where: { firmId } });

      // Products & catalog
      if (prodIds.length) {
        await tx.productVariant.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.productPrice.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.productTaxRate.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.productImage.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.apparelVariant.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.footwearVariant.deleteMany({ where: { productId: { in: prodIds } } });
        await tx.dimensionDetail.deleteMany({ where: { productId: { in: prodIds } } });
      }
      await tx.product.deleteMany({ where: { firmId } });
      await tx.category.deleteMany({ where: { firmId } });
      await tx.brand.deleteMany({ where: { firmId } });

      // Customers & suppliers
      if (custIds.length) await tx.loyaltyTransaction.deleteMany({ where: { customerId: { in: custIds } } });
      await tx.customer.deleteMany({ where: { firmId } });
      await tx.supplier.deleteMany({ where: { firmId } });
      await tx.customerGroup.deleteMany({ where: { firmId } });
      await tx.priceList.deleteMany({ where: { firmId } });
      await tx.discountRule.deleteMany({ where: { firmId } });

      // Accounting & HR
      if (voucherIds.length) await tx.voucherEntry.deleteMany({ where: { voucherId: { in: voucherIds } } });
      await tx.voucher.deleteMany({ where: { firmId } });
      await tx.ledger.deleteMany({ where: { firmId } });
      await tx.expense.deleteMany({ where: { firmId } });
      await tx.expenseCategory.deleteMany({ where: { firmId } });
      await tx.cashAccount.deleteMany({ where: { firmId } });
      await tx.bankAccount.deleteMany({ where: { firmId } });
      await tx.paymentTransaction.deleteMany({ where: { firmId } });
      await tx.financialYear.deleteMany({ where: { firmId } });
      if (empIds.length) await tx.attendance.deleteMany({ where: { employeeId: { in: empIds } } });
      await tx.employee.deleteMany({ where: { firmId } });

      // Config, sequences, templates, org
      await tx.invoiceTemplate.deleteMany({ where: { firmId } });
      await tx.documentTemplate.deleteMany({ where: { firmId } });
      await tx.numberSequence.deleteMany({ where: { firmId } });
      await tx.documentSequence.deleteMany({ where: { firmId } });
      await tx.industrySetting.deleteMany({ where: { firmId } });
      await tx.activityLog.deleteMany({ where: { firmId } });
      await tx.userRole.deleteMany({ where: { firmId } });
      if (branchIds.length) await tx.userBranch.deleteMany({ where: { branchId: { in: branchIds } } });
      await tx.warehouse.deleteMany({ where: { firmId } });
      await tx.branch.deleteMany({ where: { firmId } });
      await tx.userFirm.deleteMany({ where: { firmId } });
      await tx.firm.delete({ where: { id: firmId } });
    }, { timeout: 30000 });

    await logErpActivity(req, 'firm.delete', 'firm', firmId, null);
    res.json({ ok: true });
  }),
);

// ------------------------------------------------------------------- branches
export const branches = Router();

branches.get(
  '/',
  requireErpPerm('branches', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    if (req.query.firmId) assertFirmAccess(req, req.query.firmId);
    const where = req.query.firmId
      ? { firmId: req.query.firmId }
      : req.erpUser.isOwner
        ? {}
        : { firmId: { in: req.erpUser.firmIds } };
    res.json(await req.db.branch.findMany({ where, include: { firm: { select: { name: true } } }, orderBy: { name: 'asc' } }));
  }),
);

const branchBody = z.object({
  firmId: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  code: z.string().max(20).nullable().optional(),
  address: z.string().max(400).nullable().optional(),
  managerId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

branches.post(
  '/',
  requireErpPerm('branches', 'create'),
  validate({ body: branchBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const count = await req.db.branch.count();
    const max = req.tenant.limits?.maxBranches ?? 1;
    if (count >= max) throw new AppError(403, ERROR_CODES.FORBIDDEN, `Branch limit (${max}) reached`);
    const b = await req.db.branch.create({ data: req.body });
    await logErpActivity(req, 'branch.create', 'branch', b.id, b.firmId);
    res.status(201).json(b);
  }),
);

branches.put(
  '/:id',
  requireErpPerm('branches', 'edit'),
  validate({ params: idParam, body: branchBody.partial().omit({ firmId: true }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.branch.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Branch not found');
    assertFirmAccess(req, existing.firmId);
    const b = await req.db.branch.update({ where: { id: existing.id }, data: req.body });
    res.json(b);
  }),
);

// ----------------------------------------------------------------- warehouses
export const warehouses = Router();

warehouses.get(
  '/',
  requireErpPerm('warehouses', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    if (req.query.firmId) assertFirmAccess(req, req.query.firmId);
    const where = req.query.firmId
      ? { firmId: req.query.firmId }
      : req.erpUser.isOwner
        ? {}
        : { firmId: { in: req.erpUser.firmIds } };
    res.json(
      await req.db.warehouse.findMany({
        where,
        include: { firm: { select: { name: true } }, branch: { select: { name: true } } },
        orderBy: { name: 'asc' },
      }),
    );
  }),
);

const whBody = z.object({
  firmId: z.string().uuid(),
  branchId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(100),
  managerId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

warehouses.post(
  '/',
  requireErpPerm('warehouses', 'create'),
  validate({ body: whBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const count = await req.db.warehouse.count();
    const max = req.tenant.limits?.maxWarehouses ?? 1;
    if (count >= max) throw new AppError(403, ERROR_CODES.FORBIDDEN, `Warehouse limit (${max}) reached`);
    const w = await req.db.warehouse.create({ data: req.body });
    await logErpActivity(req, 'warehouse.create', 'warehouse', w.id, w.firmId);
    res.status(201).json(w);
  }),
);

warehouses.put(
  '/:id',
  requireErpPerm('warehouses', 'edit'),
  validate({ params: idParam, body: whBody.partial().omit({ firmId: true }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.warehouse.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Warehouse not found');
    assertFirmAccess(req, existing.firmId);
    res.json(await req.db.warehouse.update({ where: { id: existing.id }, data: req.body }));
  }),
);

// ---------------------------------------------------------------------- users (staff)
export const users = Router();

const shapeStaff = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  mobile: u.mobile,
  employeeCode: u.employeeCode,
  designation: u.designation,
  isOwner: u.isOwner,
  isActive: u.isActive,
  firmIds: u.firms?.map((f) => f.firmId) ?? [],
  branchIds: u.branches?.map((b) => b.branchId) ?? [],
  roles: u.roles?.map((r) => ({ id: r.role.id, name: r.role.name })) ?? [],
  createdAt: u.createdAt,
});

users.get(
  '/',
  requireErpPerm('users', 'view'),
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = req.query.search
      ? { OR: [{ name: { contains: req.query.search, mode: 'insensitive' } }, { email: { contains: req.query.search, mode: 'insensitive' } }] }
      : {};
    const [items, total] = await Promise.all([
      req.db.user.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: { firms: true, branches: true, roles: { include: { role: true } } },
      }),
      req.db.user.count({ where }),
    ]);
    res.json(paged(items.map(shapeStaff), total, p));
  }),
);

users.post(
  '/',
  requireErpPerm('users', 'create'),
  validate({
    body: z.object({
      email: z.string().email(),
      name: z.string().trim().min(2).max(80),
      mobile: mobileSchema.optional(),
      employeeCode: z.string().max(30).optional(),
      designation: z.string().max(60).optional(),
      password: passwordSchema,
      firmIds: z.array(z.string().uuid()).default([]),
      branchIds: z.array(z.string().uuid()).default([]),
      roleIds: z.array(z.string().uuid()).default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const count = await req.db.user.count();
    const max = req.tenant.limits?.maxStaff ?? 5;
    if (count >= max) throw new AppError(403, ERROR_CODES.FORBIDDEN, `Staff limit (${max}) reached`);

    const { password, firmIds, branchIds, roleIds, ...rest } = req.body;
    const u = await req.db.user
      .create({
        data: {
          ...rest,
          email: rest.email.toLowerCase(),
          passwordHash: await hashPassword(password),
          firms: { create: firmIds.map((firmId) => ({ firmId })) },
          branches: { create: branchIds.map((branchId) => ({ branchId })) },
          roles: { create: roleIds.map((roleId) => ({ roleId })) },
        },
        include: { firms: true, branches: true, roles: { include: { role: true } } },
      })
      .catch((e) => {
        if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Email or employee code already exists');
        throw e;
      });
    await logErpActivity(req, 'staff.create', 'user', u.id);
    res.status(201).json(shapeStaff(u));
  }),
);

users.put(
  '/:id',
  requireErpPerm('users', 'edit'),
  validate({
    params: idParam,
    body: z.object({
      name: z.string().trim().min(2).max(80).optional(),
      mobile: mobileSchema.nullable().optional(),
      designation: z.string().max(60).nullable().optional(),
      isActive: z.boolean().optional(),
      firmIds: z.array(z.string().uuid()).optional(),
      branchIds: z.array(z.string().uuid()).optional(),
      roleIds: z.array(z.string().uuid()).optional(),
      password: passwordSchema.optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { firmIds, branchIds, roleIds, password, ...rest } = req.body;
    const data = { ...rest };
    if (password) data.passwordHash = await hashPassword(password);
    const ops = [];
    if (firmIds) {
      ops.push(req.db.userFirm.deleteMany({ where: { userId: req.params.id } }));
      ops.push(req.db.userFirm.createMany({ data: firmIds.map((firmId) => ({ userId: req.params.id, firmId })) }));
    }
    if (branchIds) {
      ops.push(req.db.userBranch.deleteMany({ where: { userId: req.params.id } }));
      ops.push(req.db.userBranch.createMany({ data: branchIds.map((branchId) => ({ userId: req.params.id, branchId })) }));
    }
    if (roleIds) {
      ops.push(req.db.userRole.deleteMany({ where: { userId: req.params.id } }));
      ops.push(req.db.userRole.createMany({ data: roleIds.map((roleId) => ({ userId: req.params.id, roleId })) }));
    }
    ops.push(req.db.user.update({ where: { id: req.params.id }, data }));
    await req.db.$transaction(ops);
    if (rest.isActive === false || password) {
      await req.db.userSession.updateMany({ where: { userId: req.params.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    const fresh = await req.db.user.findUnique({ where: { id: req.params.id }, include: { firms: true, branches: true, roles: { include: { role: true } } } });
    res.json(shapeStaff(fresh));
  }),
);

// ---------------------------------------------------------------------- roles
export const roles = Router();

roles.get(
  '/permissions',
  requireErpPerm('roles', 'view'),
  asyncHandler(async (_req, res) => {
    res.json({ modules: TENANT_MODULES, actions: PERMISSION_ACTIONS });
  }),
);

roles.get(
  '/',
  requireErpPerm('roles', 'view'),
  asyncHandler(async (req, res) => {
    const list = await req.db.role.findMany({
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(
      list.map((r) => ({
        id: r.id,
        name: r.name,
        isSystem: r.isSystem,
        users: r._count.users,
        permissions: r.permissions.map((p) => `${p.permission.module}:${p.permission.action}`),
      })),
    );
  }),
);

roles.post(
  '/',
  requireErpPerm('roles', 'create'),
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(60),
      permissions: z.array(z.string()).default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const r = await req.db.role.create({ data: { name: req.body.name, isSystem: false } }).catch((e) => {
      if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Role already exists');
      throw e;
    });
    if (req.body.permissions.length) {
      const all = await req.db.permission.findMany();
      const map = new Map(all.map((p) => [`${p.module}:${p.action}`, p.id]));
      const links = req.body.permissions.map((c) => map.get(c)).filter(Boolean).map((permissionId) => ({ roleId: r.id, permissionId }));
      if (links.length) await req.db.rolePermission.createMany({ data: links, skipDuplicates: true });
    }
    res.status(201).json(r);
  }),
);

export const activityLogs = Router();

activityLogs.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await req.db.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }));
  }),
);
