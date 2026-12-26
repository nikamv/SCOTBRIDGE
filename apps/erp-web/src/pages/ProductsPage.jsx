import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';

export default function ProductsPage() {
  const { firmId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [quickModal, setQuickModal] = useState(null);
  const [quickName, setQuickName] = useState('');
  const [form, setForm] = useState({
    name: '', sku: '', barcode: '', categoryId: '', brandId: '', unitId: '',
    hsn: '', purchasePrice: 0, retailPrice: 0, wholesalePrice: 0, mrp: 0, taxRate: 0, minStock: 5, openingStock: 0,
  });

  const products = useQuery({ queryKey: ['erp-products', firmId, search], queryFn: () => erpApi(`/products?firmId=${firmId}&pageSize=50&search=${encodeURIComponent(search)}`), enabled: Boolean(firmId) });
  const cats = useQuery({ queryKey: ['erp-cats', firmId], queryFn: () => erpApi(`/categories?firmId=${firmId}`), enabled: Boolean(firmId) });
  const brands = useQuery({ queryKey: ['erp-brands', firmId], queryFn: () => erpApi(`/brands?firmId=${firmId}`), enabled: Boolean(firmId) });
  const units = useQuery({ queryKey: ['erp-units'], queryFn: () => erpApi('/units') });

  const createProd = useMutation({
    mutationFn: (body) => erpApi('/products', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      setOpen(false);
      push('Product created');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const createQuick = useMutation({
    mutationFn: ({ type, name }) => erpApi(`/${type}`, { method: 'POST', body: { firmId, name } }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: [vars.type === 'categories' ? 'erp-cats' : 'erp-brands'] });
      setQuickModal(null);
      setQuickName('');
      push('Added');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const importMut = useMutation({
    mutationFn: () =>
      erpApi('/products/import', {
        method: 'POST',
        body: { firmId, warehouseId: activeFirm?.warehouses?.[0]?.id, rows: importRows },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      setImportOpen(false);
      setImportRows([]);
      push(`Imported ${r.created} new, updated ${r.updated} products`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const handleCsvFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || '').split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return push('CSV needs a header row and at least 1 data row', 'error');
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const parsed = lines.slice(1).map((line) => {
        const vals = line.split(',').map((v) => v.trim());
        const obj = Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? '']));
        return {
          name: obj.name || '',
          sku: obj.sku || '',
          barcode: obj.barcode || null,
          hsn: obj.hsn || null,
          purchasePrice: Number(obj.purchaseprice || obj.purchase_price || 0),
          retailPrice: Number(obj.retailprice || obj.retail_price || 0),
          wholesalePrice: Number(obj.wholesaleprice || obj.wholesale_price || 0),
          mrp: Number(obj.mrp || 0),
          taxRate: Number(obj.taxrate || obj.tax_rate || 0),
          openingStock: Number(obj.openingstock || obj.opening_stock || obj.stock || 0),
        };
      }).filter((r) => r.name && r.sku);
      setImportRows(parsed);
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const csv = 'name,sku,barcode,hsn,purchasePrice,retailPrice,wholesalePrice,mrp,taxRate,openingStock\nCotton Formal Shirt,SHIRT-001,890111222333,6205,550,1199,900,1299,5,25\nSlim Fit Jeans,JEAN-001,890111222334,6203,800,1799,1350,1999,12,15';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'scotbridge-stock-import-template.csv';
    a.click();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Catalog"
        subtitle="Manage SKUs, barcodes, categories, brands, pricing, GST rates and opening stock"
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setImportOpen(true)} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">Import Stock (CSV)</button>
            <button onClick={() => setQuickModal('categories')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ Category</button>
            <button onClick={() => setQuickModal('brands')} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ Brand</button>
            <button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Product</button>
          </div>
        }
      />

      <input placeholder="Search by name, SKU, barcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-72 rounded-lg border bg-white px-3 py-2 text-sm" />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">SKU / Barcode</th><th className="px-4 py-3">Purchase</th><th className="px-4 py-3">Retail</th><th className="px-4 py-3">Wholesale</th><th className="px-4 py-3">Tax</th><th className="px-4 py-3">Stock</th></tr>
          </thead>
          <tbody className="divide-y">
            {products.data?.items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-medium">{p.name}<div className="text-xs text-slate-500">{p.category?.name || ''}{p.brand?.name ? ` • ${p.brand.name}` : ''}</div></td>
                <td className="px-4 py-3 font-mono text-xs">{p.sku}{p.barcode ? ` • ${p.barcode}` : ''}</td>
                <td className="px-4 py-3">{inr(p.purchasePrice)}</td>
                <td className="px-4 py-3 font-semibold">{inr(p.retailPrice)}</td>
                <td className="px-4 py-3">{inr(p.wholesalePrice)}</td>
                <td className="px-4 py-3 text-xs">{p.taxRate}%</td>
                <td className="px-4 py-3 font-semibold">{p.totalStock} {p.unit?.symbol || ''}</td>
              </tr>
            ))}
            {products.data?.items.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No products yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Product">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProd.mutate({
              ...form,
              firmId,
              categoryId: form.categoryId || null,
              brandId: form.brandId || null,
              unitId: form.unitId || null,
              warehouseId: activeFirm?.warehouses?.[0]?.id,
            });
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm"
        >
          <div><label className="font-medium">Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">SKU *</label><input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" /></div>
          <div><label className="font-medium">Barcode</label><input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" /></div>
          <div><label className="font-medium">HSN</label><input value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div>
            <label className="font-medium">Category</label>
            <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">None</option>
              {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-medium">Brand</label>
            <select value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">None</option>
              {brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-medium">Unit</label>
            <select value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">Select</option>
              {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
            </select>
          </div>
          <div><label className="font-medium">GST %</label><input type="number" step="0.01" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Purchase Price</label><input type="number" step="0.01" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Retail Price</label><input type="number" step="0.01" value={form.retailPrice} onChange={(e) => setForm({ ...form, retailPrice: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Wholesale Price</label><input type="number" step="0.01" value={form.wholesalePrice} onChange={(e) => setForm({ ...form, wholesalePrice: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Opening Stock</label><input type="number" step="0.001" value={form.openingStock} onChange={(e) => setForm({ ...form, openingStock: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Min Stock Alert</label><input type="number" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save Product</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(quickModal)} onClose={() => setQuickModal(null)} title={`Add ${quickModal === 'categories' ? 'Category' : 'Brand'}`} maxWidth="max-w-sm">
        <form onSubmit={(e) => { e.preventDefault(); createQuick.mutate({ type: quickModal, name: quickName }); }} className="space-y-3 text-sm">
          <input required placeholder="Name" value={quickName} onChange={(e) => setQuickName(e.target.value)} className="w-full rounded border px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setQuickModal(null)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Add</button>
          </div>
        </form>
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Bulk Stock & Product Import (CSV)">
        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">Upload a CSV file with columns: name, sku, barcode, hsn, purchasePrice, retailPrice, wholesalePrice, mrp, taxRate, openingStock</p>
            <button type="button" onClick={downloadSampleCsv} className="rounded border px-2.5 py-1 text-xs font-medium">Download Sample CSV</button>
          </div>
          <input type="file" accept=".csv,text/csv" onChange={(e) => handleCsvFile(e.target.files?.[0])} className="w-full text-xs" />
          {importRows.length > 0 && (
            <div className="rounded border p-3 text-xs">
              <strong>{importRows.length}</strong> products ready to import (first: {importRows[0].name} — {importRows[0].sku}, stock {importRows[0].openingStock}).
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="button" disabled={!importRows.length || importMut.isPending} onClick={() => importMut.mutate()} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-40">
              {importMut.isPending ? 'Importing...' : 'Import Products & Stock'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
