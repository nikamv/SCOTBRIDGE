import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';
import CustomFieldsSection from '../components/CustomFieldsSection.jsx';

export default function ProductsPage() {
  const { firmId, firmScopeId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [form, setForm] = useState({
    name: '', categoryName: '', brandName: '', unitId: '', retailPrice: 0, openingStock: 0, minStock: 5, imageUrl: '',
  });
  const [customValues, setCustomValues] = useState({});

  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const products = useQuery({ queryKey: ['erp-products', firmScopeId, search], queryFn: () => erpApi(`/products?${fq}pageSize=50&search=${encodeURIComponent(search)}`), enabled: Boolean(firmId) });
  const cats = useQuery({ queryKey: ['erp-cats', firmScopeId], queryFn: () => erpApi(`/categories${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const brands = useQuery({ queryKey: ['erp-brands', firmScopeId], queryFn: () => erpApi(`/brands${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const formSettings = useQuery({ queryKey: ['erp-form-settings'], queryFn: () => erpApi('/custom-fields/settings') });
  const enableUnits = Boolean(formSettings.data?.enableUnits);
  const units = useQuery({ queryKey: ['erp-units'], queryFn: () => erpApi('/units'), enabled: enableUnits });

  const createProd = useMutation({
    mutationFn: (body) => erpApi('/products', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-cats'] });
      qc.invalidateQueries({ queryKey: ['erp-brands'] });
      setOpen(false);
      setForm({ name: '', categoryName: '', brandName: '', unitId: '', retailPrice: 0, openingStock: 0, minStock: 5, imageUrl: '' });
      setCustomValues({});
      push('Product created');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const handleImageUpload = (file) => {
    if (!file) return;
    if (file.size > 1024 * 1024) return push('Image must be under 1 MB', 'error');
    const reader = new FileReader();
    reader.onload = () => setForm((p) => ({ ...p, imageUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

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
                <td className="px-4 py-3 font-medium">
                  <div className="flex items-center gap-2">
                    {p.imageUrl && <img src={p.imageUrl} alt="" className="h-7 w-7 rounded border bg-white object-cover" />}
                    <div>
                      <div>{p.name}</div>
                      <div className="text-xs text-slate-500">{p.category?.name || ''}{p.brand?.name ? ` • ${p.brand.name}` : ''}</div>
                    </div>
                  </div>
                </td>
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
              firmId,
              name: form.name.trim(),
              categoryName: form.categoryName.trim(),
              brandName: form.brandName.trim() || null,
              unitId: form.unitId || null,
              retailPrice: Number(form.retailPrice || 0),
              openingStock: Number(form.openingStock || 0),
              minStock: Number(form.minStock || 0),
              imageUrl: form.imageUrl || null,
              warehouseId: activeFirm?.warehouses?.[0]?.id,
              customValues,
            });
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm"
        >
          <div className="sm:col-span-2">
            <label className="font-medium">Name *</label>
            <input required placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>

          <div>
            <label className="font-medium">Category *</label>
            <input
              required
              list="erp-cat-list"
              placeholder="Select or type new category"
              value={form.categoryName}
              onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
              className="mt-1 w-full rounded border px-3 py-2"
            />
            <datalist id="erp-cat-list">
              {cats.data?.map((c) => <option key={c.id} value={c.name} />)}
            </datalist>
          </div>

          <div>
            <label className="font-medium">Brand <span className="text-xs text-slate-400">(optional)</span></label>
            <input
              list="erp-brand-list"
              placeholder="Select or type new brand"
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              className="mt-1 w-full rounded border px-3 py-2"
            />
            <datalist id="erp-brand-list">
              {brands.data?.map((b) => <option key={b.id} value={b.name} />)}
            </datalist>
          </div>

          <div>
            <label className="font-medium">Price</label>
            <input type="number" min={0} step="0.01" value={form.retailPrice} onChange={(e) => setForm({ ...form, retailPrice: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>

          <div>
            <label className="font-medium">QTY</label>
            <input type="number" min="0" step="0.001" value={form.openingStock} onChange={(e) => setForm({ ...form, openingStock: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>

          {enableUnits && (
            <div>
              <label className="font-medium">Unit (KG, PCS, LTR...)</label>
              <select value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select unit</option>
                {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </select>
            </div>
          )}

          <div>
            <label className="font-medium">Min Stock Alert</label>
            <input type="number" min={0} value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>

          <div>
            <label className="font-medium">Image <span className="text-xs text-slate-400">(optional)</span></label>
            <div className="mt-1 flex items-center gap-2">
              <label className="cursor-pointer rounded border px-3 py-2 text-xs font-medium hover:bg-slate-50">
                {form.imageUrl ? 'Change Image' : 'Upload Image'}
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0])} className="hidden" />
              </label>
              {form.imageUrl && (
                <>
                  <img src={form.imageUrl} alt="Preview" className="h-8 w-8 rounded border bg-white object-cover" />
                  <button type="button" onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))} className="text-xs text-red-500">Remove</button>
                </>
              )}
            </div>
          </div>

          <CustomFieldsSection entity="PRODUCT" values={customValues} onChange={setCustomValues} />

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createProd.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {createProd.isPending ? 'Saving…' : 'Save Product'}
            </button>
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
