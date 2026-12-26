import { useQuery } from '@tanstack/react-query';

async function fetchJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  return { httpStatus: res.status, ...body };
}

function StatusRow({ label, query }) {
  const state = query.isLoading ? 'checking...' : query.isError ? 'unreachable' : query.data.status;
  const ok = state === 'ok';
  return (
    <div className="flex items-center justify-between rounded border border-slate-200 px-4 py-2">
      <span>{label}</span>
      <span className={ok ? 'font-medium text-green-600' : 'font-medium text-red-600'}>{state}</span>
    </div>
  );
}

export default function App() {
  const api = useQuery({ queryKey: ['health'], queryFn: () => fetchJson('/api/v1/health') });
  const db = useQuery({ queryKey: ['health-db'], queryFn: () => fetchJson('/api/v1/health/db') });
  return (
    <main className="mx-auto mt-16 max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold">SCOTBRIDGE Super Admin</h1>
      <p className="text-sm text-slate-500">Phase 1 foundation - live status from the backend API.</p>
      <StatusRow label="Backend API" query={api} />
      <StatusRow label="PostgreSQL" query={db} />
    </main>
  );
}
