import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge, formatBytes, paginateArray } from '../components/UI.jsx';

export default function DatabasesPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('migrations');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [historyTenant, setHistoryTenant] = useState(null);

  const dbs = useQuery({ queryKey: ['sa-databases'], queryFn: () => api('/databases') });
  const migs = useQuery({ queryKey: ['sa-migrations'], queryFn: () => api('/migrations') });
  const backups = useQuery({ queryKey: ['sa-backups'], queryFn: () => api('/backups') });
  const jobs = useQuery({ queryKey: ['sa-provisioning'], queryFn: () => api('/provisioning') });
  const history = useQuery({
    queryKey: ['sa-mig-history', historyTenant],
    queryFn: () => api(`/migrations/${historyTenant}/history`),
    enabled: Boolean(historyTenant),
  });

  const runMig = useMutation({
    mutationFn: (tenantId) => api(`/migrations/${tenantId}/run`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-migrations'] }); push('Migration completed'); },
    onError: (e) => push(e.message, 'error'),
  });

  const batchMig = useMutation({
    mutationFn: () => api('/migrations/run-batch', { method: 'POST', body: {} }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-migrations'] }); push('Batch migration executed'); },
    onError: (e) => push(e.message, 'error'),
  });

  const healthMut = useMutation({
    mutationFn: (tenantId) => api(`/databases/${tenantId}/health`, { method: 'POST' }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['sa-databases'] }); push(r.ok ? 'Database healthy' : 'Database unreachable', r.ok ? 'success' : 'error'); },
    onError: (e) => push(e.message, 'error'),
  });

  const backupMut = useMutation({
    mutationFn: (tenantId) => api(`/backups/${tenantId}`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-backups'] }); push('Backup created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const restoreMut = useMutation({
    mutationFn: (id) => api(`/backups/${id}/restore`, { method: 'POST' }),
    onSuccess: (r) => push(`Restored ${r.restoredTables} tables`),
    onError: (e) => push(e.message, 'error'),
  });

  const retryProv = useMutation({
    mutationFn: (tenantId) => api(`/provisioning/${tenantId}/retry`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-provisioning'] }); push('Provisioning retried'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Databases, Migrations & Backups"
        subtitle="Manage isolated customer PostgreSQL databases, schema versions and backups"
        action={
          tab === 'migrations' && (
            <button
              onClick={() => batchMig.mutate()}
              disabled={batchMig.isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {batchMig.isPending ? 'Running...' : 'Run All Pending Migrations'}
            </button>
          )
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {[
          ['migrations', 'Version Manager'],
          ['databases', 'Databases & Health'],
          ['backups', 'Backups & Restore'],
          ['provisioning', 'Provisioning Logs'],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => { setTab(k); setPage(1); }}
            className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'migrations' && (() => {
        const p = paginateArray(migs.data, page, pageSize);
        return (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Database</th>
                  <th className="px-4 py-3">Current Version</th>
                  <th className="px-4 py-3">Latest Version</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {p.items.map((m) => (
                  <tr key={m.tenantId}>
                    <td className="px-4 py-3 font-medium">{m.customer}</td>
                    <td className="px-4 py-3 font-mono text-xs">{m.database}</td>
                    <td className="px-4 py-3 font-mono">{m.currentVersion}</td>
                    <td className="px-4 py-3 font-mono">{m.latestVersion}</td>
                    <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => setHistoryTenant(m.tenantId)} className="rounded border px-2.5 py-1 text-xs">History</button>
                      <button
                        onClick={() => runMig.mutate(m.tenantId)}
                        className="rounded bg-blue-600 px-2.5 py-1 text-xs text-white"
                      >
                        {m.status === 'FAILED' ? 'Retry' : 'Migrate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {p.total === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No tenant databases provisioned yet.</td></tr>}
              </tbody>
            </table>
            <Pagination page={p.page} totalPages={p.totalPages} total={p.total} pageSize={pageSize} onPageChange={setPage} />
          </div>
        );
      })()}

      {tab === 'databases' && (() => {
        const p = paginateArray(dbs.data, page, pageSize);
        return (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Database</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Health</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {p.items.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium">{d.customer}</td>
                    <td className="px-4 py-3 font-mono text-xs">{d.databaseName}</td>
                    <td className="px-4 py-3">{formatBytes(d.sizeBytes)}</td>
                    <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => healthMut.mutate(d.tenantId)} className="rounded border px-2.5 py-1 text-xs">Check Health</button>
                      <button onClick={() => backupMut.mutate(d.tenantId)} className="rounded bg-emerald-600 px-2.5 py-1 text-xs text-white">Backup Now</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={p.page} totalPages={p.totalPages} total={p.total} pageSize={pageSize} onPageChange={setPage} />
          </div>
        );
      })()}

      {tab === 'backups' && (() => {
        const p = paginateArray(backups.data, page, pageSize);
        return (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">File</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Created</th><th className="px-4 py-3 text-right">Restore</th></tr>
              </thead>
              <tbody className="divide-y">
                {p.items.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium">{b.tenant?.businessName}</td>
                    <td className="px-4 py-3 font-mono text-xs">{b.filePath}</td>
                    <td className="px-4 py-3">{formatBytes(b.sizeBytes)}</td>
                    <td className="px-4 py-3 text-xs">{new Date(b.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => { if (confirm('Restore this backup? Current tenant data will be overwritten.')) restoreMut.mutate(b.id); }}
                        className="rounded border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
                {p.total === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No backups yet.</td></tr>}
              </tbody>
            </table>
            <Pagination page={p.page} totalPages={p.totalPages} total={p.total} pageSize={pageSize} onPageChange={setPage} />
          </div>
        );
      })()}

      {tab === 'provisioning' && (() => {
        const p = paginateArray(jobs.data, page, pageSize);
        return (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Step</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Error</th><th className="px-4 py-3 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y">
                {p.items.map((j) => (
                  <tr key={j.id}>
                    <td className="px-4 py-3 font-medium">{j.tenant?.businessName}</td>
                    <td className="px-4 py-3 text-xs">{j.step}</td>
                    <td className="px-4 py-3"><StatusBadge status={j.status} /></td>
                    <td className="px-4 py-3 text-xs text-red-600">{j.error || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      {j.status === 'FAILED' && (
                        <button onClick={() => retryProv.mutate(j.tenantId)} className="rounded bg-blue-600 px-2.5 py-1 text-xs text-white">Retry</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={p.page} totalPages={p.totalPages} total={p.total} pageSize={pageSize} onPageChange={setPage} />
          </div>
        );
      })()}

      <Modal open={Boolean(historyTenant)} onClose={() => setHistoryTenant(null)} title="Migration History">
        {history.isLoading ? 'Loading...' : (
          <div className="space-y-3 text-xs">
            <div className="rounded bg-slate-50 p-3">
              <strong>Applied Migrations:</strong> {history.data?.live?.applied?.join(', ') || 'None'}
            </div>
            {history.data?.logs?.map((l) => (
              <div key={l.id} className="flex items-center justify-between border-b py-2">
                <div>
                  <div className="font-mono font-medium">{l.migration}</div>
                  {l.error && <div className="text-red-600">{l.error}</div>}
                </div>
                <StatusBadge status={l.status} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
