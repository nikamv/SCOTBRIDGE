import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { PageHeader } from '../components/UI.jsx';

export default function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const logs = useQuery({
    queryKey: ['sa-audit', page, search],
    queryFn: () => {
      const q = new URLSearchParams({ page, pageSize: 25 });
      if (search) q.set('search', search);
      return api(`/audit-logs?${q}`);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Platform Audit Logs" subtitle="Immutable trail of Super Admin actions" />
      <input
        placeholder="Filter by action (e.g. tenant.create)..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        className="w-72 rounded-lg border bg-white px-3 py-2 text-sm"
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Action</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Time</th></tr>
          </thead>
          <tbody className="divide-y">
            {logs.data?.items.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-mono text-xs font-semibold">{l.action}</td>
                <td className="px-4 py-3 text-xs">{l.user?.email || 'system'}</td>
                <td className="px-4 py-3 text-xs">{l.entity} {l.entityId ? `(${l.entityId.slice(0, 8)})` : ''}</td>
                <td className="px-4 py-3 text-xs">{l.ip || '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {logs.data && logs.data.pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span>Page {logs.data.page} of {logs.data.pages}</span>
          <div className="space-x-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Prev</button>
            <button disabled={page >= logs.data.pages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
