import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination } from '../components/UI.jsx';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export default function SupportPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [form, setForm] = useState({ tenantId: '', subject: '', body: '', priority: 'MEDIUM', status: 'OPEN' });

  const tickets = useQuery({
    queryKey: ['sa-support', search, statusFilter, page],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (search.trim()) p.set('search', search.trim());
      if (statusFilter) p.set('status', statusFilter);
      return api(`/support?${p.toString()}`);
    },
  });
  const tenants = useQuery({ queryKey: ['sa-tenants-min'], queryFn: () => api('/tenants?pageSize=100') });

  const createMut = useMutation({
    mutationFn: (body) => api('/support', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-support'] });
      setOpen(false);
      setForm({ tenantId: '', subject: '', body: '', priority: 'MEDIUM', status: 'OPEN' });
      push('Ticket created');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updMut = useMutation({
    mutationFn: ({ id, body }) => api(`/support/${id}`, { method: 'PUT', body }),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['sa-support'] });
      if (selected?.id === updated.id) setSelected(updated);
      setEditing(null);
      setOpen(false);
      push('Ticket updated');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api(`/support/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-support'] });
      setSelected(null);
      push('Ticket deleted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const replyMut = useMutation({
    mutationFn: ({ id, message }) => api(`/support/${id}/reply`, { method: 'POST', body: { message } }),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['sa-support'] });
      setSelected(updated);
      setReply('');
      push('Reply posted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const openNew = () => {
    setEditing(null);
    setForm({ tenantId: '', subject: '', body: '', priority: 'MEDIUM', status: 'OPEN' });
    setOpen(true);
  };

  const openEdit = (t) => {
    setEditing(t);
    setForm({
      tenantId: t.tenantId || '',
      subject: t.subject || '',
      body: t.body || '',
      priority: t.priority || 'MEDIUM',
      status: t.status || 'OPEN',
    });
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support Tickets"
        subtitle="Track, edit, and resolve customer & website support requests"
        action={<button onClick={openNew} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ New Ticket</button>}
      />

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search subject..."
          className="w-full sm:w-72 rounded-lg border px-3 py-2 text-sm"
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border px-3 py-2 text-sm">
          <option value="">All Status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {tickets.data?.items.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium">
                  {t.ticketNo && <span className="mr-2 rounded border px-1.5 py-0.5 text-[10px] font-mono">{t.ticketNo}</span>}
                  {t.subject}
                </td>
                <td className="px-4 py-3">
                  {t.tenant?.businessName || (
                    <div className="text-xs">
                      <div className="font-medium">{t.guestBusiness || t.guestName || 'Website Visitor'}</div>
                      <div className="text-slate-500">{t.guestEmail}</div>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs font-semibold">{t.priority}</td>
                <td className="px-4 py-3">
                  <select
                    value={t.status}
                    onChange={(e) => updMut.mutate({ id: t.id, body: { status: e.target.value } })}
                    className="rounded border px-2.5 py-1 text-xs font-medium"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s.replace('_', ' ')}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button onClick={() => setSelected(t)} className="rounded border px-2.5 py-1 text-xs">View / Reply</button>
                  <button onClick={() => openEdit(t)} className="rounded border px-2.5 py-1 text-xs">Edit</button>
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete ticket "${t.subject}"?`)) deleteMut.mutate(t.id);
                    }}
                    className="rounded border border-red-500/40 px-2.5 py-1 text-xs text-red-500"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {tickets.data?.items.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No support tickets.</td></tr>
            )}
          </tbody>
        </table>
        {tickets.data && (
          <Pagination page={page} totalPages={tickets.data.pages} total={tickets.data.total} pageSize={pageSize} onPageChange={setPage} />
        )}
      </div>

      <Modal open={open} onClose={() => { setOpen(false); setEditing(null); }} title={editing ? 'Edit Support Ticket' : 'Create Support Ticket'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editing) {
              updMut.mutate({
                id: editing.id,
                body: { subject: form.subject, body: form.body, priority: form.priority, status: form.status },
              });
            } else {
              createMut.mutate({ tenantId: form.tenantId, subject: form.subject, body: form.body, priority: form.priority });
            }
          }}
          className="space-y-3 text-sm"
        >
          {!editing && (
            <div>
              <label className="font-medium">Customer</label>
              <select required value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                <option value="">Select customer</option>
                {tenants.data?.items.map((t) => <option key={t.id} value={t.id}>{t.businessName}</option>)}
              </select>
            </div>
          )}
          <div><label className="font-medium">Subject</label><input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            {editing && (
              <div>
                <label className="font-medium">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
            )}
          </div>
          <div><label className="font-medium">Description</label><textarea required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setOpen(false); setEditing(null); }} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">{editing ? 'Save Changes' : 'Create'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.subject || 'Ticket'}>
        {selected && (
          <div className="space-y-4 text-sm">
            {(selected.guestName || selected.guestEmail || selected.guestPhone) && (
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-xs">
                <div><span className="text-slate-500">Name:</span> <strong>{selected.guestName || '—'}</strong></div>
                <div><span className="text-slate-500">Business:</span> <strong>{selected.guestBusiness || selected.tenant?.businessName || '—'}</strong></div>
                <div><span className="text-slate-500">Email:</span> <strong>{selected.guestEmail || '—'}</strong></div>
                <div><span className="text-slate-500">Phone:</span> <strong>{selected.guestPhone || '—'}</strong></div>
              </div>
            )}
            <div className="rounded border p-3 text-xs whitespace-pre-wrap">{selected.body}</div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Status:</span>
                <select
                  value={selected.status}
                  onChange={(e) => updMut.mutate({ id: selected.id, body: { status: e.target.value } })}
                  className="rounded border px-2.5 py-1.5 text-xs font-medium"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete ticket "${selected.subject}"?`)) deleteMut.mutate(selected.id);
                }}
                className="rounded border border-red-500/40 px-3 py-1 text-xs text-red-500"
              >
                Delete Ticket
              </button>
            </div>
            <div className="space-y-2 border-t pt-3">
              <div className="font-semibold">Replies</div>
              {(selected.replies || []).map((r, i) => (
                <div key={i} className="rounded border p-2.5 text-xs">
                  <div className="font-semibold">{r.authorName} • {new Date(r.at).toLocaleString()}</div>
                  <div className="mt-1">{r.message}</div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reply.trim()) replyMut.mutate({ id: selected.id, message: reply.trim() });
                }}
                className="flex gap-2 pt-2"
              >
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 rounded border px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">Send</button>
              </form>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
