import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import CustomFieldsSection from '../components/CustomFieldsSection.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';

const emptyLine = () => ({ productId: '', quantity: 1, price: 0 });
const emptyQuickProd = () => ({ name: '', categoryName: '', brandName: '', unitId: '', retailPrice: 0, minStock: 5 });

export default function PurchasesPage() {
  const { firmId, firmScopeId, activeFirm, tenant, isNonGst } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [open, setOpen] = useState(false);
  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProd, setQuickProd] = useState(emptyQuickProd);
  const [previewPurchase, setPreviewPurchase] = useState(null);

  const [supplierId, setSupplierId] = useState('');
  const [billNo, setBillNo] = useState('');
  const [items, setItems] = useState([emptyLine]);
  const [payMethod, setPayMethod] = useState('BANK');
  const [paid, setPaid] = useState(0);
  const [customValues, setCustomValues] = useState({});

  const firmTaxRate = isNonGst ? 0 : Number(activeFirm?.settings?.defaultTaxRate || 0);
  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';

  const purchases = useQuery({ queryKey: ['erp-purchases', firmScopeId], queryFn: () => erpApi(`/purchases?${fq}pageSize=50`), enabled: Boolean(firmId) });
  const suppliers = useQuery({ queryKey: ['erp-suppliers', firmScopeId], queryFn: () => erpApi(`/suppliers?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const products = useQuery({ queryKey: ['erp-products-min', firmScopeId], queryFn: () => erpApi(`/products?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const cats = useQuery({ queryKey: ['erp-cats', firmScopeId], queryFn: () => erpApi(`/categories${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const brands = useQuery({ queryKey: ['erp-brands', firmScopeId], queryFn: () => erpApi(`/brands${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const formSettings = useQuery({ queryKey: ['erp-form-settings'], queryFn: () => erpApi('/custom-fields/settings') });
  const enableUnits = Boolean(formSettings.data?.enableUnits);
  const units = useQuery({ queryKey: ['erp-units'], queryFn: () => erpApi('/units'), enabled: enableUnits });

  const hasCustomDesigner = !tenant?.enabledModules?.length || tenant.enabledModules.includes('invoice_templates');
  const templates = useQuery({
    queryKey: ['erp-tpls-purch', firmScopeId],
    queryFn: () => erpApi(`/invoice-templates${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: Boolean(firmId) && hasCustomDesigner,
  });

  const purchaseTemplate =
    templates.data?.find((t) => t.docType === 'PURCHASE' && t.isDefault)?.config ||
    templates.data?.find((t) => t.docType === 'PURCHASE')?.config;

  const prodList = products.data?.items || [];

  const subtotal = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.price || 0), 0);
  const taxAmt = (subtotal * firmTaxRate) / 100;
  const billTotal = Number((subtotal + taxAmt).toFixed(2));

  const quickProdMut = useMutation({
    mutationFn: (body) => erpApi('/products', { method: 'POST', body }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-products-min'] });
      qc.invalidateQueries({ queryKey: ['erp-cats'] });
      qc.invalidateQueries({ queryKey: ['erp-brands'] });
      setItems((prev) => {
        const emptyIdx = prev.findIndex((x) => !x.productId);
        if (emptyIdx >= 0) {
          const next = [...prev];
          next[emptyIdx] = { productId: created.id, quantity: next[emptyIdx].quantity || 1, price: Number(created.retailPrice || 0) };
          return next;
        }
        return [...prev, { productId: created.id, quantity: 1, price: Number(created.retailPrice || 0) }];
      });
      setQuickProdOpen(false);
      setQuickProd(emptyQuickProd());
      push(`Product "${created.name}" added`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const createMut = useMutation({
    mutationFn: (body) => erpApi('/purchases', { method: 'POST', body }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['erp-purchases'] });
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-products-min'] });
      qc.invalidateQueries({ queryKey: ['erp-inv'] });
      qc.invalidateQueries({ queryKey: ['erp-mov'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      setOpen(false);
      setSupplierId('');
      setBillNo('');
      setItems([emptyLine()]);
      setPaid(0);
      setCustomValues({});
      setPreviewPurchase(created);
      push(`Purchase ${created.billNo} recorded & stock updated`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updateLine = (idx, patch) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleProductPick = (idx, productId) => {
    const hit = prodList.find((p) => p.id === productId);
    updateLine(idx, { productId, ...(hit && hit.purchasePrice > 0 ? { price: hit.purchasePrice } : {}) });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const whId = activeFirm?.warehouses?.[0]?.id;
    if (!whId) return push('No warehouse configured for this firm', 'error');
    const validItems = items.filter((it) => it.productId && Number(it.quantity) > 0);
    if (!validItems.length) return push('Select at least one product', 'error');
    if (Number(paid) > billTotal) return push('Paid amount cannot exceed bill total', 'error');

    createMut.mutate({
      firmId,
      warehouseId: whId,
      supplierId,
      billNo: billNo.trim() || undefined,
      items: validItems.map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        price: Number(it.price),
        taxRate: firmTaxRate,
      })),
      payments: Number(paid) > 0 ? [{ method: payMethod, amount: Number(paid) }] : [],
      customValues,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Record supplier purchase bills and update warehouse stock"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Record Purchase</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Bill No</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Actions</th></tr>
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
                <td className="px-4 py-3 text-right">
                  <button onClick={() => setPreviewPurchase(p)} className="rounded border px-2.5 py-1 text-xs font-medium">
                    View / Print
                  </button>
                </td>
              </tr>
            ))}
            {!purchases.data?.items.length && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-xs text-slate-400">No purchase bills yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Record Purchase Bill Modal */}
      <Modal open={open} onClose={() => setOpen(false)} title="Record Purchase Bill" maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="font-medium">Supplier *</label>
              <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select supplier</option>
                {suppliers.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-medium">Bill / Invoice No <span className="text-xs text-slate-400">(auto if blank)</span></label>
              <input placeholder="Auto (PUR-2026-27-00001)" value={billNo} onChange={(e) => setBillNo(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
              <span>Purchase Items</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setQuickProdOpen(true)} className="rounded border px-2.5 py-1 text-xs font-medium">
                  + Quick Add Product
                </button>
                <button type="button" onClick={() => setItems((p) => [...p, emptyLine()])} className="rounded border px-2.5 py-1 text-xs font-medium">
                  + Add Row
                </button>
              </div>
            </div>

            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                <select
                  required
                  value={it.productId}
                  onChange={(e) => handleProductPick(idx, e.target.value)}
                  className="col-span-6 rounded border px-2.5 py-2"
                >
                  <option value="">Select product</option>
                  {prodList.map((p) => <option key={p.id} value={p.id}>{p.name} (Stock: {p.totalStock}{p.unit?.symbol ? ` ${p.unit.symbol}` : ''})</option>)}
                </select>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  placeholder="Qty"
                  value={it.quantity}
                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  className="col-span-2 rounded border px-2 py-2"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  placeholder="Rate"
                  value={it.price}
                  onChange={(e) => updateLine(idx, { price: e.target.value })}
                  className="col-span-3 rounded border px-2 py-2"
                />
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-500 disabled:opacity-30"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
            <span>Bill Total {firmTaxRate > 0 ? `(incl. ${firmTaxRate}% GST)` : ''}</span>
            <span className="font-bold text-sm">{inr(billTotal)}</span>
          </div>

          {enableUnits && (
            <div>
              <label className="font-medium">Unit (KG, PCS, LTR...)</label>
              <select value={quickProd.unitId} onChange={(e) => setQuickProd({ ...quickProd, unitId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select unit</option>
                {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium">Payment Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="mt-1 w-full rounded border px-3 py-2">
                <option value="BANK">Bank</option><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option>
              </select>
            </div>
            <div>
              <label className="font-medium">Paid Amount</label>
              <input type="number" min={0} max={billTotal} step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
          </div>

          <CustomFieldsSection entity="PURCHASE" values={customValues} onChange={setCustomValues} />

          <div className="flex justify-end gap-2 border-t pt-3">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {createMut.isPending ? 'Saving…' : 'Save Purchase'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Product Modal (separate from Purchase Bill) */}
      <Modal open={quickProdOpen} onClose={() => setQuickProdOpen(false)} title="Quick Add Product" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            quickProdMut.mutate({
              firmId,
              name: quickProd.name.trim(),
              categoryName: quickProd.categoryName.trim(),
              brandName: quickProd.brandName.trim() || null,
              unitId: quickProd.unitId || null,
              retailPrice: Number(quickProd.retailPrice || 0),
              minStock: Number(quickProd.minStock || 5),
            });
          }}
          className="space-y-3 text-sm"
        >
          <div>
            <label className="font-medium">Product Name *</label>
            <input required placeholder="e.g. Sunflower Oil 1L" value={quickProd.name} onChange={(e) => setQuickProd({ ...quickProd, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>
          {enableUnits && (
            <div>
              <label className="font-medium">Unit (KG, PCS, LTR...)</label>
              <select value={quickProd.unitId} onChange={(e) => setQuickProd({ ...quickProd, unitId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select unit</option>
                {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium">Category *</label>
              <input required list="qp-cat-list" placeholder="Category" value={quickProd.categoryName} onChange={(e) => setQuickProd({ ...quickProd, categoryName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
              <datalist id="qp-cat-list">{cats.data?.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            </div>
            <div>
              <label className="font-medium">Brand <span className="text-xs text-slate-400">(opt)</span></label>
              <input list="qp-brand-list" placeholder="Brand" value={quickProd.brandName} onChange={(e) => setQuickProd({ ...quickProd, brandName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
              <datalist id="qp-brand-list">{brands.data?.map((b) => <option key={b.id} value={b.name} />)}</datalist>
            </div>
          </div>
          {enableUnits && (
            <div>
              <label className="font-medium">Unit (KG, PCS, LTR...)</label>
              <select value={quickProd.unitId} onChange={(e) => setQuickProd({ ...quickProd, unitId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select unit</option>
                {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium">Selling Price</label>
              <input type="number" min={0} step="0.01" value={quickProd.retailPrice} onChange={(e) => setQuickProd({ ...quickProd, retailPrice: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
            <div>
              <label className="font-medium">Min Stock Alert</label>
              <input type="number" min={0} value={quickProd.minStock} onChange={(e) => setQuickProd({ ...quickProd, minStock: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setQuickProdOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={quickProdMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {quickProdMut.isPending ? 'Adding…' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Purchase Invoice Preview & Print */}
      <Modal open={Boolean(previewPurchase)} onClose={() => setPreviewPurchase(null)} title={`Purchase Invoice ${previewPurchase?.billNo || ''}`} maxWidth="max-w-4xl">
        {previewPurchase && (
          <div className="space-y-4">
            <InvoiceRenderer
              config={purchaseTemplate ? { headerText: 'PURCHASE INVOICE', ...purchaseTemplate } : { headerText: 'PURCHASE INVOICE' }}
              firm={activeFirm}
              doc={{ ...previewPurchase, invoiceNo: previewPurchase.billNo, type: 'PURCHASE', customer: previewPurchase.supplier }}
              nonGst={isNonGst}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => window.print()} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
                Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
