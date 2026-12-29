import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge } from '../components/UI.jsx';

export default function DomainsPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [form, setForm] = useState({ tenantId: '', host: '', isCustom: true });

  const domains = useQuery({ queryKey: ['sa-domains', page], queryFn: () => api(`/domains?page=${page}&pageSize=${pageSize}`) });
  const tenants = useQuery({ queryKey: ['sa-tenants-min'], queryFn: () => api('/tenants?pageSize=100') });

  const addMut = useMutation({
    mutationFn: (body) => api('/domains', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-domains'] }); setOpen(false); push('Domain added'); },
    onError: (e) => push(e.message, 'error'),
  });

  const updMut = useMutation({
    mutationFn: ({ id, body }) => api(`/domains/${id}`, { method: 'PUT', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-domains'] }); push('Domain updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Domains & Subdomains"
        subtitle="Manage customer subdomains, custom domains, verification and SSL status"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Custom Domain</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Host</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Verified</th><th className="px-4 py-3">SSL</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {domains.data?.items.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-3 font-mono text-xs">{d.host}</td>
                <td className="px-4 py-3">{d.tenant?.businessName}</td>
                <td className="px-4 py-3 text-xs">{d.isCustom ? 'Custom' : 'Subdomain'}</td>
                <td className="px-4 py-3">{d.verified ? 'Yes' : 'Pending'}</td>
                <td className="px-4 py-3 text-xs">{d.sslStatus}</td>
                <td className="px-4 py-3"><StatusBadge status={d.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                <td className="px-4 py-3 text-right space-x-2">
                  {!d.verified && (
                    <button onClick={() => updMut.mutate({ id: d.id, body: { verified: true, sslStatus: 'ACTIVE' } })} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Verify</button>
                  )}
                  <button onClick={() => updMut.mutate({ id: d.id, body: { isActive: !d.isActive } })} className="rounded border px-2.5 py-1 text-xs">
                    {d.isActive ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {domains.data && (
          <Pagination
            page={page}
            totalPages={domains.data.pages}
            total={domains.data.total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Domain" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(form); }} className="space-y-3 text-sm">
          <div>
            <label className="font-medium">Customer</label>
            <select required value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">Select customer</option>
              {tenants.data?.items.map((t) => <option key={t.id} value={t.id}>{t.businessName}</option>)}
            </select>
          </div>
          <div>
            <label className="font-medium">Domain Host</label>
            <input required placeholder="erp.customer.com" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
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
