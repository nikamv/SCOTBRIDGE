import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

export default function PartiesPage() {
  const { firmId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('customers');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', mobile: '', email: '', gstin: '', address: '', openingBalance: 0, creditLimit: 0 });

  const customers = useQuery({ queryKey: ['erp-customers', firmId], queryFn: () => erpApi(`/customers?firmId=${firmId}&pageSize=100`), enabled: Boolean(firmId) && tab === 'customers' });
  const suppliers = useQuery({ queryKey: ['erp-suppliers', firmId], queryFn: () => erpApi(`/suppliers?firmId=${firmId}&pageSize=100`), enabled: Boolean(firmId) && tab === 'suppliers' });

  const createMut = useMutation({
    mutationFn: (body) => erpApi(`/${tab}`, { method: 'POST', body: { ...body, firmId, email: body.email || null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: [`erp-${tab}`] }); setOpen(false); push('Saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const rows = (tab === 'customers' ? customers.data?.items : suppliers.data?.items) || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers & Suppliers"
        subtitle="Manage party profiles, GSTIN, credit limits and opening balances"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add {tab === 'customers' ? 'Customer' : 'Supplier'}</button>}
      />

      <div className="flex gap-2 border-b text-sm">
        {['customers', 'suppliers'].map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium capitalize ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{k}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Mobile</th><th className="px-4 py-3">GSTIN</th><th className="px-4 py-3">Opening</th><th className="px-4 py-3">Credit Limit</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">{r.name}<div className="text-xs text-slate-500">{r.email || ''}</div></td>
                <td className="px-4 py-3">{r.mobile || '—'}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.gstin || '—'}</td>
                <td className="px-4 py-3">{inr(r.openingBalance)}</td>
                <td className="px-4 py-3">{inr(r.creditLimit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={`Add ${tab === 'customers' ? 'Customer' : 'Supplier'}`} maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3 text-sm">
          <div><label className="font-medium">Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Mobile</label><input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">GSTIN</label><input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs">Opening Balance</label><input type="number" step="0.01" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
            <div><label className="text-xs">Credit Limit</label><input type="number" step="0.01" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
