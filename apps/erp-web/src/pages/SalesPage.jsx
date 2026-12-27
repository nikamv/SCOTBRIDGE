import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';

const SALE_TYPES = ['ALL', 'RETAIL', 'WHOLESALE', 'POS', 'ESTIMATE', 'QUOTATION'];

export default function SalesPage() {
  const { firmId, firmScopeId, activeFirm, branchId, tenant, isNonGst } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [previewSale, setPreviewSale] = useState(null);

  const [saleType, setSaleType] = useState('RETAIL');
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [payMethod, setPayMethod] = useState('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [items, setItems] = useState([{ productId: '', quantity: 1, price: 0, taxRate: 0 }]);

  const whId = warehouseId || activeFirm?.warehouses?.[0]?.id || '';
  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';

  const sales = useQuery({
    queryKey: ['erp-sales', firmScopeId, typeFilter, search],
    queryFn: () =>
      erpApi(
        `/sales?${fq}${typeFilter !== 'ALL' ? `type=${typeFilter}&` : ''}${search ? `search=${encodeURIComponent(search)}&` : ''}pageSize=50`,
      ),
    enabled: Boolean(firmId),
  });
  const products = useQuery({
    queryKey: ['erp-products-sales', firmScopeId],
    queryFn: () => erpApi(`/products?${fq}pageSize=100`),
    enabled: Boolean(firmId),
  });
  const customers = useQuery({
    queryKey: ['erp-customers-sales', firmScopeId],
    queryFn: () => erpApi(`/customers?${fq}pageSize=100`),
    enabled: Boolean(firmId),
  });
  const hasCustomDesigner = !tenant?.enabledModules?.length || tenant.enabledModules.includes('invoice_templates');
  const templates = useQuery({
    queryKey: ['erp-tpls-sales', firmScopeId],
    queryFn: () => erpApi(`/invoice-templates${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: Boolean(firmId) && hasCustomDesigner,
  });

  const activeTemplateFor = (docType) =>
    templates.data?.find((t) => t.docType === docType && t.isDefault)?.config ||
    templates.data?.find((t) => t.docType === docType)?.config;

  const prodList = products.data?.items || [];
  const saleList = sales.data?.items || [];

  const subtotal = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0);
  const tax = isNonGst ? 0 : items.reduce((s, it) => s + (Number(it.price || 0) * Number(it.quantity || 0) * Number(it.taxRate || 0)) / 100, 0);
  const grandTotal = Math.max(0, Math.round(subtotal + tax - Number(discount || 0)));

  const createSaleMut = useMutation({
    mutationFn: (body) => erpApi('/sales', { method: 'POST', body }),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: ['erp-sales'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      setCreateOpen(false);
      setItems([{ productId: '', quantity: 1, price: 0, taxRate: 0 }]);
      setDiscount(0);
      setPaidAmount('');
      setPreviewSale(sale);
      push(`Invoice ${sale.invoiceNo} created`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const cancelSaleMut = useMutation({
    mutationFn: (id) => erpApi(`/sales/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-sales'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      push('Sale cancelled & stock restored');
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
    const p = prodList.find((x) => x.id === productId);
    if (!p) return updateLine(idx, { productId });
    const rate = saleType === 'WHOLESALE' ? Number(p.wholesalePrice || p.retailPrice) : Number(p.retailPrice);
    updateLine(idx, { productId, price: rate, taxRate: isNonGst ? 0 : Number(p.taxRate || 0) });
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.productId && Number(it.quantity) > 0);
    if (!validItems.length) return push('Select at least one product', 'error');
    if (!whId) return push('No warehouse configured for this firm', 'error');
    const paid = paidAmount === '' ? grandTotal : Number(paidAmount);
    createSaleMut.mutate({
      firmId,
      branchId: branchId || null,
      warehouseId: whId,
      customerId: customerId || null,
      type: saleType,
      discount: Number(discount || 0),
      items: validItems.map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        price: Number(it.price),
        taxRate: isNonGst ? 0 : Number(it.taxRate || 0),
      })),
      payments: paid > 0 ? [{ method: payMethod, amount: paid }] : [],
    });
  };

  const confirmedSales = saleList.filter((s) => s.status === 'CONFIRMED');
  const totalAmount = confirmedSales.reduce((s, x) => s + Number(x.total || 0), 0);
  const totalPaid = confirmedSales.reduce((s, x) => s + Number(x.paid || 0), 0);
  const totalDue = Math.max(0, totalAmount - totalPaid);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Invoices"
        subtitle="Create Retail & Wholesale invoices, Estimates, Quotations and manage sales history"
        action={
          <button onClick={() => setCreateOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            + New Sale / Invoice
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card title="Invoices (Shown)" value={saleList.length} />
        <Card title="Total Sales" value={inr(totalAmount)} />
        <Card title="Collected" value={inr(totalPaid)} />
        <Card title="Balance Due" value={inr(totalDue)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SALE_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${typeFilter === t ? 'bg-blue-600 text-white' : 'border bg-white'}`}
            >
              {t}
            </button>
          ))}
        </div>
        <input
          placeholder="Search invoice #..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-60 rounded-lg border bg-white px-3 py-1.5 text-xs"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Paid</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {saleList.map((s) => {
              const due = Math.max(0, Number(s.total) - Number(s.paid));
              return (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{s.invoiceNo}</td>
                  <td className="px-4 py-3 text-xs">{s.type}</td>
                  <td className="px-4 py-3">{s.customer?.name || 'Walk-in'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 font-medium">{inr(s.total)}</td>
                  <td className="px-4 py-3">{inr(s.paid)}</td>
                  <td className="px-4 py-3 text-xs">{due > 0 ? <span className="text-amber-500 font-medium">{inr(due)}</span> : '—'}</td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button onClick={() => setPreviewSale(s)} className="rounded border px-2.5 py-1 text-xs">View / Print</button>
                    {s.status === 'CONFIRMED' && (
                      <button onClick={() => cancelSaleMut.mutate(s.id)} className="rounded bg-red-600 px-2.5 py-1 text-xs text-white">Cancel</button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!saleList.length && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-400">
                  No sales found. Click <strong>+ New Sale / Invoice</strong> to create one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* New Sale / Invoice Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Sale / Invoice" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Invoice Type</label>
              <select value={saleType} onChange={(e) => setSaleType(e.target.value)} className="w-full rounded border px-3 py-2">
                <option value="RETAIL">Retail Invoice</option>
                <option value="WHOLESALE">Wholesale Invoice</option>
                <option value="ESTIMATE">Estimate</option>
                <option value="QUOTATION">Quotation</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Customer</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full rounded border px-3 py-2">
                <option value="">Walk-in Customer</option>
                {customers.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Warehouse</label>
              <select value={whId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full rounded border px-3 py-2">
                {activeFirm?.warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Line Items</span>
              <button
                type="button"
                onClick={() => setItems((p) => [...p, { productId: '', quantity: 1, price: 0, taxRate: 0 }])}
                className="rounded border px-2 py-1 text-xs"
              >
                + Add Item
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                <select
                  required
                  value={it.productId}
                  onChange={(e) => handleProductPick(idx, e.target.value)}
                  className="col-span-5 rounded border px-2 py-1.5"
                >
                  <option value="">Select Product</option>
                  {prodList.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
                <input
                  type="number"
                  min={1}
                  placeholder="Qty"
                  value={it.quantity}
                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  className="col-span-2 rounded border px-2 py-1.5"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Rate"
                  value={it.price}
                  onChange={(e) => updateLine(idx, { price: e.target.value })}
                  className="col-span-2 rounded border px-2 py-1.5"
                />
                {!isNonGst && (
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="GST %"
                    value={it.taxRate}
                    onChange={(e) => updateLine(idx, { taxRate: e.target.value })}
                    className="col-span-2 rounded border px-2 py-1.5"
                  />
                )}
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

          <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-3 text-xs">
            <div>
              <label className="mb-1 block text-slate-500">Discount</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full rounded border px-3 py-1.5" />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Payment Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full rounded border px-3 py-1.5">
                <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="BANK">Bank</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Paid Amount (Grand Total: {inr(grandTotal)})</label>
              <input type="number" min={0} placeholder={String(grandTotal)} value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="w-full rounded border px-3 py-1.5" />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={createSaleMut.isPending} className="rounded bg-blue-600 px-5 py-2 font-semibold text-white">
              {createSaleMut.isPending ? 'Saving…' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Print / Preview Invoice Modal */}
      <Modal open={Boolean(previewSale)} onClose={() => setPreviewSale(null)} title={`Invoice ${previewSale?.invoiceNo || ''}`} maxWidth="max-w-4xl">
        {previewSale && (
          <div className="space-y-4">
            <InvoiceRenderer config={activeTemplateFor(previewSale.type)} firm={activeFirm} doc={previewSale} nonGst={isNonGst} />
            <div className="flex justify-end gap-2">
              <button onClick={() => window.print()} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Print / Save PDF</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
