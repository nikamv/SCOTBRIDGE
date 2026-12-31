import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';
import { DynamicFieldInput, renderDynamicCell, useDynamicForms } from '../components/DynamicFormEngine.jsx';

const SALE_TYPES = ['ALL', 'RETAIL', 'WHOLESALE', 'POS', 'ESTIMATE', 'QUOTATION'];
const CORE_SALE_KEYS = new Set(['type', 'customerId', 'items', 'discount', 'paid']);

export default function SalesPage() {
  const { firmId, firmScopeId, activeFirm, branchId, tenant, isNonGst } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [previewSale, setPreviewSale] = useState(null);

  const [values, setValues] = useState({ type: 'RETAIL' });
  const [warehouseId, setWarehouseId] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [items, setItems] = useState([{ productId: '', quantity: 1, price: 0, taxRate: 0 }]);

  const { forms, activeForm, setActiveFormId } = useDynamicForms('SALE');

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
  const grandTotal = Math.max(0, Math.round(subtotal + tax - Number(values.discount || 0)));

  const createSaleMut = useMutation({
    mutationFn: (body) => erpApi('/sales', { method: 'POST', body }),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: ['erp-sales'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      setCreateOpen(false);
      setValues({ type: 'RETAIL' });
      setItems([{ productId: '', quantity: 1, price: 0, taxRate: 0 }]);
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
    const rate = values.type === 'WHOLESALE' ? Number(p.wholesalePrice || p.retailPrice) : Number(p.retailPrice);
    const taxRate = isNonGst ? 0 : Number(p.taxRate || activeFirm?.settings?.defaultTaxRate || 0);
    updateLine(idx, { productId, price: rate, taxRate });
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.productId && Number(it.quantity) > 0);
    if (!validItems.length) return push('Select at least one product', 'error');
    if (!whId) return push('No warehouse configured for this firm', 'error');
    const paid = values.paid === undefined || values.paid === '' ? grandTotal : Number(values.paid);

    const custom = {};
    for (const [k, v] of Object.entries(values)) {
      if (!CORE_SALE_KEYS.has(k) && v !== '' && v !== null && v !== undefined) custom[k] = v;
    }

    createSaleMut.mutate({
      firmId,
      branchId: branchId || null,
      warehouseId: whId,
      customerId: values.customerId || null,
      type: values.type || 'RETAIL',
      discount: Number(values.discount || 0),
      items: validItems.map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        price: Number(it.price),
        taxRate: isNonGst ? 0 : Number(it.taxRate || 0),
      })),
      payments: paid > 0 ? [{ method: payMethod, amount: paid }] : [],
      customData: { formId: activeForm?.id, formName: activeForm?.name, values: custom },
    });
  };

  const confirmedSales = saleList.filter((s) => s.status === 'CONFIRMED');
  const totalAmount = confirmedSales.reduce((s, x) => s + Number(x.total || 0), 0);
  const totalPaid = confirmedSales.reduce((s, x) => s + Number(x.paid || 0), 0);
  const totalDue = Math.max(0, totalAmount - totalPaid);

  const tableFields = (activeForm?.fields || []).filter((f) => f.showInTable !== false && f.type !== 'LINE_ITEMS');
  const formFields = activeForm?.fields || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Invoices"
        subtitle="Create Retail & Wholesale invoices, Estimates, Quotations and manage sales history"
        action={
          <div className="flex gap-2">
            <Link to="/forms" className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">Customize Forms</Link>
            <button onClick={() => { setValues({ type: typeFilter !== 'ALL' ? typeFilter : 'RETAIL' }); setCreateOpen(true); }} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              + New Sale / Invoice
            </button>
          </div>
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
        <div className="flex items-center gap-2">
          {forms.length > 1 && (
            <select value={activeForm?.id || ''} onChange={(e) => setActiveFormId(e.target.value)} className="rounded border px-2.5 py-1.5 text-xs font-medium">
              {forms.map((f) => <option key={f.id} value={f.id}>{f.name}{f.isDefault ? ' (Default)' : ''}</option>)}
            </select>
          )}
          <input
            placeholder="Search invoice #, customer, mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64 rounded-lg border bg-white px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {sales.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          Failed to load sales: {sales.error.message}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              {tableFields.map((f) => <th key={f.key} className="px-4 py-3">{f.label}</th>)}
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Total</th>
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
                  {tableFields.map((f) => (
                    <td key={f.key} className="px-4 py-3">{renderDynamicCell(f, s)}</td>
                  ))}
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 font-medium">{inr(s.total)}</td>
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
            {!sales.isLoading && !saleList.length && (
              <tr>
                <td colSpan={tableFields.length + 6} className="px-4 py-8 text-center text-xs text-slate-400">
                  {typeFilter !== 'ALL' ? (
                    <>
                      No <strong>{typeFilter}</strong> sales found{search ? ` matching "${search}"` : ''}.{' '}
                      <button type="button" onClick={() => { setTypeFilter('ALL'); setSearch(''); }} className="font-semibold text-blue-500 underline">
                        Show All
                      </button>
                    </>
                  ) : (
                    <>
                      No sales found. Click <strong>+ New Sale / Invoice</strong> to create one.
                    </>
                  )}
                </td>
              </tr>
            )}
            {sales.isLoading && (
              <tr>
                <td colSpan={tableFields.length + 6} className="px-4 py-8 text-center text-xs text-slate-400">
                  Loading sales...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* New Sale / Invoice Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Sale / Invoice" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-sm">
          {forms.length > 1 && (
            <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
              <span className="font-medium text-slate-500">Sales Form:</span>
              <select value={activeForm?.id || ''} onChange={(e) => { setActiveFormId(e.target.value); setValues({ type: 'RETAIL' }); }} className="rounded border px-2.5 py-1 font-medium">
                {forms.map((f) => <option key={f.id} value={f.id}>{f.name}{f.isDefault ? ' (Default)' : ''}</option>)}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {formFields.map((f) => {
              if (f.type === 'LINE_ITEMS') {
                return (
                  <div key={f.key} className="sm:col-span-2 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>{f.label}</span>
                      <button type="button" onClick={() => setItems((p) => [...p, { productId: '', quantity: 1, price: 0, taxRate: 0 }])} className="rounded border px-2 py-1 text-xs">
                        + Add Item
                      </button>
                    </div>
                    {items.map((it, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <select required value={it.productId} onChange={(e) => handleProductPick(idx, e.target.value)} className="col-span-12 sm:col-span-7 rounded border px-2 py-1.5">
                          <option value="">Select Product</option>
                          {prodList.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.totalStock}{p.unit?.symbol ? ` ${p.unit.symbol}` : ''})</option>)}
                        </select>
                        <input type="number" min="0.001" step="0.001" placeholder="Qty" value={it.quantity} onFocus={(e) => e.target.select()} onChange={(e) => updateLine(idx, { quantity: e.target.value })} className="col-span-5 sm:col-span-2 rounded border px-2 py-1.5" />
                        <input type="number" min={0} step="0.01" placeholder="Rate" value={it.price} onFocus={(e) => e.target.select()} onChange={(e) => updateLine(idx, { price: e.target.value })} className="col-span-5 sm:col-span-2 rounded border px-2 py-1.5" />
                        <button type="button" disabled={items.length === 1} onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-2 sm:col-span-1 text-red-500 disabled:opacity-30">✕</button>
                      </div>
                    ))}
                  </div>
                );
              }
              return (
                <div key={f.key}>
                  <DynamicFieldInput
                    field={f}
                    value={values[f.key]}
                    onChange={(v) => {
                      if (f.key === 'customerId') {
                        const cust = (customers.data?.items || []).find((c) => c.id === v);
                        if (cust) {
                          const nextType = cust.customerType === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';
                          setValues((p) => ({ ...p, customerId: v, type: nextType }));
                          setItems((prev) =>
                            prev.map((it) => {
                              const prod = prodList.find((x) => x.id === it.productId);
                              if (!prod) return it;
                              const price = nextType === 'WHOLESALE' ? Number(prod.wholesalePrice || prod.retailPrice) : Number(prod.retailPrice);
                              return { ...it, price };
                            }),
                          );
                          return;
                        }
                      }
                      setValues((p) => ({ ...p, [f.key]: v }));
                    }}
                    customers={customers.data?.items || []}
                  />
                </div>
              );
            })}

            <div>
              <label className="font-medium text-xs block">Warehouse</label>
              <select value={whId} onChange={(e) => setWarehouseId(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 text-sm">
                {activeFirm?.warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="font-medium text-xs block">Payment Method (Grand Total: {inr(grandTotal)})</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 text-sm">
                <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="BANK">Bank</option>
              </select>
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
