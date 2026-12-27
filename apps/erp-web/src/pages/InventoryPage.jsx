import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, inr } from '../components/UI.jsx';
import { renderDynamicCell, useDynamicForms } from '../components/DynamicFormEngine.jsx';

export default function InventoryPage() {
  const { firmId, firmScopeId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('balances');
  const [tallySession, setTallySession] = useState(null);
  const [counts, setCounts] = useState({});
  const [tallyScan, setTallyScan] = useState('');
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({ productId: '', difference: 1, reason: '' });

  const fq = firmScopeId ? `?firmId=${firmScopeId}` : '';
  const balances = useQuery({ queryKey: ['erp-inv', firmScopeId], queryFn: () => erpApi(`/inventory${fq}`), enabled: Boolean(firmId) });
  const movements = useQuery({ queryKey: ['erp-mov', firmScopeId], queryFn: () => erpApi(`/inventory/movements${fq}`), enabled: Boolean(firmId) && tab === 'movements' });
  const tallies = useQuery({ queryKey: ['erp-tallies', firmScopeId], queryFn: () => erpApi(`/stock-tally${fq}`), enabled: Boolean(firmId) && tab === 'tally' });
  const products = useQuery({ queryKey: ['erp-products-inv', firmScopeId], queryFn: () => erpApi(`/products?${firmScopeId ? `firmId=${firmScopeId}&` : ''}pageSize=100`), enabled: Boolean(firmId) });

  const prodMap = new Map((products.data?.items || []).map((p) => [p.id, p]));
  const prodName = new Map((products.data?.items || []).map((p) => [p.id, `${p.name} (${p.sku})`]));
  const { activeForm: productForm } = useDynamicForms('PRODUCT');
  const stockCols = (productForm?.fields || []).filter((f) => f.showInTable !== false && !['name', 'openingStock', 'imageUrl'].includes(f.key) && f.type !== 'IMAGE');

  const adjustMut = useMutation({
    mutationFn: () => erpApi('/inventory/adjust', {
      method: 'POST',
      body: { firmId, warehouseId: activeFirm?.warehouses?.[0]?.id, reason: adjForm.reason, items: [{ productId: adjForm.productId, difference: Number(adjForm.difference) }] },
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-inv'] }); qc.invalidateQueries({ queryKey: ['erp-mov'] }); setAdjOpen(false); push('Stock adjusted'); },
    onError: (e) => push(e.message, 'error'),
  });

  const startTally = useMutation({
    mutationFn: () => erpApi('/stock-tally', { method: 'POST', body: { firmId, warehouseId: activeFirm?.warehouses?.[0]?.id, remarks: 'Physical count' } }),
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ['erp-tallies'] }); setTallySession(s); push('Stock tally session created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const saveTally = useMutation({
    mutationFn: ({ id, submit }) =>
      erpApi(`/stock-tally/${id}/items`, {
        method: 'PUT',
        body: {
          submit,
          items: Object.entries(counts).map(([productId, physicalQty]) => ({ productId, physicalQty: Number(physicalQty) })),
        },
      }),
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ['erp-tallies'] }); setTallySession(s); push('Tally saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const approveTally = useMutation({
    mutationFn: ({ id, approve }) => erpApi(`/stock-tally/${id}/approve`, { method: 'POST', body: { approve } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-tallies'] });
      qc.invalidateQueries({ queryKey: ['erp-inv'] });
      setTallySession(null);
      push('Stock tally finalized');
    },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory & Stock Tally"
        subtitle="Real-time warehouse stock balances, movements, adjustments and physical stock verification"
        action={
          <div className="flex gap-2">
            <button onClick={() => setAdjOpen(true)} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">+ Stock Adjustment</button>
            {tab === 'tally' && (
              <button onClick={() => startTally.mutate()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
                + New Stock Tally
              </button>
            )}
          </div>
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {[['balances', 'Stock Balances'], ['movements', 'Stock Ledger'], ['tally', 'Stock Tally']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      {tab === 'balances' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                {stockCols.map((f) => <th key={f.key} className="px-4 py-3">{f.label}</th>)}
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {balances.data?.map((b) => {
                const fullProd = prodMap.get(b.productId);
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium">{b.productName}</td>
                    {stockCols.map((f) => (
                      <td key={f.key} className="px-4 py-3">{fullProd ? renderDynamicCell(f, fullProd) : '—'}</td>
                    ))}
                    <td className="px-4 py-3">{b.warehouse}</td>
                    <td className="px-4 py-3 font-semibold">{b.quantity} {fullProd?.unit?.symbol || ''}</td>
                    <td className="px-4 py-3">{inr(b.value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movements' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Type</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Date</th></tr>
            </thead>
            <tbody className="divide-y">
              {movements.data?.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{m.type}</td>
                  <td className="px-4 py-3 text-xs">{prodName.get(m.productId) || m.productId.slice(0, 8)}</td>
                  <td className={`px-4 py-3 font-semibold ${m.quantity < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{m.quantity}</td>
                  <td className="px-4 py-3 text-xs">{m.refType || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(m.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tally' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Created</th><th className="px-4 py-3">Items</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {tallies.data?.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 text-xs">{new Date(s.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3">{s.items?.length || 0} products</td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button onClick={() => setTallySession(s)} className="rounded border px-2.5 py-1 text-xs">Open</button>
                    {(s.status === 'DRAFT' || s.status === 'SUBMITTED') && (
                      <button onClick={() => approveTally.mutate({ id: s.id, approve: true })} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Approve</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(tallySession)} onClose={() => setTallySession(null)} title="Physical Stock Tally">
        {tallySession && (
          <div className="space-y-4 text-sm">
            {tallySession.status === 'DRAFT' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = tallyScan.trim().toLowerCase();
                  if (!q) return;
                  const match = products.data?.items.find((p) => p.barcode?.toLowerCase() === q || p.sku?.toLowerCase() === q);
                  if (!match) return push(`No product for "${tallyScan}"`, 'error');
                  const item = tallySession.items?.find((i) => i.productId === match.id);
                  const current = Number(counts[match.id] ?? item?.physicalQty ?? item?.systemQty ?? 0);
                  setCounts({ ...counts, [match.id]: current + 1 });
                  setTallyScan('');
                  push(`+1 ${match.name}`);
                }}
                className="flex gap-2"
              >
                <input
                  placeholder="Scan Barcode / RFID / SKU to +1 physical count..."
                  value={tallyScan}
                  onChange={(e) => setTallyScan(e.target.value)}
                  className="flex-1 rounded border px-3 py-1.5 text-xs font-mono"
                />
                <button type="submit" className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">Scan</button>
              </form>
            )}
            <table className="w-full text-xs">
              <thead><tr className="border-b"><th className="py-2 text-left">Product</th><th>System</th><th>Physical</th><th>Diff</th></tr></thead>
              <tbody>
                {tallySession.items?.map((it) => {
                  const phys = counts[it.productId] ?? (it.physicalQty ?? it.systemQty);
                  const diff = Number(phys) - Number(it.systemQty);
                  return (
                    <tr key={it.id} className="border-b">
                      <td className="py-2">{prodName.get(it.productId) || it.productId.slice(0, 8)}</td>
                      <td className="text-center">{Number(it.systemQty)}</td>
                      <td className="text-center">
                        <input
                          type="number"
                          value={phys}
                          disabled={tallySession.status !== 'DRAFT'}
                          onChange={(e) => setCounts({ ...counts, [it.productId]: e.target.value })}
                          className="w-20 rounded border px-2 py-1 text-center"
                        />
                      </td>
                      <td className={`text-center font-semibold ${diff !== 0 ? 'text-amber-600' : ''}`}>{diff}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {tallySession.status === 'DRAFT' && (
              <div className="flex justify-end gap-2">
                <button onClick={() => saveTally.mutate({ id: tallySession.id, submit: false })} className="rounded border px-3 py-1.5 text-xs">Save Draft</button>
                <button onClick={() => saveTally.mutate({ id: tallySession.id, submit: true })} className="rounded bg-blue-600 px-3 py-1.5 text-xs text-white">Submit for Approval</button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="Manual Stock Adjustment" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); adjustMut.mutate(); }} className="space-y-3 text-sm">
          <select required value={adjForm.productId} onChange={(e) => setAdjForm({ ...adjForm, productId: e.target.value })} className="w-full rounded border px-3 py-2">
            <option value="">Select Product</option>
            {products.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
          <input type="number" step="0.001" required placeholder="Difference (+5 or -2)" value={adjForm.difference} onChange={(e) => setAdjForm({ ...adjForm, difference: e.target.value })} className="w-full rounded border px-3 py-2" />
          <input placeholder="Reason (damage, opening, etc.)" value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} className="w-full rounded border px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Apply</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
