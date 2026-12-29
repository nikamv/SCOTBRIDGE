import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { Card, PageHeader, formatBytes } from '../components/UI.jsx';

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['sa-dashboard'], queryFn: () => api('/dashboard') });

  if (isLoading) return <div className="text-sm text-slate-500">Loading dashboard...</div>;
  if (error) return <div className="rounded bg-red-50 p-4 text-sm text-red-700">{error.message}</div>;

  return (
    <div className="space-y-6">
      <PageHeader title="Platform Dashboard" subtitle="Overview of customers, tenant databases and platform activity" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="Total Customers" value={data.customers.total} sub={`Active: ${data.customers.active} | Inactive: ${data.customers.inactive} | Blocked: ${data.customers.blocked}`} />
        <Card title="Firms & Branches" value={`${data.totals.firms} / ${data.totals.branches}`} sub={`Total staff: ${data.totals.staff}`} />
        <Card title="Tenant Databases" value={data.totals.databases} sub={`Healthy: ${data.totals.healthyDatabases} / ${data.totals.databases}`} />
        <Card title="Database Storage" value={formatBytes(data.totals.storageBytes)} sub="Combined tenant DB size" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Customers by Industry</h2>
            <Link to="/industries" className="text-xs font-medium text-blue-600 hover:underline">
              View all ({data.byIndustry.length}) →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {[...data.byIndustry]
              .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
              .slice(0, 5)
              .map((i) => (
                <div key={i.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <span className="font-medium">{i.name}</span>{' '}
                    <span className="text-xs text-slate-400">({i.code})</span>
                  </span>
                  <span className="font-semibold text-slate-800">{i.count}</span>
                </div>
              ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Platform Activities</h2>
            <Link to="/audit-logs" className="text-xs font-medium text-blue-600 hover:underline">
              View all logs →
            </Link>
          </div>
          {data.recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500">No activities recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentActivities.slice(0, 5).map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <div className="font-medium text-slate-800">{a.action}</div>
                    <div className="text-xs text-slate-500">{a.user?.email || 'system'}</div>
                  </div>
                  <div className="text-xs text-slate-400">{new Date(a.createdAt).toLocaleString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
