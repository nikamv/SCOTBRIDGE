import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/UI.jsx';

export default function IndustryPage() {
  const { tenant, firmId, firmScopeId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const ind = tenant?.industry;

  const [form, setForm] = useState({});
  const fq = firmScopeId ? `?firmId=${firmScopeId}` : '';
  const products = useQuery({ queryKey: ['erp-products-ind', firmScopeId], queryFn: () => erpApi(`/products?${firmScopeId ? `firmId=${firmScopeId}&` : ''}pageSize=100`), enabled: Boolean(firmId) });

  const endpointMap = {
    MEDICAL: `/industry/medical/batches${fq}`,
    JEWELLERY: `/industry/jewellery/rates`,
    ELECTRONICS: `/industry/electronics/serials${fq}`,
    KIRANA: `/industry/kirana/batches${fq}`,
    HARDWARE: `/industry/hardware/cutting${fq}`,
    MENS_WEAR: form.productId ? `/industry/apparel/variants?productId=${form.productId}` : null,
  };

  const dataQuery = useQuery({
    queryKey: ['erp-ind-data', ind, firmScopeId, form.productId],
    queryFn: () => erpApi(endpointMap[ind]),
    enabled: Boolean(firmId && endpointMap[ind]),
  });

  const addVariant = useMutation({
    mutationFn: (body) => erpApi('/industry/apparel/variants', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-ind-data'] }); push('Size/Color variant added'); },
    onError: (e) => push(e.message, 'error'),
  });

  const addBatch = useMutation({
    mutationFn: (body) => erpApi('/industry/medical/batches', { method: 'POST', body: { ...body, firmId } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-ind-data'] }); push('Batch added'); },
    onError: (e) => push(e.message, 'error'),
  });

  const addRate = useMutation({
    mutationFn: (body) => erpApi('/industry/jewellery/rates', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-ind-data'] }); push('Metal rate added'); },
    onError: (e) => push(e.message, 'error'),
  });

  const addSerial = useMutation({
    mutationFn: (body) => erpApi('/industry/electronics/serials', { method: 'POST', body: { ...body, firmId } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-ind-data'] }); push('Serial added'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader title={`${tenant?.industryName || 'Industry'} Module`} subtitle={`Dedicated tools enabled for ${ind}`} />

      {ind === 'MEDICAL' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <form onSubmit={(e) => { e.preventDefault(); addBatch.mutate(form); }} className="rounded-xl border bg-white p-5 space-y-3">
            <h3 className="font-semibold">Add Medicine Batch & Expiry</h3>
            <select required value={form.productId || ''} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="w-full rounded border px-3 py-2">
              <option value="">Select Medicine</option>
              {products.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input required placeholder="Batch No" value={form.batchNo || ''} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} className="w-full rounded border px-3 py-2" />
            <input required type="date" value={form.expiry || ''} onChange={(e) => setForm({ ...form, expiry: e.target.value })} className="w-full rounded border px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" step="0.01" placeholder="MRP" value={form.mrp || ''} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="rounded border px-3 py-2" />
              <input required type="number" placeholder="Qty" value={form.quantity || ''} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="rounded border px-3 py-2" />
            </div>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white font-semibold">Add Batch</button>
          </form>
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Medicine Batches</h3>
            {dataQuery.data?.map((b) => (
              <div key={b.id} className="flex justify-between border-b py-2 text-xs">
                <span>Batch: <strong>{b.batchNo}</strong> (Exp: {new Date(b.expiry).toLocaleDateString()})</span>
                <span>Qty: {Number(b.quantity)} • MRP: {Number(b.mrp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {ind === 'JEWELLERY' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <form onSubmit={(e) => { e.preventDefault(); addRate.mutate({ ...form, date: new Date().toISOString() }); }} className="rounded-xl border bg-white p-5 space-y-3">
            <h3 className="font-semibold">Update Daily Gold / Silver Rate</h3>
            <input required placeholder="Metal (GOLD / SILVER)" value={form.metal || ''} onChange={(e) => setForm({ ...form, metal: e.target.value })} className="w-full rounded border px-3 py-2" />
            <input required placeholder="Purity (24K / 22K / 925)" value={form.purity || ''} onChange={(e) => setForm({ ...form, purity: e.target.value })} className="w-full rounded border px-3 py-2" />
            <input required type="number" step="0.01" placeholder="Rate per gram" value={form.rate || ''} onChange={(e) => setForm({ ...form, rate: e.target.value })} className="w-full rounded border px-3 py-2" />
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white font-semibold">Save Rate</button>
          </form>
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Recent Metal Rates</h3>
            {dataQuery.data?.map((r) => (
              <div key={r.id} className="flex justify-between border-b py-2 text-xs">
                <span>{r.metal} ({r.purity})</span>
                <span className="font-semibold">₹{Number(r.rate)}/g</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {ind === 'ELECTRONICS' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <form onSubmit={(e) => { e.preventDefault(); addSerial.mutate(form); }} className="rounded-xl border bg-white p-5 space-y-3">
            <h3 className="font-semibold">Register IMEI / Serial Number</h3>
            <select required value={form.productId || ''} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="w-full rounded border px-3 py-2">
              <option value="">Select Product</option>
              {products.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input required placeholder="IMEI / Serial No" value={form.serial || ''} onChange={(e) => setForm({ ...form, serial: e.target.value })} className="w-full rounded border px-3 py-2 font-mono" />
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white font-semibold">Register Serial</button>
          </form>
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Registered Serials</h3>
            {dataQuery.data?.map((s) => (
              <div key={s.id} className="flex justify-between border-b py-2 text-xs font-mono">
                <span>{s.serial}</span><span>{s.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {ind === 'MENS_WEAR' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addVariant.mutate({
                productId: form.productId,
                size: form.size,
                color: form.color,
                barcode: form.barcode || undefined,
                quantity: Number(form.quantity || 0),
              });
            }}
            className="rounded-xl border bg-white p-5 space-y-3"
          >
            <h3 className="font-semibold">Men&apos;s Wear Size &amp; Color Variants</h3>
            <select required value={form.productId || ''} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="w-full rounded border px-3 py-2">
              <option value="">Select Apparel Product</option>
              {products.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Size (S, M, L, XL, 32, 34)" value={form.size || ''} onChange={(e) => setForm({ ...form, size: e.target.value })} className="rounded border px-3 py-2" />
              <input required placeholder="Color (Black, Navy, White)" value={form.color || ''} onChange={(e) => setForm({ ...form, color: e.target.value })} className="rounded border px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Variant Barcode" value={form.barcode || ''} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="rounded border px-3 py-2 font-mono" />
              <input type="number" min={0} placeholder="Stock Qty" value={form.quantity || ''} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="rounded border px-3 py-2" />
            </div>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white font-semibold">Add Variant</button>
          </form>
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Size &amp; Color Stock</h3>
            {!form.productId ? (
              <p className="text-xs text-slate-500">Select a product on the left to view its size &amp; color variants.</p>
            ) : dataQuery.data?.length === 0 ? (
              <p className="text-xs text-slate-500">No variants added yet for this product.</p>
            ) : (
              dataQuery.data?.map((v) => (
                <div key={v.id} className="flex justify-between border-b py-2 text-xs">
                  <span>Size <strong>{v.size}</strong> • {v.color} {v.barcode ? `(${v.barcode})` : ''}</span>
                  <span className="font-semibold">Qty: {Number(v.quantity)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {(ind === 'FOOTWEAR' || ind === 'KIRANA' || ind === 'HARDWARE') && (
        <div className="rounded-xl border bg-white p-5 text-sm">
          <p className="text-slate-600">
            <strong>{tenant?.industryName}</strong> workspace active. Product variants, sizes/dimensions, and batch/weight tracking are enabled in your tenant database.
          </p>
        </div>
      )}
    </div>
  );
}
