import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

const toIsoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

function getPresetRange(preset) {
  const now = new Date();
  const today = toIsoDate(now);
  if (preset === 'today') return { startDate: today, endDate: today };
  if (preset === 'week') {
    const start = new Date(now);
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    return { startDate: toIsoDate(start), endDate: today };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toIsoDate(start), endDate: today };
  }
  if (preset === 'quarter') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), qMonth, 1);
    return { startDate: toIsoDate(start), endDate: today };
  }
  if (preset === 'year') {
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const start = new Date(fyStartYear, 3, 1);
    return { startDate: toIsoDate(start), endDate: today };
  }
  return { startDate: '', endDate: '' };
}

const PRESETS = [
  ['all', 'All Time'],
  ['today', 'Today'],
  ['week', 'This Week'],
  ['month', 'This Month'],
  ['quarter', 'This Quarter'],
  ['year', 'This Year (FY)'],
  ['custom', 'Custom Range'],
];

const fmtDisplayDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const METRIC_INFO = {
  sales: {
    title: 'Sales Revenue',
    formula: 'Sum of all confirmed Sales & POS invoices in the selected period.',
    tip: 'Total billed sales (including tax/GST). Click to view every sale invoice.',
    breakdownMetric: 'sales',
  },
  openingStock: {
    title: 'Opening Stock',
    formula: 'Inventory value at the start of the selected period (Qty × Purchase Price).',
    tip: 'Stock value carried forward from before the period started.',
  },
  purchases: {
    title: 'Total Purchases',
    formula: 'Sum of all confirmed Purchase bills recorded in the selected period.',
    tip: 'Total stock purchased from suppliers. Click to view all purchase bills.',
    breakdownMetric: 'purchases',
  },
  closingStock: {
    title: 'Closing Stock Value',
    formula: 'Unsold inventory on hand at the end of the period (Qty × Purchase Price).',
    tip: 'In P&L, Closing Stock is subtracted from Purchases because unsold items are still assets, not a cost yet. Click to view stock items.',
    breakdownMetric: 'closingStock',
  },
  cogs: {
    title: 'Cost of Goods Sold (COGS)',
    formula: 'Opening Stock + Total Purchases − Closing Stock',
    tip: 'Purchase cost of only the goods actually sold during this period. Click to see the step-by-step calculation.',
  },
  grossProfit: {
    title: 'Gross Profit',
    formula: 'Sales Revenue − Cost of Goods Sold (COGS)',
    tip: 'Profit before operating expenses. If negative (minus), either items were sold below cost or Purchase bills include GST while Closing Stock is valued at base purchase price.',
  },
  expenses: {
    title: 'Operating Expenses',
    formula: 'Sum of all business expenses recorded in the selected period.',
    tip: 'Rent, salary, electricity, transport, etc. Click to view expense entries.',
    breakdownMetric: 'expenses',
  },
  netProfit: {
    title: 'Net Profit',
    formula: 'Gross Profit − Operating Expenses',
    tip: 'Your final profit (or loss if negative) for the selected period. Click to see the full calculation.',
  },
  receivables: {
    title: 'Customer Receivables',
    formula: 'Total Confirmed Sales − Amount Paid by Customers (as of End Date)',
    tip: 'Money customers still owe you (credit / udhar sales). Click to view unpaid invoices.',
    breakdownMetric: 'receivables',
  },
  cashAndBank: {
    title: 'Cash & Bank',
    formula: 'Opening Cash/Bank + Customer Payments Received − Supplier Payments Paid − Expenses Paid',
    tip: 'If negative (minus), you have paid out more to suppliers/expenses than collected from customers without an opening cash/bank balance. Click to inspect.',
    breakdownMetric: 'cashAndBank',
  },
  assets: {
    title: 'Total Assets',
    formula: 'Closing Stock Value + Customer Receivables + Cash & Bank',
    tip: 'Total value of everything the business owns as of the end date. Click to see the breakdown.',
  },
  payables: {
    title: 'Supplier Payables (Liabilities)',
    formula: 'Total Confirmed Purchases − Amount Paid to Suppliers (as of End Date)',
    tip: 'Money you still owe to suppliers on credit purchase bills. Click to view unpaid bills.',
    breakdownMetric: 'payables',
  },
  equityAndProfit: {
    title: 'Net Equity & Profit',
    formula: 'Total Assets − Supplier Payables (Liabilities)',
    tip: 'Net worth of the business after paying off all supplier dues. Negative means liabilities exceed current assets.',
  },
};

function StatementRow({ label, value, metricKey, onSelect, bold = false, borderTop = false, colorize = false, prefix = '' }) {
  const info = METRIC_INFO[metricKey];
  const valColor = colorize ? (value >= 0 ? 'text-emerald-600' : 'text-red-600') : '';

  return (
    <button
      type="button"
      onClick={() => onSelect(metricKey)}
      className={`group flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition hover:bg-blue-500/10 ${
        borderTop ? 'border-t pt-2 mt-1' : ''
      } ${bold ? 'font-bold text-base' : ''}`}
    >
      <span className="flex items-center gap-1.5">
        <span>{label}</span>
        <span
          className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-400/50 text-[10px] font-semibold text-slate-400 group-hover:border-blue-500 group-hover:text-blue-500"
          title={`${info.tip}\nFormula: ${info.formula}`}
        >
          ?
          <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-64 -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs font-normal text-slate-100 shadow-xl group-hover:block">
            <span className="block font-semibold text-white">{info.title}</span>
            <span className="mt-1 block text-slate-300">{info.tip}</span>
            <span className="mt-1 block text-[11px] text-blue-300">Formula: {info.formula}</span>
          </span>
        </span>
      </span>
      <span className={`flex items-center gap-1.5 ${valColor}`}>
        <span>{prefix}{inr(value)}</span>
        <span className="text-xs text-slate-400 opacity-0 transition group-hover:opacity-100">›</span>
      </span>
    </button>
  );
}

export default function AccountingPage() {
  const { firmId, firmScopeId } = useErpAuth();
  const { t } = useLocale();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('statements');
  const [preset, setPreset] = useState('all');
  const [customStart, setCustomStart] = useState(() => toIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(() => toIsoDate(new Date()));
  const [openExp, setOpenExp] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState(null);
  const [expForm, setExpForm] = useState({ amount: '', method: 'CASH', note: '', date: new Date().toISOString().slice(0, 10) });

  const { startDate, endDate } = useMemo(() => {
    if (preset === 'custom') return { startDate: customStart, endDate: customEnd };
    return getPresetRange(preset);
  }, [preset, customStart, customEnd]);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    if (firmScopeId) p.set('firmId', firmScopeId);
    if (startDate) p.set('startDate', startDate);
    if (endDate) p.set('endDate', endDate);
    const s = p.toString();
    return s ? `?${s}` : '';
  }, [firmScopeId, startDate, endDate]);

  const periodLabel = useMemo(() => {
    if (!startDate && !endDate) return 'All Time';
    if (startDate && endDate && startDate === endDate) return fmtDisplayDate(startDate);
    if (startDate && endDate) return `${fmtDisplayDate(startDate)} – ${fmtDisplayDate(endDate)}`;
    return startDate ? `From ${fmtDisplayDate(startDate)}` : `Up to ${fmtDisplayDate(endDate)}`;
  }, [startDate, endDate]);

  const statements = useQuery({
    queryKey: ['erp-stmt', firmScopeId, startDate, endDate],
    queryFn: () => erpApi(`/accounts/statements${queryParams}`),
    enabled: Boolean(firmId) && tab === 'statements',
  });
  const expenses = useQuery({
    queryKey: ['erp-exp', firmScopeId, startDate, endDate],
    queryFn: () => erpApi(`/expenses${queryParams}`),
    enabled: Boolean(firmId) && tab === 'expenses',
  });

  const activeInfo = selectedMetric ? METRIC_INFO[selectedMetric] : null;
  const breakdownMetric = activeInfo?.breakdownMetric;
  const breakdown = useQuery({
    queryKey: ['erp-stmt-breakdown', firmScopeId, startDate, endDate, breakdownMetric],
    queryFn: () => {
      const p = new URLSearchParams();
      if (firmScopeId) p.set('firmId', firmScopeId);
      if (startDate) p.set('startDate', startDate);
      if (endDate) p.set('endDate', endDate);
      p.set('metric', breakdownMetric);
      return erpApi(`/accounts/statements/breakdown?${p.toString()}`);
    },
    enabled: Boolean(firmId) && Boolean(breakdownMetric),
  });

  const addExp = useMutation({
    mutationFn: (body) => erpApi('/expenses', { method: 'POST', body: { ...body, firmId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-exp'] });
      qc.invalidateQueries({ queryKey: ['erp-stmt'] });
      setOpenExp(false);
      push('Expense recorded');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const pl = statements.data?.profitAndLoss;
  const bs = statements.data?.balanceSheet;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('acc.title')}
        subtitle="Trial Balance, Profit & Loss, Balance Sheet and Expense tracking"
        action={tab === 'expenses' && <button onClick={() => setOpenExp(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{t('acc.addExp')}</button>}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPreset(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                preset === k ? 'bg-blue-600 text-white' : 'border text-slate-500 hover:bg-blue-500/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-slate-500">From</label>
            <input
              type="date"
              value={customStart}
              onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* ignore */ } }}
              onChange={(e) => setCustomStart(e.target.value)}
              className="cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <label className="text-slate-500">To</label>
            <input
              type="date"
              value={customEnd}
              onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* ignore */ } }}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs"
            />
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b text-sm">
        {[['statements', t('acc.statements')], ['expenses', t('acc.expenses')]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      {tab === 'statements' && pl && bs && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Tip: Hover <span className="font-semibold">?</span> for formula details, or click any row to inspect the exact entries behind the number.</p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
            <div className="rounded-xl border bg-white p-5 space-y-1">
              <div className="flex items-center justify-between border-b pb-2 mb-1">
                <h3 className="font-semibold text-base">{t('acc.pl')}</h3>
                <span className="text-xs text-slate-500">{periodLabel}</span>
              </div>
              <StatementRow label={t('acc.salesRev')} value={pl.sales ?? pl.income} metricKey="sales" onSelect={setSelectedMetric} />
              {(startDate || (pl.openingStock ?? 0) > 0) && (
                <StatementRow label={t('acc.openStock')} value={pl.openingStock ?? 0} metricKey="openingStock" onSelect={setSelectedMetric} />
              )}
              <StatementRow label={t('acc.totPurch')} value={pl.purchases ?? 0} metricKey="purchases" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.lessClose')} value={pl.closingStock ?? 0} prefix="-" metricKey="closingStock" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.cogs')} value={pl.cogs ?? 0} metricKey="cogs" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.grossProfit')} value={pl.grossProfit ?? 0} metricKey="grossProfit" onSelect={setSelectedMetric} borderTop colorize />
              <StatementRow label={t('acc.opExp')} value={pl.expenses ?? pl.expense} metricKey="expenses" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.netProfit')} value={pl.netProfit} metricKey="netProfit" onSelect={setSelectedMetric} borderTop bold colorize />
            </div>
            <div className="rounded-xl border bg-white p-5 space-y-1">
              <div className="flex items-center justify-between border-b pb-2 mb-1">
                <h3 className="font-semibold text-base">{t('acc.bs')}</h3>
                <span className="text-xs text-slate-500">{endDate ? `As of ${fmtDisplayDate(endDate)}` : 'As of Today'}</span>
              </div>
              <StatementRow label={t('acc.closeStockVal')} value={bs.stockValue ?? 0} metricKey="closingStock" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.custRec')} value={bs.receivables ?? 0} metricKey="receivables" onSelect={setSelectedMetric} />
              <StatementRow label={t('dash.cashBank')} value={bs.cashAndBank ?? 0} metricKey="cashAndBank" onSelect={setSelectedMetric} colorize />
              <StatementRow label={t('acc.totAssets')} value={bs.assets} metricKey="assets" onSelect={setSelectedMetric} borderTop />
              <StatementRow label={t('acc.suppPay')} value={bs.liabilities} metricKey="payables" onSelect={setSelectedMetric} />
              <StatementRow label={t('acc.netEq')} value={bs.equityAndProfit} metricKey="equityAndProfit" onSelect={setSelectedMetric} borderTop bold colorize />
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Note</th><th className="px-4 py-3">Amount</th></tr>
            </thead>
            <tbody className="divide-y">
              {expenses.data?.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 text-xs">{new Date(e.date).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-xs">{e.method}</td>
                  <td className="px-4 py-3">{e.note || '—'}</td>
                  <td className="px-4 py-3 font-semibold">{inr(e.amount)}</td>
                </tr>
              ))}
              {expenses.data?.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">No expenses found for {periodLabel}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(selectedMetric)} onClose={() => setSelectedMetric(null)} title={activeInfo?.title || 'Details'} maxWidth="max-w-3xl">
        {activeInfo && pl && bs && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border p-3 space-y-1 text-xs">
              <div className="font-semibold">How this is calculated</div>
              <div className="text-slate-500">{activeInfo.tip}</div>
              <div className="font-medium text-blue-600 pt-1">Formula: {activeInfo.formula}</div>
            </div>

            {selectedMetric === 'cogs' && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Opening Stock</span><span>{inr(pl.openingStock ?? 0)}</span></div>
                <div className="flex justify-between"><span>+ Total Purchases</span><span>{inr(pl.purchases ?? 0)}</span></div>
                <div className="flex justify-between"><span>− Closing Stock</span><span>-{inr(pl.closingStock ?? 0)}</span></div>
                <div className="flex justify-between border-t pt-1.5 font-bold text-sm"><span>= Cost of Goods Sold (COGS)</span><span>{inr(pl.cogs ?? 0)}</span></div>
              </div>
            )}

            {selectedMetric === 'grossProfit' && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Sales Revenue</span><span>{inr(pl.sales ?? 0)}</span></div>
                <div className="flex justify-between"><span>− Cost of Goods Sold (COGS)</span><span>-{inr(pl.cogs ?? 0)}</span></div>
                <div className="flex justify-between border-t pt-1.5 font-bold text-sm">
                  <span>= Gross Profit</span>
                  <span className={(pl.grossProfit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(pl.grossProfit ?? 0)}</span>
                </div>
                {(pl.grossProfit ?? 0) < 0 && (
                  <p className="pt-2 text-amber-600">
                    Why is this negative? Your COGS ({inr(pl.cogs ?? 0)}) is higher than Sales Revenue ({inr(pl.sales ?? 0)}). This usually happens if items were sold below purchase cost, or if Purchase bills include GST while Closing Stock is valued at base purchase price (excluding GST).
                  </p>
                )}
              </div>
            )}

            {selectedMetric === 'netProfit' && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Gross Profit</span><span>{inr(pl.grossProfit ?? 0)}</span></div>
                <div className="flex justify-between"><span>− Operating Expenses</span><span>-{inr(pl.expenses ?? 0)}</span></div>
                <div className="flex justify-between border-t pt-1.5 font-bold text-sm">
                  <span>= Net Profit</span>
                  <span className={(pl.netProfit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(pl.netProfit ?? 0)}</span>
                </div>
              </div>
            )}

            {selectedMetric === 'openingStock' && (
              <div className="rounded-lg border p-3 text-xs">
                Opening Stock at the start of <strong>{periodLabel}</strong> is <strong>{inr(pl.openingStock ?? 0)}</strong>.
              </div>
            )}

            {(selectedMetric === 'assets' || selectedMetric === 'equityAndProfit') && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Closing Stock Value</span><span>{inr(bs.stockValue ?? 0)}</span></div>
                <div className="flex justify-between"><span>+ Customer Receivables</span><span>{inr(bs.receivables ?? 0)}</span></div>
                <div className="flex justify-between"><span>+ Cash &amp; Bank</span><span>{inr(bs.cashAndBank ?? 0)}</span></div>
                <div className="flex justify-between border-t pt-1.5 font-semibold"><span>= Total Assets</span><span>{inr(bs.assets ?? 0)}</span></div>
                {selectedMetric === 'equityAndProfit' && (
                  <>
                    <div className="flex justify-between"><span>− Supplier Payables</span><span>-{inr(bs.liabilities ?? 0)}</span></div>
                    <div className="flex justify-between border-t pt-1.5 font-bold text-sm">
                      <span>= Net Equity &amp; Profit</span>
                      <span className={(bs.equityAndProfit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(bs.equityAndProfit ?? 0)}</span>
                    </div>
                  </>
                )}
              </div>
            )}

            {selectedMetric === 'cashAndBank' && (
              <div className="rounded-lg border p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Opening Cash &amp; Bank Accounts</span><span>{inr(bs.openingCashAndBank ?? 0)}</span></div>
                <div className="flex justify-between"><span>+ Customer Payments Collected</span><span className="text-emerald-600">+{inr(bs.salesCollected ?? 0)}</span></div>
                <div className="flex justify-between"><span>− Supplier Payments Paid</span><span className="text-red-600">-{inr(bs.purchasesPaid ?? 0)}</span></div>
                <div className="flex justify-between"><span>− Operating Expenses Paid</span><span className="text-red-600">-{inr(bs.expensesPaid ?? 0)}</span></div>
                <div className="flex justify-between border-t pt-1.5 font-bold text-sm">
                  <span>= Net Cash &amp; Bank</span>
                  <span className={(bs.cashAndBank ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(bs.cashAndBank ?? 0)}</span>
                </div>
                {(bs.cashAndBank ?? 0) < 0 && (
                  <p className="pt-2 text-amber-600">
                    Why is this negative? Total paid to suppliers &amp; expenses ({inr((bs.purchasesPaid ?? 0) + (bs.expensesPaid ?? 0))}) is more than cash collected from customers ({inr(bs.salesCollected ?? 0)}) plus opening cash/bank ({inr(bs.openingCashAndBank ?? 0)}).
                  </p>
                )}
              </div>
            )}

            {breakdownMetric && (
              <div className="max-h-72 overflow-y-auto rounded-lg border">
                {breakdown.isLoading ? (
                  <div className="p-4 text-center text-xs text-slate-500">Loading entries...</div>
                ) : (breakdown.data?.rows?.length ?? 0) === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">No entries found for this period.</div>
                ) : breakdownMetric === 'closingStock' ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 uppercase text-slate-500">
                      <tr><th className="px-3 py-2">Product</th><th className="px-3 py-2">Qty</th><th className="px-3 py-2">Purchase Price</th><th className="px-3 py-2">Stock Value</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {breakdown.data.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-medium">{r.name}</td>
                          <td className="px-3 py-2">{r.qty}</td>
                          <td className="px-3 py-2">{inr(r.purchasePrice)}</td>
                          <td className="px-3 py-2 font-semibold">{inr(r.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : breakdownMetric === 'expenses' ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 uppercase text-slate-500">
                      <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Note</th><th className="px-3 py-2">Amount</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {breakdown.data.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2">{new Date(r.date).toLocaleDateString()}</td>
                          <td className="px-3 py-2">{r.method}</td>
                          <td className="px-3 py-2">{r.note}</td>
                          <td className="px-3 py-2 font-semibold">{inr(r.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : breakdownMetric === 'cashAndBank' ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 uppercase text-slate-500">
                      <tr><th className="px-3 py-2">Account</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Opening Balance</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {breakdown.data.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-medium">{r.name}</td>
                          <td className="px-3 py-2">{r.type}</td>
                          <td className="px-3 py-2 font-semibold">{inr(r.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 uppercase text-slate-500">
                      <tr><th className="px-3 py-2">Ref #</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Party</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Due</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {breakdown.data.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-medium">{r.ref}</td>
                          <td className="px-3 py-2">{new Date(r.date).toLocaleDateString()}</td>
                          <td className="px-3 py-2">{r.party}</td>
                          <td className="px-3 py-2">{inr(r.total)}</td>
                          <td className="px-3 py-2">{inr(r.paid)}</td>
                          <td className="px-3 py-2 font-semibold">{inr(r.due)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={openExp} onClose={() => setOpenExp(false)} title="Add Expense" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); addExp.mutate(expForm); }} className="space-y-3 text-sm">
          <div><label className="font-medium">Amount *</label><input type="number" step="0.01" required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Method</label><select value={expForm.method} onChange={(e) => setExpForm({ ...expForm, method: e.target.value })} className="mt-1 w-full rounded border px-3 py-2"><option>CASH</option><option>UPI</option><option>BANK</option></select></div>
          <div><label className="font-medium">Date</label><input type="date" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Note</label><input value={expForm.note} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenExp(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
