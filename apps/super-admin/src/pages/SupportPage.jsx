import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge } from '../components/UI.jsx';

export default function SupportPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [form, setForm] = useState({ tenantId: '', subject: '', body: '', priority: 'MEDIUM' });

  const tickets = useQuery({ queryKey: ['sa-support'], queryFn: () => api('/support?pageSize=50') });
  const tenants = useQuery({ queryKey: ['sa-tenants-min'], queryFn: () => api('/tenants?pageSize=100') });

  const createMut = useMutation({
    mutationFn: (body) => api('/support', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-support'] }); setOpen(false); push('Ticket created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const updMut = useMutation({
    mutationFn: ({ id, body }) => api(`/support/${id}`, { method: 'PUT', body }),
    onSuccess: (updated) => { qc.invalidateQueries({ queryKey: ['sa-support'] }); setSelected(updated); push('Ticket updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const replyMut = useMutation({
    mutationFn: ({ id, message }) => api(`/support/${id}/reply`, { method: 'POST', body: { message } }),
    onSuccess: (updated) => { qc.invalidateQueries({ queryKey: ['sa-support'] }); setSelected(updated); setReply(''); push('Reply posted'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support Tickets"
        subtitle="Track and resolve customer support requests"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ New Ticket</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Priority</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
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
                <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => setSelected(t)} className="rounded border px-2.5 py-1 text-xs">View / Reply</button>
                </td>
              </tr>
            ))}
            {tickets.data?.items.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No support tickets.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Support Ticket">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3 text-sm">
          <div>
            <label className="font-medium">Customer</label>
            <select required value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option value="">Select customer</option>
              {tenants.data?.items.map((t) => <option key={t.id} value={t.id}>{t.businessName}</option>)}
            </select>
          </div>
          <div><label className="font-medium">Subject</label><input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div>
            <label className="font-medium">Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="mt-1 w-full rounded border px-3 py-2">
              <option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>URGENT</option>
            </select>
          </div>
          <div><label className="font-medium">Description</label><textarea required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.subject || 'Ticket'}>
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded bg-slate-50 p-3">{selected.body}</div>
            <div className="flex gap-2">
              {['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((s) => (
                <button key={s} onClick={() => updMut.mutate({ id: selected.id, body: { status: s } })} className="rounded border px-2.5 py-1 text-xs">
                  {s}
                </button>
              ))}
            </div>
            <div className="space-y-2 border-t pt-3">
              <div className="font-semibold">Replies</div>
              {(selected.replies || []).map((r, i) => (
                <div key={i} className="rounded border p-2.5 text-xs">
                  <div className="font-semibold">{r.authorName} • {new Date(r.at).toLocaleString()}</div>
                  <div className="mt-1">{r.message}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write reply..." className="flex-1 rounded border px-3 py-2" />
              <button onClick={() => reply.trim() && replyMut.mutate({ id: selected.id, message: reply })} className="rounded bg-blue-600 px-4 py-2 text-white">Send</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
