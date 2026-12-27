import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import CustomFieldsSection from '../components/CustomFieldsSection.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';

const emptyForm = () => ({
  supplierId: '',
  billNo: '',
  productName: '',
  categoryName: '',
  brandName: '',
  quantity: 1,
  price: 0,
  retailPrice: '',
  paid: 0,
});

export default function PurchasesPage() {
  const { firmId, firmScopeId, activeFirm, tenant, isNonGst } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [previewPurchase, setPreviewPurchase] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [customValues, setCustomValues] = useState({});
  const firmTaxRate = isNonGst ? 0 : Number(activeFirm?.settings?.defaultTaxRate || 0);

  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const purchases = useQuery({ queryKey: ['erp-purchases', firmScopeId], queryFn: () => erpApi(`/purchases?${fq}pageSize=50`), enabled: Boolean(firmId) });
  const suppliers = useQuery({ queryKey: ['erp-suppliers', firmScopeId], queryFn: () => erpApi(`/suppliers?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const products = useQuery({ queryKey: ['erp-products-min', firmScopeId], queryFn: () => erpApi(`/products?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const cats = useQuery({ queryKey: ['erp-cats', firmScopeId], queryFn: () => erpApi(`/categories${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
  const brands = useQuery({ queryKey: ['erp-brands', firmScopeId], queryFn: () => erpApi(`/brands${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });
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
  const matchedProduct = prodList.find((p) => p.name.toLowerCase() === form.productName.trim().toLowerCase());
  const isNewProduct = Boolean(form.productName.trim()) && !matchedProduct;

  const subtotal = Number(form.quantity || 0) * Number(form.price || 0);
  const taxAmt = (subtotal * firmTaxRate) / 100;
  const billTotal = Number((subtotal + taxAmt).toFixed(2));

  const createMut = useMutation({
    mutationFn: (body) => erpApi('/purchases', { method: 'POST', body }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['erp-purchases'] });
      qc.invalidateQueries({ queryKey: ['erp-products'] });
      qc.invalidateQueries({ queryKey: ['erp-products-min'] });
      qc.invalidateQueries({ queryKey: ['erp-inv'] });
      qc.invalidateQueries({ queryKey: ['erp-mov'] });
      qc.invalidateQueries({ queryKey: ['erp-cats'] });
      qc.invalidateQueries({ queryKey: ['erp-brands'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      setOpen(false);
      setForm(emptyForm());
      setCustomValues({});
      setPreviewPurchase(created);
      push(`Purchase ${created.billNo} recorded — product & stock updated`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const whId = activeFirm?.warehouses?.[0]?.id;
    if (!whId) return push('No warehouse configured for this firm', 'error');
    if (!form.productName.trim()) return push('Product is required', 'error');
    if (isNewProduct && !form.categoryName.trim()) return push('Category is required for a new product', 'error');
    if (Number(form.quantity) <= 0) return push('Quantity must be greater than 0', 'error');
    if (Number(form.paid) > billTotal) return push('Paid amount cannot exceed bill total', 'error');

    const item = matchedProduct
      ? {
          productId: matchedProduct.id,
          quantity: Number(form.quantity),
          price: Number(form.price),
          taxRate: firmTaxRate,
        }
      : {
          productName: form.productName.trim(),
          categoryName: form.categoryName.trim(),
          brandName: form.brandName.trim() || null,
          retailPrice: form.retailPrice === '' ? Number(form.price) : Number(form.retailPrice),
          quantity: Number(form.quantity),
          price: Number(form.price),
          taxRate: firmTaxRate,
        };

    createMut.mutate({
      firmId,
      warehouseId: whId,
      supplierId: form.supplierId,
      billNo: form.billNo.trim(),
      items: [item],
      payments: Number(form.paid) > 0 ? [{ method: 'BANK', amount: Number(form.paid) }] : [],
      customValues,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Record supplier purchase bills — automatically creates new products & updates stock"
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

      <Modal open={open} onClose={() => setOpen(false)} title="Record Purchase Bill" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="font-medium">Supplier *</label>
              <select required value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select supplier</option>
                {suppliers.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-medium">Bill / Invoice No <span className="text-xs text-slate-400">(auto if blank)</span></label>
              <input placeholder="Auto (PUR-2026-27-00001)" value={form.billNo} onChange={(e) => setForm({ ...form, billNo: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="font-medium">Product * <span className="text-xs text-slate-400">(select or type new)</span></label>
              {isNewProduct && (
                <span className="rounded bg-emerald-600/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                  New Product — will be added to Products
                </span>
              )}
            </div>
            <input
              required
              list="erp-purch-prod-list"
              placeholder="Select existing or type new product name"
              value={form.productName}
              onChange={(e) => {
                const val = e.target.value;
                const hit = prodList.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
                setForm({ ...form, productName: val, ...(hit && hit.purchasePrice > 0 ? { price: hit.purchasePrice } : {}) });
              }}
              className="mt-1 w-full rounded border px-3 py-2"
            />
            <datalist id="erp-purch-prod-list">
              {prodList.map((p) => <option key={p.id} value={p.name} />)}
            </datalist>
          </div>

          {isNewProduct && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border p-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium">Category *</label>
                <input required list="erp-purch-cat-list" placeholder="Category" value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5 text-xs" />
                <datalist id="erp-purch-cat-list">{cats.data?.map((c) => <option key={c.id} value={c.name} />)}</datalist>
              </div>
              <div>
                <label className="text-xs font-medium">Brand <span className="text-slate-400">(opt)</span></label>
                <input list="erp-purch-brand-list" placeholder="Brand" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5 text-xs" />
                <datalist id="erp-purch-brand-list">{brands.data?.map((b) => <option key={b.id} value={b.name} />)}</datalist>
              </div>
              <div>
                <label className="text-xs font-medium">Selling Price</label>
                <input type="number" min={0} step="0.01" placeholder={String(form.price)} value={form.retailPrice} onChange={(e) => setForm({ ...form, retailPrice: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5 text-xs" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium">Qty *</label><input type="number" min={1} step="0.001" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
            <div><label className="text-xs font-medium">Purchase Price *</label><input type="number" min={0} step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          </div>

          <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
            <span>Bill Total {firmTaxRate > 0 ? `(incl. ${firmTaxRate}% GST)` : ''}</span>
            <span className="font-bold text-sm">{inr(billTotal)}</span>
          </div>

          <div><label className="font-medium">Paid Amount</label><input type="number" min={0} max={billTotal} step="0.01" value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>

          <CustomFieldsSection entity="PURCHASE" values={customValues} onChange={setCustomValues} />

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {createMut.isPending ? 'Saving…' : 'Save Purchase'}
            </button>
          </div>
        </form>
      </Modal>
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
