import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, inr } from '../components/UI.jsx';
import InvoiceRenderer from '../components/InvoiceRenderer.jsx';

export default function PosPage() {
  const { firmId, firmScopeId, activeFirm, branchId, tenant, isNonGst } = useErpAuth();
  const { t } = useLocale();
  const { push } = useToast();
  const qc = useQueryClient();

  const [priceMode, setPriceMode] = useState('POS'); // POS | WHOLESALE
  const [search, setSearch] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [walkinName, setWalkinName] = useState('');
  const [walkinMobile, setWalkinMobile] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [cart, setCart] = useState([]);
  const [heldBills, setHeldBills] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [payMethod, setPayMethod] = useState('CASH');
  const [paidAmount, setPaidAmount] = useState('');
  const [paidEdited, setPaidEdited] = useState(false);
  const [previewSale, setPreviewSale] = useState(null);

  const whId = warehouseId || activeFirm?.warehouses?.[0]?.id || '';
  const fq = firmScopeId ? `firmId=${firmScopeId}&` : '';
  const products = useQuery({
    queryKey: ['erp-products-pos', firmScopeId, search],
    queryFn: () => erpApi(`/products?${fq}pageSize=50&search=${encodeURIComponent(search)}`),
    enabled: Boolean(firmId),
  });
  const customers = useQuery({
    queryKey: ['erp-customers-pos', firmScopeId],
    queryFn: () => erpApi(`/customers?${fq}pageSize=100`),
    enabled: Boolean(firmId),
  });
  const hasCustomDesigner = !tenant?.enabledModules?.length || tenant.enabledModules.includes('invoice_templates');
  const templates = useQuery({
    queryKey: ['erp-tpls-all', firmScopeId],
    queryFn: () => erpApi(`/invoice-templates${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: Boolean(firmId) && hasCustomDesigner,
  });

  const activeTemplateFor = (docType) =>
    templates.data?.find((t) => t.docType === docType && t.isDefault)?.config ||
    templates.data?.find((t) => t.docType === docType)?.config;

  const addToCart = (p) => {
    const avail = Number(p.totalStock ?? 0);
    const inCart = Number(cart.find((x) => x.productId === p.id)?.quantity ?? 0);
    if (avail <= 0) return push(`"${p.name}" is out of stock (0 available)`, 'error');
    if (inCart + 1 > avail) return push(`Only ${avail}${p.unit?.symbol ? ` ${p.unit.symbol}` : ''} of "${p.name}" available in stock`, 'error');

    const unitPrice = priceMode === 'WHOLESALE' ? Number(p.wholesalePrice || p.retailPrice) : Number(p.retailPrice);
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Number(next[idx].quantity) + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          price: unitPrice,
          taxRate: isNonGst ? 0 : Number(p.taxRate || activeFirm?.settings?.defaultTaxRate || 0),
          quantity: 1,
        },
      ];
    });
  };

  const handleScan = (e) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    const hit = products.data?.items?.find((p) => p.barcode === code || p.sku === code);
    if (hit) {
      addToCart(hit);
      setScanCode('');
      push(`Scanned: ${hit.name}`);
    } else {
      setSearch(code);
      push('Barcode not in current view — filtered search', 'error');
    }
  };

  const holdCurrentBill = () => {
    if (!cart.length) return;
    setHeldBills((prev) => [...prev, { id: Date.now(), cart, customerId, discount, at: new Date().toLocaleTimeString() }]);
    setCart([]);
    setCustomerId('');
    setDiscount(0);
    setPaidAmount('');
    push('Bill put on hold');
  };

  const resumeHeldBill = (held) => {
    setCart(held.cart);
    setCustomerId(held.customerId);
    setDiscount(held.discount);
    setHeldBills((prev) => prev.filter((b) => b.id !== held.id));
  };

  const subtotal = cart.reduce((s, c) => s + c.price * (Number(c.quantity) || 0), 0);
  const tax = isNonGst ? 0 : cart.reduce((s, c) => s + (c.price * (Number(c.quantity) || 0) * c.taxRate) / 100, 0);
  const grandTotal = Math.max(0, Math.round(subtotal + tax - Number(discount || 0)));

  const createSale = useMutation({
    mutationFn: (body) => erpApi('/sales', { method: 'POST', body }),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: ['erp-sales'] });
      qc.invalidateQueries({ queryKey: ['erp-products-pos'] });
      qc.invalidateQueries({ queryKey: ['erp-customers-pos'] });
      qc.invalidateQueries({ queryKey: ['erp-customers'] });
      qc.invalidateQueries({ queryKey: ['erp-dash'] });
      setCart([]);
      setCustomerId('');
      setWalkinName('');
      setWalkinMobile('');
      setDiscount(0);
      setPaidAmount('');
      setPaidEdited(false);
      setPreviewSale(sale);
      push(`POS Bill ${sale.invoiceNo} completed`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const checkout = () => {
    if (!cart.length) return push('Add items to cart first', 'error');
    if (!whId) return push('No warehouse configured for this firm', 'error');
    if (!customerId && !walkinName.trim()) return push('Walk-in Customer Name is required', 'error');
    if (cart.some((c) => !c.quantity || Number(c.quantity) <= 0)) return push('Enter valid quantity (> 0) for all items', 'error');
    const paid = paidEdited ? Number(paidAmount || 0) : grandTotal;
    createSale.mutate({
      firmId,
      branchId: branchId || null,
      warehouseId: whId,
      customerId: customerId || null,
      ...(!customerId && walkinName.trim()
        ? { walkinCustomer: { name: walkinName.trim(), mobile: walkinMobile.trim() || null } }
        : {}),
      type: 'POS',
      discount: Number(discount || 0),
      items: cart.map((c) => ({ productId: c.productId, quantity: Number(c.quantity), price: c.price, taxRate: c.taxRate })),
      payments: paid > 0 ? [{ method: payMethod, amount: paid }] : [],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('pos.title')}
        subtitle="Fast counter billing with barcode scanning, hold/resume bills and instant receipt printing"
        action={
          heldBills.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {heldBills.map((h, i) => (
                <button key={h.id} onClick={() => resumeHeldBill(h)} className="rounded border px-2.5 py-1.5 text-xs font-medium">
                  Resume #{i + 1} ({h.cart.length} items • {h.at})
                </button>
              ))}
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[['POS', 'Retail Rate'], ['WHOLESALE', 'Wholesale Rate']].map(([k, l]) => (
              <button
                key={k}
                onClick={() => setPriceMode(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${priceMode === k ? 'bg-blue-600 text-white' : 'border bg-white'}`}
              >
                {l}
              </button>
            ))}
            <form onSubmit={handleScan} className="ml-auto flex flex-wrap gap-2">
              <input placeholder="Scan Barcode / RFID (Enter)" value={scanCode} onChange={(e) => setScanCode(e.target.value)} className="w-52 rounded-lg border bg-white px-3 py-1.5 text-xs font-mono" />
              <input placeholder="Search product..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-44 rounded-lg border bg-white px-3 py-1.5 text-xs" />
            </form>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {products.data?.items.map((p) => {
              const outOfStock = Number(p.totalStock ?? 0) <= 0;
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className={`rounded-xl border bg-white p-3 text-left transition ${outOfStock ? 'opacity-60 border-red-500/40' : 'hover:border-blue-500'}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="truncate font-semibold text-sm">{p.name}</div>
                    {outOfStock && <span className="shrink-0 rounded bg-red-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-400">Out of Stock</span>}
                  </div>
                  <div className="text-xs text-slate-500">{p.sku} • Stock: {p.totalStock}{p.unit?.symbol ? ` ${p.unit.symbol}` : ''}</div>
                  <div className="mt-2 font-bold text-blue-600 text-sm">{inr(priceMode === 'WHOLESALE' ? p.wholesalePrice || p.retailPrice : p.retailPrice)}{p.unit?.symbol ? ` / ${p.unit.symbol}` : ''}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-4 space-y-4 text-sm">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-base">{t('pos.currentBill')}</div>
            {cart.length > 0 && (
              <button type="button" onClick={holdCurrentBill} className="rounded border px-2 py-1 text-xs">
                {t('pos.holdBill')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={customerId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCustomerId(nextId);
                const c = customers.data?.items.find((x) => x.id === nextId);
                const nextMode = c?.customerType === 'WHOLESALE' ? 'WHOLESALE' : 'POS';
                setPriceMode(nextMode);
                if (cart.length > 0 && products.data?.items?.length) {
                  setCart((prev) =>
                    prev.map((item) => {
                      const prod = products.data.items.find((p) => p.id === item.productId);
                      if (!prod) return item;
                      const price = nextMode === 'WHOLESALE' ? Number(prod.wholesalePrice || prod.retailPrice) : Number(prod.retailPrice);
                      return { ...item, price };
                    }),
                  );
                }
              }}
              className="rounded border px-2 py-1.5 text-xs"
            >
              <option value="">Walk-in Customer</option>
              {customers.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.customerType === 'WHOLESALE' ? ' [Wholesale]' : ''}{c.mobile ? ` (${c.mobile})` : ''}
                </option>
              ))}
            </select>
            <select value={whId} onChange={(e) => setWarehouseId(e.target.value)} className="rounded border px-2 py-1.5 text-xs">
              {activeFirm?.warehouses?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          {!customerId && (
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Walk-in Name * (auto-saves)"
                value={walkinName}
                onChange={(e) => setWalkinName(e.target.value)}
                className="rounded border px-2 py-1.5 text-xs"
              />
              <input
                placeholder="Mobile Number"
                value={walkinMobile}
                onChange={(e) => setWalkinMobile(e.target.value)}
                className="rounded border px-2 py-1.5 text-xs"
              />
            </div>
          )}

          <div className="divide-y max-h-60 overflow-y-auto">
            {cart.length === 0 && <div className="py-6 text-center text-xs text-slate-500">Click products or scan barcode to add</div>}
            {cart.map((c, i) => (
              <div key={c.productId} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-slate-500">{inr(c.price)}{!isNonGst ? ` + ${c.taxRate}% tax` : ''}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={c.quantity}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const next = [...cart];
                      next[i] = { ...c, quantity: e.target.value };
                      setCart(next);
                    }}
                    className="w-16 rounded border px-1.5 py-1 text-center"
                  />
                  <button onClick={() => setCart(cart.filter((_, idx) => idx !== i))} className="text-red-500 px-1">✕</button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t pt-3 text-xs">
            <div className="flex justify-between"><span>{t('common.subtotal')}</span><span>{inr(subtotal)}</span></div>
            {!isNonGst && <div className="flex justify-between"><span>{t('common.tax')}</span><span>{inr(tax)}</span></div>}
            <div className="flex items-center justify-between">
              <span>{t('common.discount')}</span>
              <input type="number" min={0} value={discount} onFocus={(e) => e.target.select()} onChange={(e) => setDiscount(e.target.value)} className="w-24 rounded border px-2 py-1 text-right" />
            </div>
            <div className="flex justify-between text-base font-bold pt-1"><span>{t('common.grandTotal')}</span><span>{inr(grandTotal)}</span></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="rounded border px-2 py-1.5 text-xs">
              <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="BANK">Bank</option>
            </select>
            <input
              type="number"
              placeholder="Paid amount"
              value={paidEdited ? paidAmount : (grandTotal > 0 ? grandTotal : '')}
              onFocus={(e) => e.target.select()}
              onChange={(e) => { setPaidEdited(true); setPaidAmount(e.target.value); }}
              className="rounded border px-2 py-1.5 text-xs"
            />
          </div>

          <button onClick={checkout} disabled={createSale.isPending} className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white">
            {createSale.isPending ? 'Completing…' : t('pos.completeBill')}
          </button>
        </div>
      </div>

      <Modal open={Boolean(previewSale)} onClose={() => setPreviewSale(null)} title={`POS Receipt ${previewSale?.invoiceNo || ''}`} maxWidth="max-w-4xl">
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
