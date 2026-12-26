import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader } from '../components/UI.jsx';

export default function FirmsPage() {
  const { firmId, reload } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [modal, setModal] = useState(null);
  const [name, setName] = useState('');
  const [isNonGstFirm, setIsNonGstFirm] = useState(false);

  const firms = useQuery({ queryKey: ['erp-firms'], queryFn: () => erpApi('/firms') });
  const branches = useQuery({ queryKey: ['erp-branches', firmId], queryFn: () => erpApi(`/branches?firmId=${firmId}`), enabled: Boolean(firmId) });
  const warehouses = useQuery({ queryKey: ['erp-whs', firmId], queryFn: () => erpApi(`/warehouses?firmId=${firmId}`), enabled: Boolean(firmId) });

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Firms, Branches & Warehouses"
        subtitle="Manage your separate business firms, branches and storage warehouses"
        action={
          <div className="flex gap-2">
            <button onClick={() => setModal('firms')} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">+ New Firm</button>
            <button onClick={() => setModal('branches')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ New Branch</button>
            <button onClick={() => setModal('warehouses')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ New Warehouse</button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 text-sm">
        <div className="rounded-xl border bg-white p-5">
          <h3 className="mb-3 font-semibold">Firms</h3>
          {firms.data?.map((f) => (
            <div key={f.id} className="border-b py-2">
              <div className="font-medium">
                {f.name} {f.settings?.isNonGst && <span className="ml-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-white">NON-GST</span>}
              </div>
              <div className="text-xs text-slate-500">Branches: {f._count?.branches} • Warehouses: {f._count?.warehouses}</div>
            </div>
          ))}
        </div>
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
