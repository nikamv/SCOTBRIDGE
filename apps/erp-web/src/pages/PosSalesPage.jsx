import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';

export default function PosSalesPage() {
  const { firmId, firmScopeId, activeFirm, branchId, tenant, isNonGst } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState('billing');
  const [saleType, setSaleType] = useState('POS');
  const [search, setSearch] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [payMethod, setPayMethod] = useState('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [previewSale, setPreviewSale] = useState(null);

  const whId = warehouseId || activeFirm?.warehouses?.[0]?.id || '';
  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const products = useQuery({ queryKey: ['erp-products-pos', firmScopeId, search], queryFn: () => erpApi(`/products?${fq}pageSize=50&search=${encodeURIComponent(search)}`), enabled: Boolean(firmId) });
  const customers = useQuery({ queryKey: ['erp-customers-pos', firmScopeId], queryFn: () => erpApi(`/customers?${fq}pageSize=100`), enabled: Boolean(firmId) });
  const sales = useQuery({ queryKey: ['erp-sales', firmScopeId], queryFn: () => erpApi(`/sales?${fq}pageSize=50`), enabled: Boolean(firmId) && tab === 'history' });
  const hasCustomDesigner = !tenant?.enabledModules?.length || tenant.enabledModules.includes('invoice_templates');
  const templates = useQuery({ queryKey: ['erp-tpls-all', firmScopeId], queryFn: () => erpApi(`/invoice-templates${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) && hasCustomDesigner });

  const activeTemplateFor = (docType) =>
    templates.data?.find((t) => t.docType === docType && t.isDefault)?.config ||
    templates.data?.find((t) => t.docType === docType)?.config;

  const addToCart = (p) => {
    const price = saleType === 'WHOLESALE' ? p.wholesalePrice || p.retailPrice : p.retailPrice;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { productId: p.id, name: p.name, sku: p.sku, quantity: 1, price, taxRate: isNonGst ? 0 : p.taxRate }];
    });
  };

  const handleScan = (e) => {
    e.preventDefault();
    const q = scanCode.trim().toLowerCase();
    if (!q) return;
    const match = products.data?.items.find(
      (p) => p.barcode?.toLowerCase() === q || p.sku?.toLowerCase() === q || p.industryData?.rfid?.toLowerCase() === q,
    );
    if (!match) return push(`No product found for code "${scanCode}"`, 'error');
    addToCart(match);
    setScanCode('');
    push(`Scanned: ${match.name}`);
  };

  const subtotal = cart.reduce((s, i) => s + i.quantity * i.price, 0);
  const tax = isNonGst ? 0 : cart.reduce((s, i) => s + (i.quantity * i.price * i.taxRate) / 100, 0);
  const grandTotal = Math.max(0, Math.round(subtotal + tax - Number(discount || 0)));

  const createSale = useMutation({
    mutationFn: (body) => erpApi('/sales', { method: 'POST', body }),
    onSuccess: (created) => {
      setCart([]);
      setDiscount(0);
      setPaidAmount('');
      setPreviewSale(created);
      qc.invalidateQueries({ queryKey: ['erp-sales'] });
      qc.invalidateQueries({ queryKey: ['erp-products-pos'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      push(`Invoice ${created.invoiceNo} created`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const cancelSale = useMutation({
    mutationFn: (id) => erpApi(`/sales/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-sales'] }); push('Invoice cancelled & stock restored'); },
    onError: (e) => push(e.message, 'error'),
  });

  const checkout = () => {
    if (!cart.length) return push('Add items to cart first', 'error');
    const amt = paidAmount === '' ? grandTotal : Number(paidAmount);
    createSale.mutate({
      firmId,
      branchId: branchId || null,
      warehouseId: whId,
      customerId: customerId || null,
      type: saleType,
      discount: Number(discount || 0),
      items: cart.map(({ productId, quantity, price, taxRate }) => ({ productId, quantity, price, taxRate: isNonGst ? 0 : taxRate })),
      payments: amt > 0 ? [{ method: payMethod, amount: amt }] : [],
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="POS & Sales Billing" subtitle="Retail, Wholesale and POS billing with automatic stock deduction" />

      <div className="flex gap-2 border-b text-sm">
        {[['billing', 'New Bill / POS'], ['history', 'Sales History']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      {tab === 'billing' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {['POS', 'RETAIL', 'WHOLESALE', 'ESTIMATE', 'QUOTATION'].map((t) => (
                <button key={t} onClick={() => setSaleType(t)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${saleType === t ? 'bg-blue-600 text-white' : 'border bg-white'}`}>
                  {t}
                </button>
              ))}
              <form onSubmit={handleScan} className="ml-auto flex gap-2">
                <input placeholder="Scan Barcode / RFID (Enter)" value={scanCode} onChange={(e) => setScanCode(e.target.value)} className="w-52 rounded-lg border bg-white px-3 py-1.5 text-xs font-mono" />
                <input placeholder="Search product..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-44 rounded-lg border bg-white px-3 py-1.5 text-xs" />
              </form>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {products.data?.items.map((p) => (
                <button key={p.id} onClick={() => addToCart(p)} className="rounded-xl border bg-white p-3 text-left transition hover:border-blue-500">
                  <div className="truncate font-semibold text-sm">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.sku} • Stock: {p.totalStock}</div>
                  <div className="mt-2 font-bold text-blue-600 text-sm">{inr(saleType === 'WHOLESALE' ? p.wholesalePrice || p.retailPrice : p.retailPrice)}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border bg-white p-4 space-y-4 text-sm">
            <div className="font-semibold text-base">Current Bill ({saleType})</div>
            <div className="grid grid-cols-2 gap-2">
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded border px-2 py-1.5 text-xs">
                <option value="">Walk-in Customer</option>
                {customers.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={whId} onChange={(e) => setWarehouseId(e.target.value)} className="rounded border px-2 py-1.5 text-xs">
                {activeFirm?.warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>

            <div className="divide-y max-h-60 overflow-y-auto">
              {cart.length === 0 && <div className="py-6 text-center text-xs text-slate-500">Click products to add</div>}
              {cart.map((c, i) => (
                <div key={c.productId} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-slate-500">{inr(c.price)} + {c.taxRate}% tax</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={c.quantity}
                      onChange={(e) => {
                        const next = [...cart];
                        next[i] = { ...c, quantity: Math.max(1, Number(e.target.value)) };
                        setCart(next);
                      }}
                      className="w-14 rounded border px-1.5 py-1 text-center"
                    />
                    <button onClick={() => setCart(cart.filter((_, idx) => idx !== i))} className="text-red-500 px-1">✕</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t pt-3 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{inr(subtotal)}</span></div>
              {!isNonGst && <div className="flex justify-between"><span>Tax</span><span>{inr(tax)}</span></div>}
              <div className="flex items-center justify-between">
                <span>Discount</span>
                <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-24 rounded border px-2 py-1 text-right" />
              </div>
              <div className="flex justify-between text-base font-bold pt-1"><span>Grand Total</span><span>{inr(grandTotal)}</span></div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="rounded border px-2 py-1.5 text-xs">
                <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="BANK">Bank</option>
              </select>
              <input type="number" placeholder={`Paid (${grandTotal})`} value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="rounded border px-2 py-1.5 text-xs" />
            </div>

            <button onClick={checkout} disabled={createSale.isPending} className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white">
              {createSale.isPending ? 'Saving...' : `Complete ${saleType} Bill`}
            </button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y">
              {sales.data?.items.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{s.invoiceNo}</td>
                  <td className="px-4 py-3 text-xs">{s.type}</td>
                  <td className="px-4 py-3">{s.customer?.name || 'Walk-in'}</td>
                  <td className="px-4 py-3 font-medium">{inr(s.total)}</td>
                  <td className="px-4 py-3">{inr(s.paid)}</td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button onClick={() => setPreviewSale(s)} className="rounded border px-2.5 py-1 text-xs">Print</button>
                    {s.status === 'CONFIRMED' && (
                      <button onClick={() => cancelSale.mutate(s.id)} className="rounded bg-red-600 px-2.5 py-1 text-xs text-white">Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
