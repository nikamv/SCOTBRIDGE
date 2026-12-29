import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge } from '../components/UI.jsx';

export default function IndustriesPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('industries');
  const [indPage, setIndPage] = useState(1);
  const [modPage, setModPage] = useState(1);
  const [featPage, setFeatPage] = useState(1);
  const pageSize = 10;
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ code: '', name: '', description: '' });

  const industries = useQuery({ queryKey: ['sa-industries', indPage], queryFn: () => api(`/industries?page=${indPage}&pageSize=${pageSize}`) });
  const modules = useQuery({ queryKey: ['sa-modules', modPage], queryFn: () => api(`/modules?page=${modPage}&pageSize=${pageSize}`) });
  const features = useQuery({ queryKey: ['sa-features', featPage], queryFn: () => api(`/features?page=${featPage}&pageSize=${pageSize}`) });

  const createMut = useMutation({
    mutationFn: ({ endpoint, body }) => api(endpoint, { method: 'POST', body }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: [`sa-${vars.key}`] });
      setModal(null);
      setForm({ code: '', name: '', description: '' });
      push('Created successfully');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const toggleMut = useMutation({
    mutationFn: ({ endpoint, body }) => api(endpoint, { method: 'PUT', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-industries'] });
      qc.invalidateQueries({ queryKey: ['sa-modules'] });
      qc.invalidateQueries({ queryKey: ['sa-features'] });
      push('Updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Industries, Modules & Features"
        subtitle="Configure supported business industries and feature availability"
        action={
          <button
            onClick={() => setModal(tab)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            + Add {tab === 'industries' ? 'Industry' : tab === 'modules' ? 'Module' : 'Feature'}
          </button>
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {['industries', 'modules', 'features'].map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 font-medium capitalize ${
              tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {tab === 'industries' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Customers</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {industries.data?.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-mono text-xs">{i.code}</td>
                  <td className="px-4 py-3 font-medium">{i.name}<div className="text-xs text-slate-500">{i.description}</div></td>
                  <td className="px-4 py-3">{i._count?.tenants ?? 0}</td>
                  <td className="px-4 py-3"><StatusBadge status={i.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleMut.mutate({ endpoint: `/industries/${i.id}`, body: { isActive: !i.isActive } })}
                      className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                    >
                      {i.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {industries.data && (
            <Pagination page={indPage} totalPages={industries.data.pages} total={industries.data.total} pageSize={pageSize} onPageChange={setIndPage} />
          )}
        </div>
      )}

      {tab === 'modules' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Features</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {modules.data?.items.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono text-xs">{m.code}</td>
                  <td className="px-4 py-3 font-medium">{m.name}</td>
                  <td className="px-4 py-3">{m._count?.features ?? 0}</td>
                  <td className="px-4 py-3"><StatusBadge status={m.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleMut.mutate({ endpoint: `/modules/${m.id}`, body: { isActive: !m.isActive } })}
                      className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                    >
                      {m.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {modules.data && (
            <Pagination page={modPage} totalPages={modules.data.pages} total={modules.data.total} pageSize={pageSize} onPageChange={setModPage} />
          )}
        </div>
      )}

      {tab === 'features' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Module</th><th className="px-4 py-3">Active Customers</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {features.data?.items.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-mono text-xs">{f.code}</td>
                  <td className="px-4 py-3 font-medium">{f.name}</td>
                  <td className="px-4 py-3">{f.module?.name || '—'}</td>
                  <td className="px-4 py-3">{f.usage ?? 0}</td>
                  <td className="px-4 py-3"><StatusBadge status={f.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleMut.mutate({ endpoint: `/features/${f.id}`, body: { isActive: !f.isActive } })}
                      className="rounded border px-2.5 py-1 text-xs hover:bg-slate-50"
                    >
                      {f.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {features.data && (
            <Pagination page={featPage} totalPages={features.data.pages} total={features.data.total} pageSize={pageSize} onPageChange={setFeatPage} />
          )}
        </div>
      )}

      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={`Add ${modal}`} maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate({ endpoint: `/${modal}`, key: modal, body: { code: form.code.toUpperCase(), name: form.name, ...(modal === 'industries' ? { description: form.description } : {}) } });
          }}
          className="space-y-3 text-sm"
        >
          <div>
            <label className="font-medium">Code (UPPER_CASE)</label>
            <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
          </div>
          <div>
            <label className="font-medium">Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>
          {modal === 'industries' && (
            <div>
              <label className="font-medium">Description</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
