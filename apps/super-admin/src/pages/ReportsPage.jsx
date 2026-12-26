import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { PageHeader } from '../components/UI.jsx';

const TYPES = [
  ['customers', 'Customers'],
  ['industries', 'Industries'],
  ['storage', 'Storage & Databases'],
  ['feature-usage', 'Feature Usage'],
  ['logins', 'Login History'],
  ['audit', 'Audit Trail'],
];

function downloadCsv(rows, name) {
  if (!rows?.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
}

export default function ReportsPage() {
  const [type, setType] = useState('customers');
  const report = useQuery({ queryKey: ['sa-report', type], queryFn: () => api(`/reports/${type}`) });

  const rows = report.data || [];
  const cols = rows.length ? Object.keys(rows[0]).filter((k) => typeof rows[0][k] !== 'object' || rows[0][k] === null).slice(0, 6) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Reports"
        subtitle="Customer, industry, database storage, feature usage and security reports"
        action={
          <button
            disabled={!rows.length}
            onClick={() => downloadCsv(rows, `scotbridge-${type}`)}
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
          >
            Export CSV
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {TYPES.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setType(k)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${type === k ? 'bg-blue-600 text-white' : 'border bg-white text-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        {report.isLoading ? (
          <div className="p-6 text-sm text-slate-500">Loading report...</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No data for this report.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{cols.map((c) => <th key={c} className="px-4 py-3">{c}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r, i) => (
                <tr key={r.id || i}>
                  {cols.map((c) => <td key={c} className="px-4 py-3 text-xs">{String(r[c] ?? '—')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
