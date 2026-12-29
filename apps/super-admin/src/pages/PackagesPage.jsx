import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ERP_MODULE_CATALOG } from '@scotbridge/shared';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge, paginateArray } from '../components/UI.jsx';

const CORE_KEYS = ERP_MODULE_CATALOG.filter((m) => m.core).map((m) => m.key);
const ADDON_MODULES = ERP_MODULE_CATALOG.filter((m) => !m.core);

const DEFAULT_FORM = {
  name: '',
  description: '',
  price: 0,
  enabledModules: CORE_KEYS,
  mobileAppAccess: true,
  isActive: true,
  limits: {
    maxFirms: 1,
    maxBranches: 2,
    maxStaff: 10,
    maxProducts: 1000,
    maxWarehouses: 1,
    maxStorageMb: 1024,
    maxDevices: 5,
  },
};

export default function PackagesPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 6;
  const [editingId, setEditingId] = useState(null);
  const [quotePkg, setQuotePkg] = useState(null);
  const [quoteCustomer, setQuoteCustomer] = useState('');
  const [form, setForm] = useState(DEFAULT_FORM);

  const packages = useQuery({ queryKey: ['sa-packages'], queryFn: () => api('/packages') });

  const saveMut = useMutation({
    mutationFn: () =>
      editingId
        ? api(`/packages/${editingId}`, { method: 'PUT', body: form })
        : api('/packages', { method: 'POST', body: form }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-packages'] });
      setModalOpen(false);
      setEditingId(null);
      setForm(DEFAULT_FORM);
      push('Package saved');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api(`/packages/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-packages'] }); push('Package deleted'); },
    onError: (e) => push(e.message, 'error'),
  });

  const toggleModule = (key) => {
    setForm((prev) => ({
      ...prev,
      enabledModules: prev.enabledModules.includes(key)
        ? prev.enabledModules.filter((x) => x !== key)
        : [...prev.enabledModules, key],
    }));
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      description: p.description || '',
      price: p.price,
      enabledModules: p.enabledModules || [],
      mobileAppAccess: p.mobileAppAccess,
      isActive: p.isActive,
      limits: { ...DEFAULT_FORM.limits, ...(p.limits || {}) },
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Packages & Quotations"
        subtitle="Build feature packages with module toggle switches, limits & pricing, attach to customers and download Quotation PDFs"
        action={
          <button
            onClick={() => { setEditingId(null); setForm(DEFAULT_FORM); setModalOpen(true); }}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            + Create Package
          </button>
        }
      />

      {(() => {
        const pagedPkgs = paginateArray(packages.data, page, pageSize);
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {pagedPkgs.items.map((p) => (
          <div key={p.id} className="flex flex-col justify-between rounded-xl border bg-white p-5 text-sm">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold">{p.name}</h3>
                  <div className="text-xs text-slate-500">{p.description || 'Custom ERP package'}</div>
                </div>
                <StatusBadge status={p.isActive ? 'ACTIVE' : 'INACTIVE'} />
              </div>

              <div className="mt-3 text-2xl font-bold text-blue-600">
                ₹{Number(p.price).toLocaleString('en-IN')}
              </div>

              <div className="mt-3 rounded border p-2.5 text-xs space-y-1">
                <div><strong>Firms:</strong> {p.limits?.maxFirms} • <strong>Branches:</strong> {p.limits?.maxBranches} • <strong>Staff:</strong> {p.limits?.maxStaff}</div>
                <div><strong>Products:</strong> {p.limits?.maxProducts} • <strong>Warehouses:</strong> {p.limits?.maxWarehouses} • <strong>Mobile:</strong> {p.mobileAppAccess ? 'Yes' : 'No'}</div>
              </div>

              <div className="mt-3">
                <div className="text-xs font-semibold text-slate-500 mb-1.5">
                  Enabled Modules ({p.enabledModules?.length || 0} / {ERP_MODULE_CATALOG.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.enabledModules?.map((k) => {
                    const m = ERP_MODULE_CATALOG.find((x) => x.key === k);
                    return (
                      <span key={k} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {m?.label || k}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
              <span className="text-slate-500">{p._count?.tenants || 0} customers</span>
              <div className="flex gap-2">
                <button onClick={() => setQuotePkg(p)} className="rounded bg-emerald-600 px-2.5 py-1 text-white font-medium">
                  Quotation PDF
                </button>
                <button onClick={() => openEdit(p)} className="rounded border px-2.5 py-1">Edit</button>
                <button onClick={() => deleteMut.mutate(p.id)} className="rounded border px-2.5 py-1 text-red-600">Delete</button>
              </div>
            </div>
          </div>
              ))}
              {pagedPkgs.total === 0 && (
                <div className="col-span-full rounded-xl border bg-white p-8 text-center text-sm text-slate-500">
                  No packages created yet. Click <strong>+ Create Package</strong> to build your first module bundle &amp; quotation.
                </div>
              )}
            </div>
            <div className="rounded-xl border bg-white">
              <Pagination page={pagedPkgs.page} totalPages={pagedPkgs.totalPages} total={pagedPkgs.total} pageSize={pageSize} onPageChange={setPage} />
            </div>
          </div>
        );
      })()}

      {/* Create / Edit Package Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Package' : 'Create Feature Package'} maxWidth="max-w-3xl">
        <form onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="font-medium">Package Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Men's Wear Pro" className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Package Price (₹)</label>
              <input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div className="sm:col-span-3">
              <label className="font-medium">Description</label>
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
          </div>

          <div className="border-t pt-3 space-y-3">
            <div className="rounded-lg border p-3 text-xs">
              <div className="font-semibold mb-1.5">Basic Billing (Default Included)</div>
              <div className="flex flex-wrap gap-1.5">
                {ERP_MODULE_CATALOG.filter((m) => m.core).map((m) => (
                  <span key={m.key} className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">
                    ✓ {m.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold">Independent Add-On Modules (Toggle Access)</span>
              <div className="space-x-2 text-xs">
                <button type="button" onClick={() => setForm({ ...form, enabledModules: ERP_MODULE_CATALOG.map((m) => m.key) })} className="text-blue-600 underline">Enable All Add-Ons</button>
                <button type="button" onClick={() => setForm({ ...form, enabledModules: CORE_KEYS })} className="text-slate-500 underline">Basic Billing Only</button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ADDON_MODULES.map((m) => {
                const on = form.enabledModules.includes(m.key);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleModule(m.key)}
                    className={`flex items-center justify-between rounded-lg border p-2.5 text-left transition ${
                      on ? 'border-blue-600 bg-blue-50/40' : 'opacity-65'
                    }`}
                  >
                    <div className="pr-2">
                      <div className="text-xs font-semibold">{m.label}</div>
                      <div className="text-[11px] text-slate-500">{m.desc}</div>
                    </div>
                    <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${on ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'}`}>
                      <span className="h-4 w-4 rounded-full bg-white shadow" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t pt-3">
            <div className="mb-2 font-semibold">Firm, Branch &amp; Resource Limits</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.keys(DEFAULT_FORM.limits).map((k) => (
                <div key={k}>
                  <label className="text-xs text-slate-500">{k}</label>
                  <input
                    type="number"
                    min={1}
                    value={form.limits[k]}
                    onChange={(e) => setForm({ ...form, limits: { ...form.limits, [k]: Number(e.target.value) } })}
                    className="w-full rounded border px-2 py-1"
                  />
                </div>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.mobileAppAccess} onChange={(e) => setForm({ ...form, mobileAppAccess: e.target.checked })} />
              Include Mobile App Access
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {saveMut.isPending ? 'Saving...' : 'Save Package'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quotation PDF Preview & Print Modal */}
      <Modal open={Boolean(quotePkg)} onClose={() => setQuotePkg(null)} title={`Quotation – ${quotePkg?.name || ''}`} maxWidth="max-w-3xl">
        {quotePkg && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">Prepared For (Customer / Prospect):</label>
              <input
                placeholder="Enter customer or business name..."
                value={quoteCustomer}
                onChange={(e) => setQuoteCustomer(e.target.value)}
                className="flex-1 rounded border px-2.5 py-1 text-xs"
              />
            </div>

            <div className="rounded-lg border bg-white p-6 text-slate-900 space-y-4">
              <div className="flex justify-between border-b pb-4">
                <div>
                  <div className="text-xl font-bold text-slate-900">SCOTBRIDGE</div>
                  <div className="text-xs text-slate-500">Multi-Industry SaaS ERP Platform</div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-base font-bold uppercase text-blue-600">Quotation</div>
                  <div>Date: {new Date().toLocaleDateString()}</div>
                  {quoteCustomer && <div>To: <strong>{quoteCustomer}</strong></div>}
                </div>
              </div>

              <div>
                <div className="font-bold text-base">{quotePkg.name}</div>
                <div className="text-xs text-slate-600">{quotePkg.description}</div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase text-slate-500">Included Modules &amp; Functionalities</div>
                <table className="w-full border text-xs">
                  <thead><tr className="bg-slate-100"><th className="p-2 text-left">Module</th><th className="p-2 text-left">Description</th><th className="p-2 text-center">Included</th></tr></thead>
                  <tbody>
                    {ERP_MODULE_CATALOG.map((m) => {
                      const inc = quotePkg.enabledModules?.includes(m.key);
                      return (
                        <tr key={m.key} className="border-t">
                          <td className="p-1.5 font-medium">{m.label}</td>
                          <td className="p-1.5 text-slate-600">{m.desc}</td>
                          <td className="p-1.5 text-center font-semibold">{inc ? '✓ Yes' : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between border-t pt-3 text-xs">
                <div>
                  <strong>Limits:</strong> {quotePkg.limits?.maxFirms} Firms, {quotePkg.limits?.maxBranches} Branches, {quotePkg.limits?.maxStaff} Staff, {quotePkg.limits?.maxProducts} Products, Mobile App: {quotePkg.mobileAppAccess ? 'Yes' : 'No'}
                </div>
                <div className="text-lg font-bold text-blue-600">
                  Total: ₹{Number(quotePkg.price).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => window.print()} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
                Download / Print Quotation PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
