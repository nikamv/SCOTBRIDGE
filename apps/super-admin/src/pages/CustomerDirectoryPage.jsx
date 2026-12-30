import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { PageHeader, Pagination, StatusBadge } from '../components/UI.jsx';

export default function CustomerDirectoryPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const customers = useQuery({
    queryKey: ['sa-customer-directory', search, status, page],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (search.trim()) p.set('search', search.trim());
      if (status) p.set('status', status);
      return api(`/tenants/directory?${p.toString()}`);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Our Customers"
        subtitle="Customer business & contact directory (business details only)"
      />

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search business, owner, email or mobile..."
          className="w-full sm:w-72 rounded-lg border px-3 py-2 text-sm"
        />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-lg border px-3 py-2 text-sm">
          <option value="">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="TRIAL">Trial</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Business Name</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Industry</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {customers.data?.items?.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-semibold">{c.businessName}</td>
                <td className="px-4 py-3">{c.ownerName}</td>
                <td className="px-4 py-3 text-xs">{c.ownerEmail}</td>
                <td className="px-4 py-3 text-xs">{c.ownerMobile}</td>
                <td className="px-4 py-3 text-xs">{c.industryName}</td>
                <td className="px-4 py-3 text-xs">{c.packageName}</td>
                <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(c.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {customers.data?.items?.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No customers found.</td></tr>
            )}
          </tbody>
        </table>
        {customers.data && (
          <Pagination
            page={page}
            totalPages={customers.data.pages}
            total={customers.data.total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
