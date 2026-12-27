import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { PageHeader } from '../components/UI.jsx';

function downloadCsv(rows, name) {
  if (!rows?.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `${name}.csv`;
  a.click();
}

export default function ReportsPage() {
  const { firmId, firmScopeId } = useErpAuth();
  const [type, setType] = useState('sales');
  const report = useQuery({ queryKey: ['erp-report', firmScopeId, type], queryFn: () => erpApi(`/reports/${type}${firmScopeId ? `?firmId=${firmScopeId}` : ''}`), enabled: Boolean(firmId) });

  const rows = report.data || [];
  const cols = rows.length ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & GST"
        subtitle="Sales, Purchases, Stock Valuation and GST Summary"
        action={<button disabled={!rows.length} onClick={() => downloadCsv(rows, `erp-${type}`)} className="rounded-lg border bg-white px-4 py-2 text-sm font-medium disabled:opacity-40">Export CSV</button>}
      />
      <div className="flex gap-2">
        {[['sales', 'Sales'], ['purchases', 'Purchases'], ['stock', 'Stock Valuation'], ['gst', 'GST Summary']].map(([k, l]) => (
          <button key={k} onClick={() => setType(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${type === k ? 'bg-blue-600 text-white' : 'border bg-white'}`}>{l}</button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        {rows.length === 0 ? <div className="p-6 text-sm text-slate-500">No data.</div> : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{cols.map((c) => <th key={c} className="px-4 py-3">{c}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="px-4 py-3 text-xs">{String(r[c] ?? '—')}</td>)}</tr>)}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
