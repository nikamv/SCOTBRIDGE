import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { PageHeader, StatusBadge } from '../components/UI.jsx';

export default function AuditLogsPage() {
  const [tab, setTab] = useState('audit');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const logs = useQuery({
    queryKey: ['sa-audit', page, search],
    queryFn: () => {
      const q = new URLSearchParams({ page, pageSize: 25 });
      if (search) q.set('search', search);
      return api(`/audit-logs?${q}`);
    },
    enabled: tab === 'audit',
  });

  const logins = useQuery({
    queryKey: ['sa-login-logs'],
    queryFn: () => api('/reports/logins'),
    enabled: tab === 'logins',
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Platform Logs" subtitle="Audit trail of Super Admin actions and login attempts" />

      <div className="flex gap-2 border-b text-sm">
        {[
          ['audit', 'Audit Logs'],
          ['logins', 'Login History'],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 font-medium ${
              tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'audit' && (
        <>
          <input
            placeholder="Filter by action (e.g. tenant.create)..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full sm:w-72 rounded-lg border bg-white px-3 py-2 text-sm"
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
        </>
      )}

      {tab === 'logins' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Email</th><th className="px-4 py-3">Result</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Time</th></tr>
            </thead>
            <tbody className="divide-y">
              {logins.data?.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-xs font-medium">{l.email}</td>
                  <td className="px-4 py-3"><StatusBadge status={l.success ? 'ACTIVE' : 'FAILED'} /></td>
                  <td className="px-4 py-3 text-xs">{l.ip || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
