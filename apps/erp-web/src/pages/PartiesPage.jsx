import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

const emptyParty = () => ({
  name: '',
  contactPerson: '',
  mobile: '',
  email: '',
  gstin: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  paymentTerms: 'Immediate / Cash',
  notes: '',
  openingBalance: 0,
  creditLimit: 0,
});

export default function PartiesPage({ mode = 'customers' }) {
  const { firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyParty);

  const isCustomers = mode === 'customers';
  const label = isCustomers ? 'Customer' : 'Supplier';

  const list = useQuery({
    queryKey: [`erp-${mode}`, firmScopeId, search],
    queryFn: () =>
      erpApi(`/${mode}?${firmScopeId ? `firmId=${firmScopeId}&` : ''}${search ? `search=${encodeURIComponent(search)}&` : ''}pageSize=100`),
    enabled: Boolean(firmId),
  });

  const saveMut = useMutation({
    mutationFn: (body) =>
      editing
        ? erpApi(`/${mode}/${editing.id}`, { method: 'PUT', body })
        : erpApi(`/${mode}`, { method: 'POST', body: { ...body, firmId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [`erp-${mode}`] });
      setOpen(false);
      setEditing(null);
      setForm(emptyParty());
      push(`${label} ${editing ? 'updated' : 'saved'}`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyParty());
    setOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({
      ...emptyParty(),
      name: r.name || '',
      mobile: r.mobile || '',
      email: r.email || '',
      gstin: r.gstin || '',
      address: r.address || '',
      openingBalance: r.openingBalance ?? 0,
      creditLimit: r.creditLimit ?? 0,
    });
    setOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const locParts = [form.address.trim(), form.city.trim(), form.state.trim(), form.pincode.trim()].filter(Boolean);
    const metaParts = [];
    if (!isCustomers && form.contactPerson.trim()) metaParts.push(`Contact: ${form.contactPerson.trim()}`);
    if (!isCustomers && form.paymentTerms && form.paymentTerms !== 'Immediate / Cash') metaParts.push(`Terms: ${form.paymentTerms}`);
    if (!isCustomers && form.notes.trim()) metaParts.push(form.notes.trim());
    const fullAddress = [locParts.join(', '), metaParts.join(' | ')].filter(Boolean).join(' — ');

    saveMut.mutate({
      name: form.name.trim(),
      mobile: form.mobile.trim() || null,
      email: form.email.trim() || null,
      gstin: form.gstin.trim() || null,
      address: fullAddress || null,
      ...(isCustomers
        ? { openingBalance: Number(form.openingBalance || 0), creditLimit: Number(form.creditLimit || 0) }
        : {}),
    });
  };

  const setF = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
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
        action={<button onClick={openCreate} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add {label}</button>}
      />

      <input
        placeholder={`Search ${label.toLowerCase()}s by name...`}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-sm rounded-lg border bg-white px-3 py-2 text-sm"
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
                <th className="px-4 py-3">Address &amp; Details</th>
              )}
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">
                  <div>{r.name}</div>
                  <div className="text-xs text-slate-500">{r.email || ''}</div>
                </td>
                <td className="px-4 py-3">{r.mobile || '—'}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.gstin || '—'}</td>
                {isCustomers ? (
                  <>
                    <td className="px-4 py-3">{inr(r.openingBalance)}</td>
                    <td className="px-4 py-3">{inr(r.creditLimit)}</td>
                  </>
                ) : (
                  <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">{r.address || '—'}</td>
                )}
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(r)} className="rounded border px-2.5 py-1 text-xs font-medium">
                    Edit
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={isCustomers ? 6 : 5} className="px-4 py-6 text-center text-slate-500">
                  No {label.toLowerCase()}s yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => { setOpen(false); setEditing(null); }} title={`${editing ? 'Edit' : 'Add'} ${label}`} maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {/* Organization & Contact */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isCustomers ? 'Customer & Contact Details' : 'Supplier / Organization Details'}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={isCustomers ? 'sm:col-span-2' : ''}>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {isCustomers ? 'Customer Name *' : 'Supplier / Organization Name *'}
                </label>
                <input required placeholder={isCustomers ? 'e.g. Rahul Traders' : 'e.g. Mahavir Wholesale Distributors'} value={form.name} onChange={setF('name')} className="w-full rounded border px-3 py-2" />
              </div>
              {!isCustomers && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Contact Person</label>
                  <input placeholder="e.g. Ramesh Shah" value={form.contactPerson} onChange={setF('contactPerson')} className="w-full rounded border px-3 py-2" />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Mobile Number</label>
                <input placeholder="+91 98765 43210" value={form.mobile} onChange={setF('mobile')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Email</label>
                <input type="email" placeholder="accounts@company.com" value={form.email} onChange={setF('email')} className="w-full rounded border px-3 py-2" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">GSTIN (optional)</label>
                <input placeholder="27ABCDE1234F1Z5" value={form.gstin} onChange={setF('gstin')} className="w-full rounded border px-3 py-2 font-mono uppercase" />
              </div>
            </div>
          </div>

          {/* Address & Location */}
          <div className="space-y-3 border-t pt-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Address &amp; Location</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-slate-500">Street / Shop Address</label>
                <input placeholder="Shop / Plot No., Market, Street" value={form.address} onChange={setF('address')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">City</label>
                <input placeholder="Pune" value={form.city} onChange={setF('city')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">State</label>
                <input placeholder="Maharashtra" value={form.state} onChange={setF('state')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Pincode</label>
                <input placeholder="411001" value={form.pincode} onChange={setF('pincode')} className="w-full rounded border px-3 py-2" />
              </div>
            </div>
          </div>

          {/* Payment Terms / Credit */}
          {isCustomers ? (
            <div className="grid grid-cols-2 gap-3 border-t pt-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Opening Balance</label>
                <input type="number" step="0.01" value={form.openingBalance} onChange={setF('openingBalance')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Credit Limit</label>
                <input type="number" step="0.01" value={form.creditLimit} onChange={setF('creditLimit')} className="w-full rounded border px-3 py-2" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Payment Terms</label>
                <select value={form.paymentTerms} onChange={setF('paymentTerms')} className="w-full rounded border px-3 py-2">
                  <option value="Immediate / Cash">Immediate / Cash</option>
                  <option value="Net 7 Days">Net 7 Days</option>
                  <option value="Net 15 Days">Net 15 Days</option>
                  <option value="Net 30 Days">Net 30 Days</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Bank / UPI / Notes</label>
                <input placeholder="e.g. UPI: mahavir@upi or delivery notes" value={form.notes} onChange={setF('notes')} className="w-full rounded border px-3 py-2" />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <button type="button" onClick={() => { setOpen(false); setEditing(null); }} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded bg-blue-600 px-5 py-2 font-semibold text-white">
              {saveMut.isPending ? 'Saving…' : editing ? `Update ${label}` : `Save ${label}`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
