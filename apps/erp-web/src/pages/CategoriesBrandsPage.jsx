import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge } from '../components/UI.jsx';

export default function CategoriesBrandsPage() {
  const { firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState('categories');
  const [modal, setModal] = useState(null); // { id?, name }
  const [name, setName] = useState('');

  const fq = firmScopeId ? `?firmId=${firmScopeId}` : '';
  const categories = useQuery({
    queryKey: ['erp-cats', firmScopeId],
    queryFn: () => erpApi(`/categories${fq}`),
    enabled: Boolean(firmId),
  });

  const brands = useQuery({
    queryKey: ['erp-brands', firmScopeId],
    queryFn: () => erpApi(`/brands${fq}`),
    enabled: Boolean(firmId),
  });

  const saveMut = useMutation({
    mutationFn: () =>
      modal?.id
        ? erpApi(`/${tab}/${modal.id}`, { method: 'PUT', body: { name } })
        : erpApi(`/${tab}`, { method: 'POST', body: { firmId, name } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [tab === 'categories' ? 'erp-cats' : 'erp-brands'] });
      setModal(null);
      setName('');
      push('Saved');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }) => erpApi(`/${tab}/${id}`, { method: 'PUT', body: { isActive } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [tab === 'categories' ? 'erp-cats' : 'erp-brands'] });
      push('Status updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => erpApi(`/${tab}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [tab === 'categories' ? 'erp-cats' : 'erp-brands'] });
      push('Deleted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const rows = (tab === 'categories' ? categories.data : brands.data) || [];
  const label = tab === 'categories' ? 'Category' : 'Brand';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories & Brands"
        subtitle="Consolidated master management for product categories and brands"
        action={
          <button
            onClick={() => { setName(''); setModal({ id: null }); }}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            + Add {label}
          </button>
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {[
          ['categories', `Categories (${categories.data?.length || 0})`],
          ['brands', `Brands (${brands.data?.length || 0})`],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 font-medium ${
              tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3"><StatusBadge status={r.isActive ? 'ACTIVE' : 'CANCELLED'} /></td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => { setName(r.name); setModal({ id: r.id }); }}
                    className="rounded border px-2.5 py-1 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => toggleMut.mutate({ id: r.id, isActive: !r.isActive })}
                    className="rounded border px-2.5 py-1 text-xs"
                  >
                    {r.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    onClick={() => deleteMut.mutate(r.id)}
                    className="rounded border px-2.5 py-1 text-xs text-red-600"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                  No {tab} added yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={`${modal?.id ? 'Edit' : 'Add'} ${label}`} maxWidth="max-w-sm">
        <form onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }} className="space-y-3 text-sm">
          <input required placeholder={`${label} name`} value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModal(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {saveMut.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
