import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, formatBytes } from '../components/UI.jsx';

export default function CustomersPage() {
  const { hasPerm } = useAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  const [form, setForm] = useState({
    businessName: '',
    ownerName: '',
    email: '',
    mobile: '',
    industryId: '',
    packageId: '',
    subdomain: '',
    ownerPassword: '',
    mobileAppAccess: true,
    createInitialFirm: true,
    maxFirms: 3,
    maxBranches: 5,
    maxStaff: 15,
    maxProducts: 2000,
    maxWarehouses: 2,
    maxStorageMb: 2048,
    maxDevices: 10,
    featureIds: [],
  });

  const tenants = useQuery({
    queryKey: ['sa-tenants', page, search, status],
    queryFn: () => {
      const q = new URLSearchParams({ page, pageSize: 15 });
      if (search) q.set('search', search);
      if (status) q.set('status', status);
      return api(`/tenants?${q}`);
    },
  });

  const industries = useQuery({ queryKey: ['sa-industries-all'], queryFn: () => api('/industries?pageSize=100') });
  const features = useQuery({ queryKey: ['sa-features-all'], queryFn: () => api('/features?pageSize=100') });
  const packages = useQuery({ queryKey: ['sa-packages-all'], queryFn: () => api('/packages') });

  const createMut = useMutation({
    mutationFn: (payload) => api('/tenants', { method: 'POST', body: payload }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['sa-tenants'] });
      setCreateOpen(false);
      setCreatedResult(res);
      push(res.provisioning.ok ? 'Customer created and database provisioned' : 'Customer created; provisioning failed');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, next }) => api(`/tenants/${id}/status`, { method: 'PATCH', body: { status: next } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-tenants'] });
      push('Customer status updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const submitCreate = (e) => {
    e.preventDefault();
    createMut.mutate({
      businessName: form.businessName,
      ownerName: form.ownerName,
      email: form.email,
      mobile: form.mobile || undefined,
      industryId: form.industryId,
      packageId: form.packageId || null,
      subdomain: form.subdomain,
      ownerPassword: form.ownerPassword || undefined,
      mobileAppAccess: form.mobileAppAccess,
      createInitialFirm: form.createInitialFirm,
      limits: {
        maxFirms: Number(form.maxFirms),
        maxBranches: Number(form.maxBranches),
        maxStaff: Number(form.maxStaff),
        maxProducts: Number(form.maxProducts),
        maxWarehouses: Number(form.maxWarehouses),
        maxStorageMb: Number(form.maxStorageMb),
        maxDevices: Number(form.maxDevices),
      },
      featureIds: form.featureIds,
    });
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Manage multi-tenant customer accounts, subdomains, limits and isolated databases"
        action={
          hasPerm('tenants.create') && (
            <button
              onClick={() => setCreateOpen(true)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              + Create Customer
            </button>
          )
        }
      />

      {createdResult && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
          <div className="flex items-center justify-between">
            <strong>Customer Provisioned: {createdResult.tenant.businessName}</strong>
            <button onClick={() => setCreatedResult(null)} className="text-xs underline">Dismiss</button>
          </div>
          <div className="mt-1 text-slate-700">
            Database: <code>{createdResult.provisioning.dbName}</code> | Status: <StatusBadge status={createdResult.tenant.status} />
            {createdResult.email?.sent && <> | Welcome email sent to <strong>{createdResult.tenant.email}</strong></>}
            {createdResult.provisioning.generatedPassword && (
              <> | Generated Owner Password: <code className="rounded bg-white px-1.5 py-0.5 font-bold">{createdResult.provisioning.generatedPassword}</code></>
            )}
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          placeholder="Search business, owner, email..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="BLOCKED">BLOCKED</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="PROVISIONING_FAILED">PROVISIONING_FAILED</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Industry</th>
              <th className="px-4 py-3">Subdomain</th>
              <th className="px-4 py-3">Database</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tenants.isLoading && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">Loading...</td></tr>
            )}
            {tenants.data?.items.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No customers found.</td></tr>
            )}
            {tenants.data?.items.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/customers/${t.id}`} className="font-semibold text-blue-600 hover:underline">
                    {t.businessName}
                  </Link>
                  <div className="text-xs text-slate-500">{t.ownerName} • {t.email}</div>
                </td>
                <td className="px-4 py-3">{t.industry?.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{t.domains?.[0]?.host || '—'}</td>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs">{t.database?.databaseName || '—'}</div>
                  <div className="text-xs text-slate-400">{formatBytes(t.database?.sizeBytes)}</div>
                </td>
                <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                <td className="px-4 py-3 text-right space-x-2">
                  <Link to={`/customers/${t.id}`} className="rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100">
                    Manage
                  </Link>
                  {hasPerm('tenants.status') && t.status !== 'ACTIVE' && (
                    <button
                      onClick={() => statusMut.mutate({ id: t.id, next: 'ACTIVE' })}
                      className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white hover:bg-emerald-700"
                    >
                      Activate
                    </button>
                  )}
                  {hasPerm('tenants.status') && t.status === 'ACTIVE' && (
                    <button
                      onClick={() => statusMut.mutate({ id: t.id, next: 'BLOCKED' })}
                      className="rounded bg-red-600 px-2.5 py-1 text-xs text-white hover:bg-red-700"
                    >
                      Block
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {tenants.data && tenants.data.pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span>Page {tenants.data.page} of {tenants.data.pages} ({tenants.data.total} total)</span>
          <div className="space-x-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Prev</button>
            <button disabled={page >= tenants.data.pages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create & Provision New Customer">
        <form onSubmit={submitCreate} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="font-medium">Business Name *</label>
              <input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Owner Name *</label>
              <input required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Owner Email *</label>
              <input type="email" autoComplete="off" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Mobile</label>
              <input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Industry *</label>
              <select required value={form.industryId} onChange={(e) => setForm({ ...form, industryId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select Industry</option>
                {industries.data?.items.filter((i) => i.isActive).map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium">Package *</label>
              <select
                required
                value={form.packageId}
                onChange={(e) => {
                  const pid = e.target.value;
                  const pkg = packages.data?.find((p) => p.id === pid);
                  setForm({
                    ...form,
                    packageId: pid,
                    ...(pkg ? { ...pkg.limits, mobileAppAccess: pkg.mobileAppAccess } : {}),
                  });
                }}
                className="mt-1 w-full rounded border px-3 py-2"
              >
                <option value="">Select Package</option>
                {packages.data?.filter((p) => p.isActive).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium">Subdomain * (lowercase)</label>
              <input required placeholder="abcmedical" value={form.subdomain} onChange={(e) => setForm({ ...form, subdomain: e.target.value.toLowerCase() })} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-medium">Owner Password (leave blank to auto-generate)</label>
              <input type="password" autoComplete="new-password" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
          </div>

          <div className="border-t pt-3">
            <div className="mb-2 font-semibold">Limits</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {['maxFirms', 'maxBranches', 'maxStaff', 'maxProducts', 'maxWarehouses', 'maxStorageMb', 'maxDevices'].map((k) => (
                <div key={k}>
                  <label className="text-xs text-slate-600">{k}</label>
                  <input type="number" min={1} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="w-full rounded border px-2 py-1" />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t pt-3">
            <div className="mb-2 font-semibold">Features</div>
            <div className="grid grid-cols-2 gap-2">
              {features.data?.items.map((f) => (
                <label key={f.id} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.featureIds.includes(f.id)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        featureIds: e.target.checked ? [...form.featureIds, f.id] : form.featureIds.filter((x) => x !== f.id),
                      })
                    }
                  />
                  {f.name}
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-6 border-t pt-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.mobileAppAccess} onChange={(e) => setForm({ ...form, mobileAppAccess: e.target.checked })} />
              Mobile App Access
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.createInitialFirm} onChange={(e) => setForm({ ...form, createInitialFirm: e.target.checked })} />
              Create Initial Firm
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {createMut.isPending ? 'Provisioning DB...' : 'Create & Provision'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
