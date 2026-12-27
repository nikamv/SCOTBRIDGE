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
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const scope = firmScope(req, req.query.firmId);
    const [ledgers, salesAgg, purchAgg, expAgg, cashAgg, bankAgg, stockRows] = await Promise.all([
      req.db.ledger.findMany({ where: scope, include: { group: true, entries: true } }),
      req.db.sale.aggregate({ where: { ...scope, status: 'CONFIRMED' }, _sum: { total: true, paid: true } }),
      req.db.purchase.aggregate({ where: { ...scope, status: 'CONFIRMED' }, _sum: { total: true, paid: true } }),
      req.db.expense.aggregate({ where: scope, _sum: { amount: true } }),
      req.db.cashAccount.aggregate({ where: scope, _sum: { balance: true } }),
      req.db.bankAccount.aggregate({ where: scope, _sum: { balance: true } }),
      req.db.stockBalance.findMany({ where: scope, include: { product: { select: { purchasePrice: true } } } }),
    ]);

    const trialBalance = ledgers.map((l) => {
      const dr = l.entries.reduce((s, e) => s + Number(e.debit), 0);
      const cr = l.entries.reduce((s, e) => s + Number(e.credit), 0);
      return { id: l.id, name: l.name, nature: l.group.nature, group: l.group.name, debit: dr, credit: cr, net: Number(l.opening) + dr - cr };
    });

    const ledgerIncome = trialBalance.filter((x) => x.nature === 'INCOME').reduce((s, x) => s - x.net, 0);
    const ledgerExpense = trialBalance.filter((x) => x.nature === 'EXPENSE').reduce((s, x) => s + x.net, 0);
    const ledgerAssets = trialBalance.filter((x) => x.nature === 'ASSET').reduce((s, x) => s + x.net, 0);
    const ledgerLiabilities = trialBalance.filter((x) => x.nature === 'LIABILITY').reduce((s, x) => s - x.net, 0);

    const salesTotal = Number(salesAgg._sum.total ?? 0);
    const salesPaid = Number(salesAgg._sum.paid ?? 0);
    const purchasesTotal = Number(purchAgg._sum.total ?? 0);
    const purchasesPaid = Number(purchAgg._sum.paid ?? 0);
    const expensesTotal = Number(expAgg._sum.amount ?? 0);
    const stockValue = Number(stockRows.reduce((s, r) => s + Number(r.quantity) * Number(r.product.purchasePrice), 0).toFixed(2));
    const receivables = Number(Math.max(0, salesTotal - salesPaid).toFixed(2));
    const payables = Number(Math.max(0, purchasesTotal - purchasesPaid).toFixed(2));
    const cashAndBank = Number((Number(cashAgg._sum.balance ?? 0) + Number(bankAgg._sum.balance ?? 0) + (salesPaid - purchasesPaid - expensesTotal)).toFixed(2));

    const cogs = Number((purchasesTotal - stockValue).toFixed(2));
    const income = Number((salesTotal + ledgerIncome).toFixed(2));
    const expense = Number((cogs + expensesTotal + ledgerExpense).toFixed(2));
    const grossProfit = Number((salesTotal - cogs).toFixed(2));
    const netProfit = Number((grossProfit + ledgerIncome - expensesTotal - ledgerExpense).toFixed(2));

    const assets = Number((stockValue + receivables + cashAndBank + ledgerAssets).toFixed(2));
    const liabilities = Number((payables + ledgerLiabilities).toFixed(2));

    res.json({
      trialBalance,
      profitAndLoss: {
        sales: salesTotal,
        purchases: purchasesTotal,
        closingStock: stockValue,
        cogs,
        grossProfit,
        expenses: expensesTotal,
        income,
        expense,
        netProfit,
      },
      balanceSheet: {
        stockValue,
        receivables,
        cashAndBank,
        payables,
        assets,
        liabilities,
        equityAndProfit: Number((assets - liabilities).toFixed(2)),
      },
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
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const rows = await req.db.expense.findMany({ where: firmScope(req, req.query.firmId), orderBy: { date: 'desc' }, take: 150 });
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
