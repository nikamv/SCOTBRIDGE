import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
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
    const day = start.getDay(); // 0 = Sun, 1 = Mon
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
    // Indian Financial Year: Apr 1 - Mar 31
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

export default function AccountingPage() {
  const { firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('statements');
  const [preset, setPreset] = useState('all');
  const [customStart, setCustomStart] = useState(() => toIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(() => toIsoDate(new Date()));
  const [openExp, setOpenExp] = useState(false);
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
        title="Accounting & Expenses"
        subtitle="Trial Balance, Profit & Loss, Balance Sheet and Expense tracking"
        action={tab === 'expenses' && <button onClick={() => setOpenExp(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Expense</button>}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPreset(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                preset === k ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
        {[['statements', 'Financial Statements'], ['expenses', 'Expenses']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      {tab === 'statements' && pl && bs && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <div className="rounded-xl border bg-white p-5 space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-semibold text-base">Profit &amp; Loss</h3>
              <span className="text-xs text-slate-500">{periodLabel}</span>
            </div>
            <div className="flex justify-between"><span>Sales Revenue</span><span>{inr(pl.sales ?? pl.income)}</span></div>
            {(startDate || (pl.openingStock ?? 0) > 0) && (
              <div className="flex justify-between"><span>Opening Stock</span><span>{inr(pl.openingStock ?? 0)}</span></div>
            )}
            <div className="flex justify-between"><span>Total Purchases</span><span>{inr(pl.purchases ?? 0)}</span></div>
            <div className="flex justify-between"><span>Less: Closing Stock</span><span>-{inr(pl.closingStock ?? 0)}</span></div>
            <div className="flex justify-between"><span>Cost of Goods Sold (COGS)</span><span>{inr(pl.cogs ?? 0)}</span></div>
            <div className="flex justify-between font-medium border-t pt-1">
              <span>Gross Profit</span>
              <span className={(pl.grossProfit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(pl.grossProfit ?? 0)}</span>
            </div>
            <div className="flex justify-between"><span>Operating Expenses</span><span>{inr(pl.expenses ?? pl.expense)}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold">
              <span>Net Profit</span>
              <span className={(pl.netProfit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}>{inr(pl.netProfit)}</span>
            </div>
          </div>
          <div className="rounded-xl border bg-white p-5 space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-semibold text-base">Balance Sheet</h3>
              <span className="text-xs text-slate-500">{endDate ? `As of ${fmtDisplayDate(endDate)}` : 'As of Today'}</span>
            </div>
            <div className="flex justify-between"><span>Closing Stock Value</span><span>{inr(bs.stockValue ?? 0)}</span></div>
            <div className="flex justify-between"><span>Customer Receivables</span><span>{inr(bs.receivables ?? 0)}</span></div>
            <div className="flex justify-between"><span>Cash &amp; Bank</span><span>{inr(bs.cashAndBank ?? 0)}</span></div>
            <div className="flex justify-between font-medium border-t pt-1"><span>Total Assets</span><span>{inr(bs.assets)}</span></div>
            <div className="flex justify-between"><span>Supplier Payables (Liabilities)</span><span>{inr(bs.liabilities)}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Net Equity &amp; Profit</span><span>{inr(bs.equityAndProfit)}</span></div>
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
