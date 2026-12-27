import { useEffect, useState } from 'react';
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
  const [modal, setModal] = useState(null);
  const [name, setName] = useState('');
  const [isNonGstFirm, setIsNonGstFirm] = useState(false);
  const [form, setForm] = useState(() => emptyForm(activeFirm));

  useEffect(() => {
    if (activeFirm) setForm(emptyForm(activeFirm));
  }, [activeFirm]);

  const maxFirms = tenant?.limits?.maxFirms ?? 1;

  const firms = useQuery({ queryKey: ['erp-firms'], queryFn: () => erpApi('/firms') });
  const branches = useQuery({ queryKey: ['erp-branches', firmScopeId], queryFn: () => erpApi(`/branches${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firms.data?.length) });
  const warehouses = useQuery({ queryKey: ['erp-whs', firmScopeId], queryFn: () => erpApi(`/warehouses${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firms.data?.length) });
  const firmCount = firms.data?.length ?? 0;
  const canCreateFirm = firmCount < maxFirms;

  const updateFirmMut = useMutation({
    mutationFn: (body) => erpApi(`/firms/${activeFirm.id}`, { method: 'PUT', body }),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ['erp-firms'] });
      await reload();
      push('Firm details saved — invoices will use updated details & logo');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const createMut = useMutation({
    mutationFn: ({ path, body }) => erpApi(path, { method: 'POST', body }),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ['erp-firms'] });
      qc.invalidateQueries({ queryKey: ['erp-branches'] });
      qc.invalidateQueries({ queryKey: ['erp-whs'] });
      await reload();
      setModal(null);
      setName('');
      setIsNonGstFirm(false);
      push('Created successfully');
    },
    onError: (e) => push(e.message, 'error'),
  });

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

  const handleSaveFirm = (e) => {
    e.preventDefault();
    if (!activeFirm) return;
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
        ...(activeFirm.settings || {}),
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
        title="Firm Details"
        subtitle="Manage your firms, shop profile, GSTIN, address, bank details and logo shown on invoices"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border px-2.5 py-1.5 text-xs text-slate-500">
              Firms: {firmCount} / {maxFirms}
            </span>
            {canCreateFirm && (
              <button onClick={() => setModal('firms')} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">
                + New Firm
              </button>
            )}
            {firmCount > 0 && (
              <>
                <button onClick={() => setModal('branches')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ New Branch</button>
                <button onClick={() => setModal('warehouses')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ New Warehouse</button>
              </>
            )}
          </div>
        }
      />

      {/* Firms List */}
      <div className="rounded-xl border bg-white p-5 text-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">Your Firms ({firmCount})</h3>
            <p className="text-xs text-slate-500">Select a firm to edit its shop profile, GSTIN, bank details &amp; invoice logo.</p>
          </div>
          {canCreateFirm && (
            <button onClick={() => setModal('firms')} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">
              + Create Firm
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2 pr-3">Firm / Shop Name</th>
                <th className="py-2 pr-3">GSTIN</th>
                <th className="py-2 pr-3">Phone</th>
                <th className="py-2 pr-3">Branches</th>
                <th className="py-2 pr-3">Warehouses</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {firms.data?.map((f) => {
                const isSelected = f.id === firmId;
                return (
                  <tr key={f.id} className={`border-b last:border-0 ${isSelected ? 'bg-blue-50/10' : ''}`}>
                    <td className="py-2.5 pr-3 font-medium">
                      <div className="flex items-center gap-2">
                        {f.logoUrl && <img src={f.logoUrl} alt="" className="h-6 w-6 rounded object-contain bg-white p-0.5" />}
                        <span>{f.name}</span>
                        {f.settings?.isNonGst && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-white">NON-GST</span>
                        )}
                        {isSelected && (
                          <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] text-white">ACTIVE</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{f.gstin || '—'}</td>
                    <td className="py-2.5 pr-3">{f.phone || '—'}</td>
                    <td className="py-2.5 pr-3">{f._count?.branches ?? 0}</td>
                    <td className="py-2.5 pr-3">{f._count?.warehouses ?? 0}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setFirmId(f.id)}
                        disabled={isSelected}
                        className="rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-40"
                      >
                        {isSelected ? 'Editing' : 'Select & Edit'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!firms.data?.length && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No firms created yet.{' '}
                    {canCreateFirm && (
                      <button type="button" onClick={() => setModal('firms')} className="ml-1 font-semibold text-blue-500 underline">
                        Create your first firm
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {activeFirm && (
        <form onSubmit={handleSaveFirm} className="rounded-xl border bg-white p-6 space-y-6 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
            <div>
              <h3 className="text-base font-semibold">Shop / Firm Profile — {activeFirm.name}</h3>
              <p className="text-xs text-slate-500">These details and logo automatically appear on your POS receipts and printed invoices.</p>
            </div>
            <button
              type="submit"
              disabled={updateFirmMut.isPending}
              className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {updateFirmMut.isPending ? 'Saving…' : 'Save Firm Details'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Logo Upload */}
            <div className="rounded-lg border p-4 space-y-3">
              <div className="font-medium text-xs uppercase tracking-wider text-slate-500">Shop / Company Logo</div>
              <div className="flex h-28 items-center justify-center rounded-lg border border-dashed bg-slate-50 p-2">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Firm Logo" className="max-h-24 object-contain" />
                ) : (
                  <span className="text-xs text-slate-400">No logo uploaded</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded border px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
                  Upload Logo
                  <input type="file" accept="image/*" onChange={(e) => handleLogoUpload(e.target.files?.[0])} className="hidden" />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                    className="rounded border px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">PNG/JPG up to 1 MB. Shown in invoice header.</p>
            </div>

            {/* Basic & Tax Info */}
            <div className="lg:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Shop / Firm Name *</label>
                <input required value={form.name} onChange={setField('name')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Tagline / Business Subtitle</label>
                <input placeholder="e.g. Wholesale & Retail Store" value={form.tagline} onChange={setField('tagline')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">GSTIN Number</label>
                <input placeholder="e.g. 27ABCDE1234F1Z5" value={form.gstin} onChange={setField('gstin')} className="w-full rounded border px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">PAN Number</label>
                <input placeholder="e.g. ABCDE1234F" value={form.pan} onChange={setField('pan')} className="w-full rounded border px-3 py-2 uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Phone / Mobile</label>
                <input placeholder="+91 98765 43210" value={form.phone} onChange={setField('phone')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Business Email</label>
                <input type="email" placeholder="billing@yourshop.com" value={form.email} onChange={setField('email')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">License / Registration No.</label>
                <input placeholder="FSSAI / Shop Act / Drug License" value={form.registrationNo} onChange={setField('registrationNo')} className="w-full rounded border px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Website</label>
                <input placeholder="https://yourshop.com" value={form.website} onChange={setField('website')} className="w-full rounded border px-3 py-2" />
              </div>
            </div>
          </div>

          {/* Address & Settings */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t pt-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-500">Shop Address</label>
              <input placeholder="Shop No., Street, Landmark" value={form.address} onChange={setField('address')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">City</label>
              <input placeholder="Pune" value={form.city} onChange={setField('city')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">State</label>
              <input placeholder="Maharashtra" value={form.state} onChange={setField('state')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Pincode</label>
              <input placeholder="411001" value={form.pincode} onChange={setField('pincode')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Financial Year Start</label>
              <select value={form.financialYearStart} onChange={setField('financialYearStart')} className="w-full rounded border px-3 py-2">
                {MONTHS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
              </select>
            </div>
          </div>

          {/* Bank & UPI */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t pt-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Bank Name</label>
              <input placeholder="HDFC / SBI" value={form.bankName} onChange={setField('bankName')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Account Number</label>
              <input placeholder="Account No." value={form.accountNo} onChange={setField('accountNo')} className="w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">IFSC Code</label>
              <input placeholder="HDFC0001234" value={form.ifsc} onChange={setField('ifsc')} className="w-full rounded border px-3 py-2 uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">UPI ID (for Invoice Payments)</label>
              <input placeholder="shop@upi" value={form.upiId} onChange={setField('upiId')} className="w-full rounded border px-3 py-2" />
            </div>
          </div>

          <div className="flex items-center justify-between border-t pt-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={form.isNonGst}
                onChange={(e) => setForm((p) => ({ ...p, isNonGst: e.target.checked }))}
              />
              Non-GST Firm (Hide GSTIN &amp; tax columns on invoices for this firm)
            </label>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        <div className="rounded-xl border bg-white p-5">
          <h3 className="mb-3 font-semibold">Branches (Active Firm)</h3>
          {branches.data?.map((b) => <div key={b.id} className="border-b py-2 font-medium">{b.name}</div>)}
        </div>
        <div className="rounded-xl border bg-white p-5">
          <h3 className="mb-3 font-semibold">Warehouses (Active Firm)</h3>
          {warehouses.data?.map((w) => <div key={w.id} className="border-b py-2 font-medium">{w.name}</div>)}
        </div>
      </div>

      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={`Create ${modal}`} maxWidth="max-w-sm">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate({ path: `/${modal}`, body: modal === 'firms' ? { name, ...(isNonGstFirm ? { settings: { isNonGst: true } } : {}) } : { firmId, name } }); }} className="space-y-3 text-sm">
          <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border px-3 py-2" />
          {modal === 'firms' && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={isNonGstFirm} onChange={(e) => setIsNonGstFirm(e.target.checked)} />
              Non-GST Firm (No GSTIN / Tax-free invoices only)
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModal(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
