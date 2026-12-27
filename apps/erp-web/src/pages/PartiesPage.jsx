import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

export default function PartiesPage({ mode = 'customers' }) {
  const { firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', mobile: '', email: '', gstin: '', address: '', openingBalance: 0, creditLimit: 0 });

  const isCustomers = mode === 'customers';
  const label = isCustomers ? 'Customer' : 'Supplier';

  const list = useQuery({
    queryKey: [`erp-${mode}`, firmScopeId],
    queryFn: () => erpApi(`/${mode}?${firmScopeId ? `firmId=${firmScopeId}&` : ''}pageSize=100`),
    enabled: Boolean(firmId),
  });

  const createMut = useMutation({
    mutationFn: (body) => erpApi(`/${mode}`, { method: 'POST', body: { ...body, firmId, email: body.email || null } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [`erp-${mode}`] });
      setOpen(false);
      setForm({ name: '', mobile: '', email: '', gstin: '', address: '', openingBalance: 0, creditLimit: 0 });
      push(`${label} saved`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const rows = list.data?.items || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${label}s`}
        subtitle={
          isCustomers
            ? 'Manage customer profiles, GSTIN, credit limits and opening balances'
            : 'Manage supplier / organization profiles, GSTIN, contact details and address'
        }
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add {label}</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{isCustomers ? 'Name' : 'Supplier / Org Name'}</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">GSTIN</th>
              {isCustomers ? (
                <>
                  <th className="px-4 py-3">Opening</th>
                  <th className="px-4 py-3">Credit Limit</th>
                </>
              ) : (
                <th className="px-4 py-3">Address</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">{r.name}<div className="text-xs text-slate-500">{r.email || ''}</div></td>
                <td className="px-4 py-3">{r.mobile || '—'}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.gstin || '—'}</td>
                {isCustomers ? (
                  <>
                    <td className="px-4 py-3">{inr(r.openingBalance)}</td>
                    <td className="px-4 py-3">{inr(r.creditLimit)}</td>
                  </>
                ) : (
                  <td className="px-4 py-3 text-xs text-slate-500">{r.address || '—'}</td>
                )}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={isCustomers ? 5 : 4} className="px-4 py-6 text-center text-slate-500">No {label.toLowerCase()}s yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={`Add ${label}`} maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3 text-sm">
          <div>
            <label className="font-medium">{isCustomers ? 'Name *' : 'Supplier / Organization Name *'}</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>
          <div><label className="font-medium">Mobile</label><input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">GSTIN <span className="text-xs text-slate-400">(optional)</span></label><input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono uppercase" /></div>
          {!isCustomers && (
            <div><label className="font-medium">Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          )}
          {isCustomers && (
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs">Opening Balance</label><input type="number" step="0.01" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
              <div><label className="text-xs">Credit Limit</label><input type="number" step="0.01" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
