import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import CustomFieldsSection from '../components/CustomFieldsSection.jsx';

export default function PurchasesPage() {
  const { firmId, firmScopeId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ supplierId: '', billNo: '', productId: '', quantity: 1, price: 0, taxRate: 0, paid: 0 });
  const [customValues, setCustomValues] = useState({});

  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const purchases = useQuery({ queryKey: ['erp-purchases', firmScopeId], queryFn: () => erpApi(`/purchases?${fq}pageSize=50`), enabled: Boolean(firmId) });
  const suppliers = useQuery({ queryKey: ['erp-suppliers', firmScopeId], queryFn: () => erpApi(`/suppliers?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const products = useQuery({ queryKey: ['erp-products-min', firmScopeId], queryFn: () => erpApi(`/products?${fq}pageSize=100`), enabled: Boolean(firmId) });

  const createMut = useMutation({
    mutationFn: (body) => erpApi('/purchases', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-purchases'] }); setOpen(false); setCustomValues({}); push('Purchase recorded & stock updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Record supplier purchase bills and automatically update inventory"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Record Purchase</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Bill No</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th></tr>
          </thead>
          <tbody className="divide-y">
            {purchases.data?.items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold">{p.billNo}</td>
                <td className="px-4 py-3">{p.supplier?.name}</td>
                <td className="px-4 py-3 font-medium">{inr(p.total)}</td>
                <td className="px-4 py-3">{inr(p.paid)}</td>
                <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(p.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Record Purchase Bill">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate({
              firmId,
              warehouseId: activeFirm?.warehouses?.[0]?.id,
              supplierId: form.supplierId,
              billNo: form.billNo,
              items: [{ productId: form.productId, quantity: Number(form.quantity), price: Number(form.price), taxRate: Number(form.taxRate) }],
              payments: Number(form.paid) > 0 ? [{ method: 'BANK', amount: Number(form.paid) }] : [],
              customValues,
            });
          }}
          className="space-y-3 text-sm"
        >
          <div>
            <label className="font-medium">Supplier *</label>
            <select required value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">Select supplier</option>
              {suppliers.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div><label className="font-medium">Bill No *</label><input required value={form.billNo} onChange={(e) => setForm({ ...form, billNo: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" /></div>
          <div>
            <label className="font-medium">Product *</label>
            <select required value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">Select product</option>
              {products.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="text-xs">Qty</label><input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
            <div><label className="text-xs">Price</label><input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
            <div><label className="text-xs">Tax %</label><input type="number" step="0.01" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" /></div>
          </div>
          <div><label className="font-medium">Paid Amount</label><input type="number" step="0.01" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <CustomFieldsSection entity="PURCHASE" values={customValues} onChange={setCustomValues} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save Purchase</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
