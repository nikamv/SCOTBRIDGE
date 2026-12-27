import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader } from '../components/UI.jsx';

const MONTHS = [
  [1, 'January'], [2, 'February'], [3, 'March'], [4, 'April'], [5, 'May'], [6, 'June'],
  [7, 'July'], [8, 'August'], [9, 'September'], [10, 'October'], [11, 'November'], [12, 'December'],
];

const emptyForm = (f) => ({
  name: f?.name || '',
  gstin: f?.gstin || '',
  pan: f?.pan || '',
  phone: f?.phone || '',
  email: f?.email || '',
  address: f?.address || '',
  logoUrl: f?.logoUrl || '',
  financialYearStart: f?.financialYearStart || 4,
  tagline: f?.settings?.tagline || '',
  city: f?.settings?.city || '',
  state: f?.settings?.state || '',
  pincode: f?.settings?.pincode || '',
  website: f?.settings?.website || '',
  registrationNo: f?.settings?.registrationNo || '',
  bankName: f?.settings?.bankName || '',
  accountNo: f?.settings?.accountNo || '',
  ifsc: f?.settings?.ifsc || '',
  upiId: f?.settings?.upiId || '',
  isNonGst: Boolean(f?.settings?.isNonGst),
});

export default function FirmsPage() {
  const { firmId, firmScopeId, setFirmId, activeFirm, tenant, reload } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', gstin: '', phone: '', email: '', address: '', isNonGst: false });

  const [editFirm, setEditFirm] = useState(null);
  const [editTab, setEditTab] = useState('basic');
  const [form, setForm] = useState(() => emptyForm(null));

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [subModal, setSubModal] = useState(null); // 'branches' | 'warehouses'
  const [subName, setSubName] = useState('');

  const maxFirms = tenant?.limits?.maxFirms ?? 1;
  const firms = useQuery({ queryKey: ['erp-firms'], queryFn: () => erpApi('/firms') });
  const firmList = firms.data || [];
  const firmCount = firmList.length;
  const canCreateFirm = firmCount < maxFirms;

  const branches = useQuery({
    queryKey: ['erp-branches', firmScopeId],
    queryFn: () => erpApi(`/branches${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: firmCount > 0,
  });
  const warehouses = useQuery({
    queryKey: ['erp-whs', firmScopeId],
    queryFn: () => erpApi(`/warehouses${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: firmCount > 0,
  });

  const invalidateAll = async () => {
    qc.invalidateQueries({ queryKey: ['erp-firms'] });
    qc.invalidateQueries({ queryKey: ['erp-branches'] });
    qc.invalidateQueries({ queryKey: ['erp-whs'] });
    await reload();
  };

  const createFirmMut = useMutation({
    mutationFn: (body) => erpApi('/firms', { method: 'POST', body }),
    onSuccess: async (created) => {
      await invalidateAll();
      setFirmId(created.id);
      setCreateOpen(false);
      setCreateForm({ name: '', gstin: '', phone: '', email: '', address: '', isNonGst: false });
      push('Firm created');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updateFirmMut = useMutation({
    mutationFn: (body) => erpApi(`/firms/${editFirm.id}`, { method: 'PUT', body }),
    onSuccess: async () => {
      await invalidateAll();
      setEditFirm(null);
      push('Firm details updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteFirmMut = useMutation({
    mutationFn: (id) => erpApi(`/firms/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidateAll();
      setDeleteTarget(null);
      push('Firm and all related data deleted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const createSubMut = useMutation({
    mutationFn: ({ path, body }) => erpApi(path, { method: 'POST', body }),
    onSuccess: async () => {
      await invalidateAll();
      setSubModal(null);
      setSubName('');
      push('Created successfully');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const openEdit = (f) => {
    setEditFirm(f);
    setEditTab('basic');
    setForm(emptyForm(f));
  };

  const handleLogoUpload = (file) => {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      push('Logo image must be under 1 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((p) => ({ ...p, logoUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editFirm) return;
    updateFirmMut.mutate({
      name: form.name.trim(),
      gstin: form.gstin.trim() || null,
      pan: form.pan.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      logoUrl: form.logoUrl || null,
      financialYearStart: Number(form.financialYearStart) || 4,
      settings: {
        ...(editFirm.settings || {}),
        tagline: form.tagline.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        website: form.website.trim(),
        registrationNo: form.registrationNo.trim(),
        bankName: form.bankName.trim(),
        accountNo: form.accountNo.trim(),
        ifsc: form.ifsc.trim(),
        upiId: form.upiId.trim(),
        isNonGst: form.isNonGst,
      },
    });
  };

  const setField = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Firms & Branches"
        subtitle="Create, edit or delete your business firms, GST details, invoice logo, branches & warehouses"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border px-2.5 py-1.5 text-xs text-slate-500">
              Firms: {firmCount} / {maxFirms}
            </span>
            <button
              onClick={() => setCreateOpen(true)}
              disabled={!canCreateFirm}
              title={canCreateFirm ? 'Create a new firm' : `Firm limit (${maxFirms}) reached`}
              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              + Create Firm
            </button>
          </div>
        }
      />

      {/* Firms CRUD Table */}
      <div className="rounded-xl border bg-white p-5 text-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2.5 pr-3">Firm / Shop</th>
                <th className="py-2.5 pr-3">GSTIN</th>
                <th className="py-2.5 pr-3">Phone &amp; Email</th>
                <th className="py-2.5 pr-3">Address</th>
                <th className="py-2.5 pr-3">Branches / Warehouses</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {firmList.map((f) => {
                const isActive = f.id === firmId;
                return (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="py-3 pr-3 font-medium">
                      <div className="flex items-center gap-2">
                        {f.logoUrl && <img src={f.logoUrl} alt="" className="h-7 w-7 rounded border bg-white object-contain p-0.5" />}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold">{f.name}</span>
                            {f.settings?.isNonGst && (
                              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-white">NON-GST</span>
                            )}
                            {isActive && (
                              <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] text-white">SELECTED</span>
                            )}
                          </div>
                          {f.settings?.tagline && <div className="text-[11px] text-slate-400">{f.settings.tagline}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono">{f.gstin || '—'}</td>
                    <td className="py-3 pr-3">
                      <div>{f.phone || '—'}</div>
                      <div className="text-slate-400">{f.email || ''}</div>
                    </td>
                    <td className="py-3 pr-3 max-w-[200px] truncate text-slate-500">
                      {[f.address, f.settings?.city, f.settings?.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="py-3 pr-3">
                      {f._count?.branches ?? 0} Branches • {f._count?.warehouses ?? 0} Warehouses
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => setFirmId(f.id)}
                            className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                          >
                            Select
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(f)}
                          className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(f)}
                          className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!firmList.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No firms created yet.{' '}
                    {canCreateFirm && (
                      <button type="button" onClick={() => setCreateOpen(true)} className="ml-1 font-semibold text-blue-500 underline">
                        Click + Create Firm to get started
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Branches & Warehouses for Active Firm */}
      {firmCount > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <div className="rounded-xl border bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Branches ({activeFirm?.name || 'All'})</h3>
              <button onClick={() => setSubModal('branches')} className="rounded border px-2.5 py-1 text-xs font-medium">
                + New Branch
              </button>
            </div>
            {branches.data?.map((b) => (
              <div key={b.id} className="border-b py-2 text-xs font-medium last:border-0">
                {b.name} {b.code && <span className="ml-1 text-slate-400">({b.code})</span>}
              </div>
            ))}
            {!branches.data?.length && <div className="text-xs text-slate-400">No branches yet.</div>}
          </div>

          <div className="rounded-xl border bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Warehouses ({activeFirm?.name || 'All'})</h3>
              <button onClick={() => setSubModal('warehouses')} className="rounded border px-2.5 py-1 text-xs font-medium">
                + New Warehouse
              </button>
            </div>
            {warehouses.data?.map((w) => (
              <div key={w.id} className="border-b py-2 text-xs font-medium last:border-0">{w.name}</div>
            ))}
            {!warehouses.data?.length && <div className="text-xs text-slate-400">No warehouses yet.</div>}
          </div>
        </div>
      )}

      {/* Create Firm Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Firm" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createFirmMut.mutate({
              name: createForm.name.trim(),
              gstin: createForm.gstin.trim() || null,
              phone: createForm.phone.trim() || null,
              email: createForm.email.trim() || null,
              address: createForm.address.trim() || null,
              ...(createForm.isNonGst ? { settings: { isNonGst: true } } : {}),
            });
          }}
          className="space-y-3 text-sm"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Shop / Firm Name *</label>
            <input required placeholder="e.g. ABC Medical Store" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} className="w-full rounded border px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">GSTIN</label>
              <input placeholder="27ABCDE1234F1Z5" value={createForm.gstin} onChange={(e) => setCreateForm({ ...createForm, gstin: e.target.value })} className="w-full rounded border px-3 py-2 uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Phone</label>
              <input placeholder="+91 98765 43210" value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} className="w-full rounded border px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Business Email</label>
            <input type="email" placeholder="billing@shop.com" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Shop Address</label>
            <input placeholder="Shop No., Street, City" value={createForm.address} onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })} className="w-full rounded border px-3 py-2" />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={createForm.isNonGst} onChange={(e) => setCreateForm({ ...createForm, isNonGst: e.target.checked })} />
            Non-GST Firm (No GSTIN / Tax-free invoices only)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createFirmMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {createFirmMut.isPending ? 'Creating…' : 'Create Firm'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Firm Modal (3 Simple Tabs) */}
      <Modal open={Boolean(editFirm)} onClose={() => setEditFirm(null)} title={`Edit Firm — ${editFirm?.name || ''}`} maxWidth="max-w-2xl">
        <form onSubmit={handleSaveEdit} className="space-y-4 text-sm">
          <div className="flex gap-2 border-b text-xs">
            {[['basic', '1. Basic & Tax'], ['address', '2. Address & Logo'], ['bank', '3. Bank & UPI']].map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setEditTab(k)}
                className={`border-b-2 px-3 py-2 font-medium ${editTab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}
              >
                {l}
              </button>
            ))}
          </div>

          {editTab === 'basic' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Shop / Firm Name *</label>
                <input required value={form.name} onChange={setField('name')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Tagline / Subtitle</label>
                <input placeholder="e.g. Wholesale & Retail Store" value={form.tagline} onChange={setField('tagline')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">GSTIN Number</label>
                <input placeholder="27ABCDE1234F1Z5" value={form.gstin} onChange={setField('gstin')} className="w-full rounded border px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">PAN Number</label>
                <input placeholder="ABCDE1234F" value={form.pan} onChange={setField('pan')} className="w-full rounded border px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Phone / Mobile</label>
                <input value={form.phone} onChange={setField('phone')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Business Email</label>
                <input type="email" value={form.email} onChange={setField('email')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">License / Registration No.</label>
                <input placeholder="FSSAI / Shop Act / Drug License" value={form.registrationNo} onChange={setField('registrationNo')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Financial Year Start</label>
                <select value={form.financialYearStart} onChange={setField('financialYearStart')} className="w-full rounded border px-3 py-2">
                  {MONTHS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
                </select>
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 pt-1 text-xs text-slate-600">
                <input type="checkbox" checked={form.isNonGst} onChange={(e) => setForm((p) => ({ ...p, isNonGst: e.target.checked }))} />
                Non-GST Firm (Hide GSTIN &amp; tax columns on invoices)
              </label>
            </div>
          )}

          {editTab === 'address' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 rounded-lg border p-3">
                <div className="flex h-20 w-28 items-center justify-center rounded border border-dashed bg-slate-50 p-1">
                  {form.logoUrl ? <img src={form.logoUrl} alt="Logo" className="max-h-16 object-contain" /> : <span className="text-[11px] text-slate-400">No logo</span>}
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium">Shop Logo (shown on invoices)</div>
                  <div className="flex gap-2">
                    <label className="cursor-pointer rounded border px-3 py-1 text-xs font-medium hover:bg-slate-50">
                      Upload Logo
                      <input type="file" accept="image/*" onChange={(e) => handleLogoUpload(e.target.files?.[0])} className="hidden" />
                    </label>
                    {form.logoUrl && (
                      <button type="button" onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))} className="rounded border px-3 py-1 text-xs text-red-600">Remove</button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-500">Shop Address</label>
                  <input value={form.address} onChange={setField('address')} className="w-full rounded border px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">City</label>
                  <input value={form.city} onChange={setField('city')} className="w-full rounded border px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">State</label>
                  <input value={form.state} onChange={setField('state')} className="w-full rounded border px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Pincode</label>
                  <input value={form.pincode} onChange={setField('pincode')} className="w-full rounded border px-3 py-2" />
                </div>
              </div>
            </div>
          )}

          {editTab === 'bank' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Bank Name</label>
                <input placeholder="HDFC / SBI" value={form.bankName} onChange={setField('bankName')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Account Number</label>
                <input value={form.accountNo} onChange={setField('accountNo')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">IFSC Code</label>
                <input value={form.ifsc} onChange={setField('ifsc')} className="w-full rounded border px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">UPI ID</label>
                <input placeholder="shop@upi" value={form.upiId} onChange={setField('upiId')} className="w-full rounded border px-3 py-2" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">Website</label>
                <input placeholder="https://yourshop.com" value={form.website} onChange={setField('website')} className="w-full rounded border px-3 py-2" />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <button type="button" onClick={() => setEditFirm(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={updateFirmMut.isPending} className="rounded bg-blue-600 px-5 py-2 font-semibold text-white">
              {updateFirmMut.isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Firm Confirmation Modal */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Delete Firm Permanently" maxWidth="max-w-md">
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            Warning: Deleting <strong>{deleteTarget?.name}</strong> will permanently delete ALL data belonging to this firm — branches, warehouses, products, stock, sales, purchases, customers, suppliers, and accounting records.
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="rounded border px-4 py-2">Cancel</button>
            <button
              type="button"
              disabled={deleteFirmMut.isPending}
              onClick={() => deleteFirmMut.mutate(deleteTarget.id)}
              className="rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
            >
              {deleteFirmMut.isPending ? 'Deleting…' : 'Delete Firm & All Data'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Create Branch / Warehouse Modal */}
      <Modal open={Boolean(subModal)} onClose={() => setSubModal(null)} title={`Create ${subModal === 'branches' ? 'Branch' : 'Warehouse'}`} maxWidth="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSubMut.mutate({ path: `/${subModal}`, body: { firmId, name: subName } });
          }}
          className="space-y-3 text-sm"
        >
          <input required placeholder="Name" value={subName} onChange={(e) => setSubName(e.target.value)} className="w-full rounded border px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSubModal(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
