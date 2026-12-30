import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge } from '../components/UI.jsx';

const STATUSES = ['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'QUALIFIED', 'CONVERTED', 'LOST'];

export default function LeadsPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [selected, setSelected] = useState(null);
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', businessName: '', industry: '', message: '' });

  const leads = useQuery({
    queryKey: ['sa-leads', search, statusFilter, page],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (search.trim()) p.set('search', search.trim());
      if (statusFilter) p.set('status', statusFilter);
      return api(`/leads?${p.toString()}`);
    },
  });

  const staff = useQuery({ queryKey: ['sa-staff-min'], queryFn: () => api('/staff?pageSize=100') });

  const createMut = useMutation({
    mutationFn: (body) => api('/leads', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-leads'] });
      setOpenAdd(false);
      setForm({ name: '', email: '', phone: '', businessName: '', industry: '', message: '' });
      push('Lead added');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }) => api(`/leads/${id}`, { method: 'PATCH', body }),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['sa-leads'] });
      setSelected(updated);
      push('Lead updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api(`/leads/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-leads'] });
      setSelected(null);
      push('Lead deleted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads & Inquiries"
        subtitle="Track website contact inquiries, demo requests, and sales leads"
        action={
          <button onClick={() => setOpenAdd(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            + Add Lead
          </button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search name, phone, email, business..."
          className="w-full sm:w-72 rounded-lg border px-3 py-2 text-sm"
        />
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-lg border px-3 py-2 text-sm">
          <option value="">All Status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Phone / Email</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {leads.data?.items?.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.name}</td>
                <td className="px-4 py-3">{l.businessName || '—'}</td>
                <td className="px-4 py-3 text-xs">
                  <div>{l.phone || '—'}</div>
                  <div className="text-slate-500">{l.email || '—'}</div>
                </td>
                <td className="px-4 py-3 text-xs">{l.source}</td>
                <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(l.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => setSelected(l)} className="rounded border px-3 py-1 text-xs font-medium">
                    View Details
                  </button>
                </td>
              </tr>
            ))}
            {leads.data?.items?.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No leads found.</td></tr>
            )}
          </tbody>
        </table>
        {leads.data && (
          <Pagination
            page={page}
            totalPages={leads.data.pages}
            total={leads.data.total}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}
      </div>

      {/* Separate Lead Detail Modal */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Lead Details — ${selected?.name || ''}`} maxWidth="max-w-xl">
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-xs">
              <div><span className="text-slate-500">Name:</span> <div className="font-semibold text-sm">{selected.name}</div></div>
              <div><span className="text-slate-500">Business:</span> <div className="font-semibold text-sm">{selected.businessName || '—'}</div></div>
              <div><span className="text-slate-500">Phone:</span> <div className="font-medium">{selected.phone || '—'}</div></div>
              <div><span className="text-slate-500">Email:</span> <div className="font-medium">{selected.email || '—'}</div></div>
              <div><span className="text-slate-500">Industry:</span> <div>{selected.industry || '—'}</div></div>
              <div><span className="text-slate-500">Source:</span> <div>{selected.source}</div></div>
            </div>

            {selected.message && (
              <div className="rounded-lg border p-3 text-xs">
                <div className="font-semibold text-slate-500 mb-1">Inquiry Message</div>
                <div className="whitespace-pre-wrap">{selected.message}</div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-500 font-medium">Lead Status</label>
                <select
                  value={selected.status}
                  onChange={(e) => updateMut.mutate({ id: selected.id, body: { status: e.target.value } })}
                  className="mt-1 w-full rounded border px-3 py-2"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="text-slate-500 font-medium">Assign To</label>
                <select
                  value={selected.assignedToId || ''}
                  onChange={(e) => updateMut.mutate({ id: selected.id, body: { assignedToId: e.target.value || null } })}
                  className="mt-1 w-full rounded border px-3 py-2"
                >
                  <option value="">Unassigned</option>
                  {staff.data?.items?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="text-slate-500 font-medium">Follow-up Notes</label>
              <textarea
                rows={3}
                value={selected.notes || ''}
                onChange={(e) => setSelected({ ...selected, notes: e.target.value })}
                placeholder="Add call/demo notes..."
                className="mt-1 w-full rounded border px-3 py-2"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => deleteMut.mutate(selected.id)}
                className="rounded border border-red-500/40 px-3 py-1.5 text-xs text-red-500"
              >
                Delete Lead
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => updateMut.mutate({ id: selected.id, body: { notes: selected.notes || '' } })}
                  className="rounded border px-3 py-1.5 text-xs font-medium"
                >
                  Save Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateMut.mutate({ id: selected.id, body: { status: 'CONVERTED' } });
                    navigate('/customers');
                  }}
                  className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Convert to Customer →
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Add Lead" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3 text-sm">
          <div><label className="font-medium">Contact Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Business Name</label><input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="font-medium">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
            <div><label className="font-medium">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          </div>
          <div><label className="font-medium">Industry</label><input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} placeholder="e.g. Men's Wear, Kirana" className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Message / Notes</label><textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenAdd(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Save Lead</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
