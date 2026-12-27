import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

export default function AccountingPage() {
  const { firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('statements');
  const [openExp, setOpenExp] = useState(false);
  const [expForm, setExpForm] = useState({ amount: '', method: 'CASH', note: '', date: new Date().toISOString().slice(0, 10) });

  const fq = firmScopeId ? `?firmId=${firmScopeId}` : '';
  const statements = useQuery({ queryKey: ['erp-stmt', firmScopeId], queryFn: () => erpApi(`/accounts/statements${fq}`), enabled: Boolean(firmId) && tab === 'statements' });
  const expenses = useQuery({ queryKey: ['erp-exp', firmScopeId], queryFn: () => erpApi(`/expenses${fq}`), enabled: Boolean(firmId) && tab === 'expenses' });

  const addExp = useMutation({
    mutationFn: (body) => erpApi('/expenses', { method: 'POST', body: { ...body, firmId } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-exp'] }); setOpenExp(false); push('Expense recorded'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounting & Expenses"
        subtitle="Trial Balance, Profit & Loss, Balance Sheet and Expense tracking"
        action={tab === 'expenses' && <button onClick={() => setOpenExp(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Expense</button>}
      />

      <div className="flex gap-2 border-b text-sm">
        {[['statements', 'Financial Statements'], ['expenses', 'Expenses']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      {tab === 'statements' && statements.data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <div className="rounded-xl border bg-white p-5 space-y-2">
            <h3 className="font-semibold text-base border-b pb-2">Profit &amp; Loss</h3>
            <div className="flex justify-between"><span>Sales Revenue</span><span>{inr(statements.data.profitAndLoss.sales ?? statements.data.profitAndLoss.income)}</span></div>
            <div className="flex justify-between"><span>Total Purchases</span><span>{inr(statements.data.profitAndLoss.purchases ?? 0)}</span></div>
            <div className="flex justify-between"><span>Less: Closing Stock</span><span>-{inr(statements.data.profitAndLoss.closingStock ?? 0)}</span></div>
            <div className="flex justify-between"><span>Cost of Goods Sold (COGS)</span><span>{inr(statements.data.profitAndLoss.cogs ?? 0)}</span></div>
            <div className="flex justify-between font-medium border-t pt-1"><span>Gross Profit</span><span>{inr(statements.data.profitAndLoss.grossProfit ?? 0)}</span></div>
            <div className="flex justify-between"><span>Operating Expenses</span><span>{inr(statements.data.profitAndLoss.expenses ?? statements.data.profitAndLoss.expense)}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Net Profit</span><span>{inr(statements.data.profitAndLoss.netProfit)}</span></div>
          </div>
          <div className="rounded-xl border bg-white p-5 space-y-2">
            <h3 className="font-semibold text-base border-b pb-2">Balance Sheet</h3>
            <div className="flex justify-between"><span>Closing Stock Value</span><span>{inr(statements.data.balanceSheet.stockValue ?? 0)}</span></div>
            <div className="flex justify-between"><span>Customer Receivables</span><span>{inr(statements.data.balanceSheet.receivables ?? 0)}</span></div>
            <div className="flex justify-between"><span>Cash &amp; Bank</span><span>{inr(statements.data.balanceSheet.cashAndBank ?? 0)}</span></div>
            <div className="flex justify-between font-medium border-t pt-1"><span>Total Assets</span><span>{inr(statements.data.balanceSheet.assets)}</span></div>
            <div className="flex justify-between"><span>Supplier Payables (Liabilities)</span><span>{inr(statements.data.balanceSheet.liabilities)}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Net Equity &amp; Profit</span><span>{inr(statements.data.balanceSheet.equityAndProfit)}</span></div>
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
