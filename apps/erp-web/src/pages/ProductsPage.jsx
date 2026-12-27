import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader } from '../components/UI.jsx';
import { DynamicFieldInput, renderDynamicCell, useDynamicForms } from '../components/DynamicFormEngine.jsx';

const CORE_PRODUCT_KEYS = new Set([
  'name', 'sku', 'barcode', 'hsn', 'description', 'categoryName', 'brandName', 'unitId',
  'purchasePrice', 'retailPrice', 'wholesalePrice', 'mrp', 'taxRate', 'openingStock', 'minStock', 'imageUrl',
]);

export default function ProductsPage() {
  const { firmId, firmScopeId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editingProd, setEditingProd] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [values, setValues] = useState({});

  const { forms, activeForm, setActiveFormId } = useDynamicForms('PRODUCT');

  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const products = useQuery({ queryKey: ['erp-products', firmScopeId, search], queryFn: () => erpApi(`/products?${fq}pageSize=50&search=${encodeURIComponent(search)}`), enabled: Boolean(firmId) });
  const cats = useQuery({ queryKey: ['erp-cats', firmScopeId], queryFn: () => erpApi(`/categories${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const brands = useQuery({ queryKey: ['erp-brands', firmScopeId], queryFn: () => erpApi(`/brands${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const units = useQuery({ queryKey: ['erp-units'], queryFn: () => erpApi('/units') });

  const createProd = useMutation({
    mutationFn: (body) => erpApi('/products', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-cats'] });
      qc.invalidateQueries({ queryKey: ['erp-brands'] });
      qc.invalidateQueries({ queryKey: ['erp-inv'] });
      setOpen(false);
      setEditingProd(null);
      setValues({});
      push('Product created');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updateProd = useMutation({
    mutationFn: ({ id, body }) => erpApi(`/products/${id}`, { method: 'PUT', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-cats'] });
      qc.invalidateQueries({ queryKey: ['erp-brands'] });
      setOpen(false);
      setEditingProd(null);
      setValues({});
      push('Product updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteProd = useMutation({
    mutationFn: (id) => erpApi(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      push('Product removed');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const openEdit = (p) => {
    setEditingProd(p);
    if (p.industryData?.formId && forms.some((f) => f.id === p.industryData.formId)) {
      setActiveFormId(p.industryData.formId);
    }
    setValues({
      ...(p.industryData?.values || {}),
      name: p.name || '',
      sku: p.sku || '',
      barcode: p.barcode || '',
      hsn: p.hsn || '',
      description: p.description || '',
      categoryName: p.category?.name || '',
      brandName: p.brand?.name || '',
      unitId: p.unitId || p.unit?.id || '',
      purchasePrice: p.purchasePrice ?? 0,
      retailPrice: p.retailPrice ?? 0,
      wholesalePrice: p.wholesalePrice ?? 0,
      mrp: p.mrp ?? 0,
      taxRate: p.taxRate ?? 0,
      openingStock: p.totalStock ?? 0,
      minStock: p.minStock ?? 5,
      imageUrl: p.imageUrl || '',
    });
    setOpen(true);
  };

  const importMut = useMutation({
    mutationFn: () =>
      erpApi('/products/bulk-import', {
        method: 'POST',
        body: { firmId, warehouseId: activeFirm?.warehouses?.[0]?.id, rows: importRows },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-inv'] });
      setImportOpen(false);
      setImportRows([]);
      push(`Imported ${r.created} new & updated ${r.updated} products`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const handleCsvFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || '').split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return push('CSV needs a header row and at least 1 product row', 'error');
      const headers = lines[0].split(',').map((h) => h.trim());
      const parsed = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const obj = {};
        headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
        return obj;
      }).filter((r) => r.name && r.sku);
      setImportRows(parsed);
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const csv = 'name,sku,barcode,hsn,purchasePrice,retailPrice,wholesalePrice,mrp,taxRate,openingStock\nCotton Shirt Blue,SHIRT-001,890123456001,6205,450,899,650,999,5,25\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'scotbridge-stock-import-sample.csv';
    a.click();
  };

  const handleSave = (e) => {
    e.preventDefault();
    const custom = {};
    for (const [k, v] of Object.entries(values)) {
      if (!CORE_PRODUCT_KEYS.has(k) && v !== '' && v !== null && v !== undefined) custom[k] = v;
    }
    const base = {
      name: String(values.name || '').trim(),
      ...(values.sku ? { sku: String(values.sku).trim() } : {}),
      ...(values.barcode ? { barcode: String(values.barcode).trim() } : {}),
      ...(values.hsn ? { hsn: String(values.hsn).trim() } : {}),
      ...(values.description ? { description: String(values.description).trim() } : {}),
      categoryName: values.categoryName ? String(values.categoryName).trim() : null,
      brandName: values.brandName ? String(values.brandName).trim() : null,
      unitId: values.unitId || null,
      purchasePrice: Number(values.purchasePrice || 0),
      retailPrice: Number(values.retailPrice || 0),
      wholesalePrice: Number(values.wholesalePrice || 0),
      mrp: Number(values.mrp || 0),
      taxRate: Number(values.taxRate || 0),
      minStock: Number(values.minStock ?? 5),
      imageUrl: values.imageUrl || null,
      industryData: { formId: activeForm?.id, formName: activeForm?.name, values: custom },
    };
    if (editingProd) {
      updateProd.mutate({ id: editingProd.id, body: base });
    } else {
      createProd.mutate({
        ...base,
        firmId,
        openingStock: Number(values.openingStock || 0),
        warehouseId: activeFirm?.warehouses?.[0]?.id,
      });
    }
  };

  const tableFields = (activeForm?.fields || []).filter((f) => f.showInTable !== false && f.type !== 'IMAGE');
  const formFields = activeForm?.fields || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Catalog"
        subtitle="Dynamic product catalog — customize fields & columns in Form Builder"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/forms" className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">Customize Forms</Link>
            <button onClick={() => setImportOpen(true)} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">Import Stock (CSV)</button>
            <button onClick={() => { setEditingProd(null); setValues({}); setOpen(true); }} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Product</button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          placeholder="Search products..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-sm rounded-lg border bg-white px-3 py-2 text-sm"
        />
        {forms.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Form View:</span>
            <select value={activeForm?.id || ''} onChange={(e) => setActiveFormId(e.target.value)} className="rounded border px-2.5 py-1.5 font-medium">
              {forms.map((f) => <option key={f.id} value={f.id}>{f.name}{f.isDefault ? ' (Default)' : ''}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              {tableFields.map((f) => <th key={f.key} className="px-4 py-3">{f.label}</th>)}
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {products.data?.items.map((p) => (
              <tr key={p.id}>
                {tableFields.map((f) => (
                  <td key={f.key} className="px-4 py-3">{renderDynamicCell(f, p)}</td>
                ))}
                <td className="px-4 py-3 text-right space-x-2">
                  <button onClick={() => openEdit(p)} className="rounded border px-2.5 py-1 text-xs font-medium">Edit</button>
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete product "${p.name}"?`)) deleteProd.mutate(p.id);
                    }}
                    className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {products.data?.items.length === 0 && (
              <tr><td colSpan={Math.max(1, tableFields.length + 1)} className="px-4 py-6 text-center text-slate-500">No products yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => { setOpen(false); setEditingProd(null); }} title={editingProd ? `Edit Product — ${editingProd.name}` : 'Add Product'}>
        <form onSubmit={handleSave} className="space-y-4 text-sm">
          {forms.length > 1 && (
            <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
              <span className="font-medium text-slate-500">Product Form:</span>
              <select
                value={activeForm?.id || ''}
                onChange={(e) => { setActiveFormId(e.target.value); setValues({}); }}
                className="rounded border px-2.5 py-1 font-medium"
              >
                {forms.map((f) => <option key={f.id} value={f.id}>{f.name}{f.isDefault ? ' (Default)' : ''}</option>)}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {formFields
              .filter((f) => !(editingProd && f.key === 'openingStock'))
              .map((f) => (
              <div key={f.key} className={f.key === 'name' ? 'sm:col-span-2' : ''}>
                <DynamicFieldInput
                  field={f}
                  value={values[f.key]}
                  onChange={(v) => setValues((p) => ({ ...p, [f.key]: v }))}
                  categories={cats.data || []}
                  brands={brands.data || []}
                  units={units.data || []}
                  onImageError={(msg) => push(msg, 'error')}
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <button type="button" onClick={() => { setOpen(false); setEditingProd(null); }} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createProd.isPending || updateProd.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {createProd.isPending || updateProd.isPending ? 'Saving…' : editingProd ? 'Update Product' : 'Save Product'}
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
