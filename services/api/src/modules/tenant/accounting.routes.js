import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate } from '../../lib/http.js';
import { idParam } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, firmScope } from '../../middleware/tenantAuth.js';

// ------------------------------------------------------------------- accounts
export const accounts = Router();

accounts.get(
  '/groups',
  requireErpPerm('accounts', 'view'),
  asyncHandler(async (req, res) => {
    res.json(await req.db.accountGroup.findMany({ orderBy: { name: 'asc' } }));
  }),
);

accounts.get(
  '/ledgers',
  requireErpPerm('accounts', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const ledgers = await req.db.ledger.findMany({
      where: firmScope(req, req.query.firmId),
      include: { group: true, entries: true },
      orderBy: { name: 'asc' },
    });
    res.json(
      ledgers.map((l) => {
        const dr = l.entries.reduce((s, e) => s + Number(e.debit), 0);
        const cr = l.entries.reduce((s, e) => s + Number(e.credit), 0);
        return { id: l.id, name: l.name, group: l.group, opening: Number(l.opening), debit: dr, credit: cr, balance: Number(l.opening) + dr - cr };
      }),
    );
  }),
);

accounts.post(
  '/ledgers',
  requireErpPerm('accounts', 'create'),
  validate({ body: z.object({ firmId: z.string().uuid(), groupId: z.string().uuid(), name: z.string().trim().min(1).max(100), opening: z.coerce.number().default(0) }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.ledger.create({ data: req.body }));
  }),
);

accounts.get(
  '/vouchers',
  requireErpPerm('accounts', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional(), type: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(
      await req.db.voucher.findMany({
        where: { ...firmScope(req, req.query.firmId), ...(req.query.type ? { type: req.query.type } : {}) },
        include: { entries: { include: { ledger: { select: { name: true } } } } },
        orderBy: { date: 'desc' },
        take: 100,
      }),
    );
  }),
);

accounts.post(
  '/vouchers',
  requireErpPerm('accounts', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      branchId: z.string().uuid().nullable().optional(),
      type: z.enum(['PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL']),
      number: z.string().trim().min(1).max(40),
      date: z.coerce.date(),
      narration: z.string().max(400).optional(),
      entries: z
        .array(z.object({ ledgerId: z.string().uuid(), debit: z.coerce.number().min(0).default(0), credit: z.coerce.number().min(0).default(0) }))
        .min(2),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const totalDr = Math.round(req.body.entries.reduce((s, e) => s + Number(e.debit) * 100, 0));
    const totalCr = Math.round(req.body.entries.reduce((s, e) => s + Number(e.credit) * 100, 0));
    if (totalDr !== totalCr || totalDr === 0) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Voucher debit total must equal credit total and be > 0');
    }
    const v = await req.db.voucher.create({
      data: {
        firmId: req.body.firmId,
        branchId: req.body.branchId ?? null,
        type: req.body.type,
        number: req.body.number,
        date: req.body.date,
        narration: req.body.narration,
        entries: { create: req.body.entries },
      },
      include: { entries: true },
    });
    res.status(201).json(v);
  }),
);

accounts.get(
  '/statements',
  requireErpPerm('accounts', 'view'),
  validate({
    query: z.object({
      firmId: z.string().uuid().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const scope = firmScope(req, req.query.firmId);
    const start = req.query.startDate ? new Date(`${req.query.startDate}T00:00:00.000Z`) : null;
    const end = req.query.endDate ? new Date(`${req.query.endDate}T23:59:59.999Z`) : null;
    const validStart = start && !Number.isNaN(start.getTime()) ? start : null;
    const validEnd = end && !Number.isNaN(end.getTime()) ? end : null;

    const periodDateFilter =
      validStart || validEnd
        ? {
            ...(validStart ? { gte: validStart } : {}),
            ...(validEnd ? { lte: validEnd } : {}),
          }
        : undefined;
    const asOfDateFilter = validEnd ? { lte: validEnd } : undefined;

    const [
      ledgers,
      salesPeriodAgg,
      purchPeriodAgg,
      expPeriodAgg,
      salesAsOfAgg,
      purchAsOfAgg,
      expAsOfAgg,
      cashAgg,
      bankAgg,
      stockRows,
      movementsAfterStart,
      movementsAfterEnd,
      soldItems,
    ] = await Promise.all([
      req.db.ledger.findMany({
        where: scope,
        include: { group: true, entries: { include: { voucher: { select: { date: true } } } } },
      }),
      req.db.sale.aggregate({
        where: { ...scope, status: 'CONFIRMED', ...(periodDateFilter ? { createdAt: periodDateFilter } : {}) },
        _sum: { total: true, paid: true },
      }),
      req.db.purchase.aggregate({
        where: { ...scope, status: 'CONFIRMED', ...(periodDateFilter ? { createdAt: periodDateFilter } : {}) },
        _sum: { total: true, paid: true },
      }),
      req.db.expense.aggregate({
        where: { ...scope, ...(periodDateFilter ? { date: periodDateFilter } : {}) },
        _sum: { amount: true },
      }),
      req.db.sale.aggregate({
        where: { ...scope, status: 'CONFIRMED', ...(asOfDateFilter ? { createdAt: asOfDateFilter } : {}) },
        _sum: { total: true, paid: true },
      }),
      req.db.purchase.aggregate({
        where: { ...scope, status: 'CONFIRMED', ...(asOfDateFilter ? { createdAt: asOfDateFilter } : {}) },
        _sum: { total: true, paid: true },
      }),
      req.db.expense.aggregate({
        where: { ...scope, ...(asOfDateFilter ? { date: asOfDateFilter } : {}) },
        _sum: { amount: true },
      }),
      req.db.cashAccount.aggregate({ where: scope, _sum: { balance: true } }),
      req.db.bankAccount.aggregate({ where: scope, _sum: { balance: true } }),
      req.db.stockBalance.findMany({ where: scope, include: { product: { select: { id: true, purchasePrice: true } } } }),
      validStart
        ? req.db.stockMovement.findMany({
            where: { ...scope, createdAt: { gte: validStart } },
            select: { productId: true, quantity: true },
          })
        : Promise.resolve([]),
      validEnd
        ? req.db.stockMovement.findMany({
            where: { ...scope, createdAt: { gt: validEnd } },
            select: { productId: true, quantity: true },
          })
        : Promise.resolve([]),
      req.db.saleItem.findMany({
        where: {
          sale: {
            ...scope,
            status: 'CONFIRMED',
            ...(periodDateFilter ? { createdAt: periodDateFilter } : {}),
          },
        },
        select: { quantity: true, product: { select: { purchasePrice: true } } },
      }),
    ]);

    // Map product purchasePrice for historical stock valuation
    const priceByProduct = new Map();
    let currentStockValue = 0;
    for (const r of stockRows) {
      const price = Number(r.product.purchasePrice ?? 0);
      priceByProduct.set(r.product.id, price);
      currentStockValue += Number(r.quantity) * price;
    }

    const sumMovementValue = (rows) =>
      rows.reduce((s, m) => s + Number(m.quantity) * (priceByProduct.get(m.productId) ?? 0), 0);

    const openingStock = validStart
      ? Number(Math.max(0, currentStockValue - sumMovementValue(movementsAfterStart)).toFixed(2))
      : 0;
    const closingStock = validEnd
      ? Number(Math.max(0, currentStockValue - sumMovementValue(movementsAfterEnd)).toFixed(2))
      : Number(currentStockValue.toFixed(2));

    const inPeriod = (dt) => {
      if (!validStart && !validEnd) return true;
      const t = new Date(dt).getTime();
      if (validStart && t < validStart.getTime()) return false;
      if (validEnd && t > validEnd.getTime()) return false;
      return true;
    };
    const upToEnd = (dt) => {
      if (!validEnd) return true;
      return new Date(dt).getTime() <= validEnd.getTime();
    };

    const trialBalance = ledgers.map((l) => {
      const entries = l.entries.filter((e) => (e.voucher?.date ? upToEnd(e.voucher.date) : true));
      const dr = entries.reduce((s, e) => s + Number(e.debit), 0);
      const cr = entries.reduce((s, e) => s + Number(e.credit), 0);
      const periodEntries = l.entries.filter((e) => (e.voucher?.date ? inPeriod(e.voucher.date) : true));
      const pDr = periodEntries.reduce((s, e) => s + Number(e.debit), 0);
      const pCr = periodEntries.reduce((s, e) => s + Number(e.credit), 0);
      return {
        id: l.id,
        name: l.name,
        nature: l.group.nature,
        group: l.group.name,
        debit: dr,
        credit: cr,
        net: Number(l.opening) + dr - cr,
        periodNet: pDr - pCr,
      };
    });

    const ledgerIncome = trialBalance.filter((x) => x.nature === 'INCOME').reduce((s, x) => s - x.periodNet, 0);
    const ledgerExpense = trialBalance.filter((x) => x.nature === 'EXPENSE').reduce((s, x) => s + x.periodNet, 0);
    const ledgerAssets = trialBalance.filter((x) => x.nature === 'ASSET').reduce((s, x) => s + x.net, 0);
    const ledgerLiabilities = trialBalance.filter((x) => x.nature === 'LIABILITY').reduce((s, x) => s - x.net, 0);

    const salesTotal = Number(salesPeriodAgg._sum.total ?? 0);
    const purchasesTotal = Number(purchPeriodAgg._sum.total ?? 0);
    const expensesTotal = Number(expPeriodAgg._sum.amount ?? 0);

    const salesAsOfTotal = Number(salesAsOfAgg._sum.total ?? 0);
    const salesAsOfPaid = Number(salesAsOfAgg._sum.paid ?? 0);
    const purchAsOfTotal = Number(purchAsOfAgg._sum.total ?? 0);
    const purchAsOfPaid = Number(purchAsOfAgg._sum.paid ?? 0);
    const expAsOfTotal = Number(expAsOfAgg._sum.amount ?? 0);

    const receivables = Number(Math.max(0, salesAsOfTotal - salesAsOfPaid).toFixed(2));
    const payables = Number(Math.max(0, purchAsOfTotal - purchAsOfPaid).toFixed(2));
    const cashAndBank = Number(
      (Number(cashAgg._sum.balance ?? 0) + Number(bankAgg._sum.balance ?? 0) + (salesAsOfPaid - purchAsOfPaid - expAsOfTotal)).toFixed(2),
    );

    const cogs = Number(
      soldItems.reduce((s, it) => s + Number(it.quantity) * Number(it.product?.purchasePrice ?? 0), 0).toFixed(2),
    );
    const income = Number((salesTotal + ledgerIncome).toFixed(2));
    const expense = Number((cogs + expensesTotal + ledgerExpense).toFixed(2));
    const grossProfit = Number((salesTotal - cogs).toFixed(2));
    const netProfit = Number((grossProfit + ledgerIncome - expensesTotal - ledgerExpense).toFixed(2));

    const assets = Number((closingStock + receivables + cashAndBank + ledgerAssets).toFixed(2));
    const liabilities = Number((payables + ledgerLiabilities).toFixed(2));

    res.json({
      period: { startDate: req.query.startDate || null, endDate: req.query.endDate || null },
      trialBalance,
      profitAndLoss: {
        sales: salesTotal,
        openingStock,
        purchases: purchasesTotal,
        closingStock,
        cogs,
        grossProfit,
        expenses: expensesTotal,
        income,
        expense,
        netProfit,
      },
      balanceSheet: {
        stockValue: closingStock,
        receivables,
        cashAndBank,
        openingCashAndBank: Number((Number(cashAgg._sum.balance ?? 0) + Number(bankAgg._sum.balance ?? 0)).toFixed(2)),
        salesCollected: salesAsOfPaid,
        purchasesPaid: purchAsOfPaid,
        expensesPaid: expAsOfTotal,
        payables,
        assets,
        liabilities,
        equityAndProfit: Number((assets - liabilities).toFixed(2)),
      },
    });
  }),
);

accounts.get(
  '/statements/breakdown',
  requireErpPerm('accounts', 'view'),
  validate({
    query: z.object({
      firmId: z.string().uuid().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      metric: z.enum(['sales', 'purchases', 'closingStock', 'expenses', 'receivables', 'payables', 'cashAndBank']),
    }),
  }),
  asyncHandler(async (req, res) => {
    const scope = firmScope(req, req.query.firmId);
    const { metric } = req.query;
    const start = req.query.startDate ? new Date(`${req.query.startDate}T00:00:00.000Z`) : null;
    const end = req.query.endDate ? new Date(`${req.query.endDate}T23:59:59.999Z`) : null;
    const validStart = start && !Number.isNaN(start.getTime()) ? start : null;
    const validEnd = end && !Number.isNaN(end.getTime()) ? end : null;

    const periodDateFilter =
      validStart || validEnd
        ? { ...(validStart ? { gte: validStart } : {}), ...(validEnd ? { lte: validEnd } : {}) }
        : undefined;
    const asOfDateFilter = validEnd ? { lte: validEnd } : undefined;

    if (metric === 'sales' || metric === 'receivables') {
      const rows = await req.db.sale.findMany({
        where: {
          ...scope,
          status: 'CONFIRMED',
          ...(metric === 'sales' && periodDateFilter ? { createdAt: periodDateFilter } : {}),
          ...(metric === 'receivables' && asOfDateFilter ? { createdAt: asOfDateFilter } : {}),
        },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      const mapped = rows
        .map((r) => ({
          id: r.id,
          ref: r.invoiceNo,
          party: r.customer?.name || 'Walk-in Customer',
          date: r.createdAt,
          subtotal: Number(r.subtotal),
          tax: Number(r.tax),
          total: Number(r.total),
          paid: Number(r.paid),
          due: Number((Number(r.total) - Number(r.paid)).toFixed(2)),
        }))
        .filter((r) => (metric === 'receivables' ? r.due > 0.009 : true));
      return res.json({ metric, rows: mapped });
    }

    if (metric === 'purchases' || metric === 'payables') {
      const rows = await req.db.purchase.findMany({
        where: {
          ...scope,
          status: 'CONFIRMED',
          ...(metric === 'purchases' && periodDateFilter ? { createdAt: periodDateFilter } : {}),
          ...(metric === 'payables' && asOfDateFilter ? { createdAt: asOfDateFilter } : {}),
        },
        include: { supplier: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      const mapped = rows
        .map((r) => ({
          id: r.id,
          ref: r.billNo,
          party: r.supplier?.name || 'Supplier',
          date: r.createdAt,
          subtotal: Number(r.subtotal),
          tax: Number(r.tax),
          total: Number(r.total),
          paid: Number(r.paid),
          due: Number((Number(r.total) - Number(r.paid)).toFixed(2)),
        }))
        .filter((r) => (metric === 'payables' ? r.due > 0.009 : true));
      return res.json({ metric, rows: mapped });
    }

    if (metric === 'expenses') {
      const rows = await req.db.expense.findMany({
        where: { ...scope, ...(periodDateFilter ? { date: periodDateFilter } : {}) },
        orderBy: { date: 'desc' },
        take: 200,
      });
      return res.json({
        metric,
        rows: rows.map((e) => ({ id: e.id, date: e.date, method: e.method, note: e.note || '—', amount: Number(e.amount) })),
      });
    }

    if (metric === 'closingStock') {
      const [stockRows, movementsAfterEnd] = await Promise.all([
        req.db.stockBalance.findMany({
          where: scope,
          include: { product: { select: { id: true, name: true, sku: true, purchasePrice: true } } },
        }),
        validEnd
          ? req.db.stockMovement.findMany({
              where: { ...scope, createdAt: { gt: validEnd } },
              select: { productId: true, quantity: true },
            })
          : Promise.resolve([]),
      ]);
      const deltaAfterEnd = new Map();
      for (const m of movementsAfterEnd) {
        deltaAfterEnd.set(m.productId, (deltaAfterEnd.get(m.productId) ?? 0) + Number(m.quantity));
      }
      const byProduct = new Map();
      for (const r of stockRows) {
        const cur = byProduct.get(r.product.id) || {
          id: r.product.id,
          name: r.product.name,
          sku: r.product.sku,
          purchasePrice: Number(r.product.purchasePrice ?? 0),
          qty: 0,
        };
        cur.qty += Number(r.quantity);
        byProduct.set(r.product.id, cur);
      }
      const rows = [];
      for (const p of byProduct.values()) {
        const qtyAtEnd = Math.max(0, Number((p.qty - (deltaAfterEnd.get(p.id) ?? 0)).toFixed(3)));
        if (qtyAtEnd > 0) {
          rows.push({
            id: p.id,
            name: p.name,
            sku: p.sku,
            qty: qtyAtEnd,
            purchasePrice: p.purchasePrice,
            value: Number((qtyAtEnd * p.purchasePrice).toFixed(2)),
          });
        }
      }
      rows.sort((a, b) => b.value - a.value);
      return res.json({ metric, rows });
    }

    // cashAndBank
    const [cashAccs, bankAccs] = await Promise.all([
      req.db.cashAccount.findMany({ where: scope }),
      req.db.bankAccount.findMany({ where: scope }),
    ]);
    return res.json({
      metric,
      rows: [
        ...cashAccs.map((c) => ({ id: c.id, name: c.name, type: 'Cash', balance: Number(c.balance) })),
        ...bankAccs.map((b) => ({ id: b.id, name: b.name, type: 'Bank', balance: Number(b.balance) })),
      ],
    });
  }),
);

// ------------------------------------------------------------------- expenses
export const expenses = Router();

expenses.get(
  '/categories',
  requireErpPerm('expenses', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.expenseCategory.findMany({ where: firmScope(req, req.query.firmId), orderBy: { name: 'asc' } }));
  }),
);

expenses.post(
  '/categories',
  requireErpPerm('expenses', 'create'),
  validate({ body: z.object({ firmId: z.string().uuid(), name: z.string().trim().min(1).max(80) }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.expenseCategory.create({ data: req.body }));
  }),
);

expenses.get(
  '/',
  requireErpPerm('expenses', 'view'),
  validate({
    query: z.object({
      firmId: z.string().uuid().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const start = req.query.startDate ? new Date(`${req.query.startDate}T00:00:00.000Z`) : null;
    const end = req.query.endDate ? new Date(`${req.query.endDate}T23:59:59.999Z`) : null;
    const dateFilter =
      (start && !Number.isNaN(start.getTime())) || (end && !Number.isNaN(end.getTime()))
        ? {
            ...(start && !Number.isNaN(start.getTime()) ? { gte: start } : {}),
            ...(end && !Number.isNaN(end.getTime()) ? { lte: end } : {}),
          }
        : undefined;
    const rows = await req.db.expense.findMany({
      where: { ...firmScope(req, req.query.firmId), ...(dateFilter ? { date: dateFilter } : {}) },
      orderBy: { date: 'desc' },
      take: 150,
    });
    res.json(rows.map((e) => ({ ...e, amount: Number(e.amount) })));
  }),
);

expenses.post(
  '/',
  requireErpPerm('expenses', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      branchId: z.string().uuid().nullable().optional(),
      categoryId: z.string().uuid().nullable().optional(),
      amount: z.coerce.number().positive(),
      method: z.string().min(1),
      note: z.string().max(400).optional(),
      date: z.coerce.date(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.expense.create({ data: req.body }));
  }),
);

expenses.patch(
  '/:id/approve',
  requireErpPerm('expenses', 'approve'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.expense.update({ where: { id: req.params.id }, data: { approved: true } }));
  }),
);

// -------------------------------------------------------------------- reports
export const erpReports = Router();

erpReports.get(
  '/:type',
  requireErpPerm('reports', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const { type } = req.params;
    const scope = firmScope(req, req.query.firmId);
    if (type === 'sales') {
      const rows = await req.db.sale.findMany({ where: scope, include: { customer: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
      return res.json(rows.map((r) => ({ invoiceNo: r.invoiceNo, type: r.type, customer: r.customer?.name || 'Walk-in', status: r.status, total: Number(r.total), tax: Number(r.tax), paid: Number(r.paid), date: r.createdAt })));
    }
    if (type === 'purchases') {
      const rows = await req.db.purchase.findMany({ where: scope, include: { supplier: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
      return res.json(rows.map((r) => ({ billNo: r.billNo, supplier: r.supplier?.name, total: Number(r.total), tax: Number(r.tax), paid: Number(r.paid), date: r.createdAt })));
    }
    if (type === 'stock') {
      const rows = await req.db.stockBalance.findMany({ where: scope, include: { product: { select: { name: true, sku: true, purchasePrice: true } }, warehouse: { select: { name: true } } } });
      return res.json(rows.map((r) => ({ sku: r.product.sku, product: r.product.name, warehouse: r.warehouse.name, quantity: Number(r.quantity), value: Number((Number(r.quantity) * Number(r.product.purchasePrice)).toFixed(2)) })));
    }
    if (type === 'gst') {
      const [outTax, inTax] = await Promise.all([
        req.db.sale.aggregate({ where: { ...scope, status: 'CONFIRMED' }, _sum: { tax: true, subtotal: true } }),
        req.db.purchase.aggregate({ where: { ...scope, status: 'CONFIRMED' }, _sum: { tax: true, subtotal: true } }),
      ]);
      const outputTax = Number(outTax._sum.tax ?? 0);
      const inputTax = Number(inTax._sum.tax ?? 0);
      return res.json([{ taxableSales: Number(outTax._sum.subtotal ?? 0), outputTax, taxablePurchases: Number(inTax._sum.subtotal ?? 0), inputTax, netGstPayable: Number((outputTax - inputTax).toFixed(2)) }]);
    }
    res.json([]);
  }),
);
