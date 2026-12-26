import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge } from '../components/UI.jsx';

export default function StaffPage() {
  const { firmId } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', roleIds: [] });

  const users = useQuery({ queryKey: ['erp-users'], queryFn: () => erpApi('/users?pageSize=100') });
  const roles = useQuery({ queryKey: ['erp-roles'], queryFn: () => erpApi('/roles') });

  const createMut = useMutation({
    mutationFn: (body) => erpApi('/users', { method: 'POST', body: { ...body, firmIds: firmId ? [firmId] : [] } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-users'] }); setOpen(false); push('Staff created'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Roles"
        subtitle="Manage employees, firm/branch assignments and role permissions"
        action={<button onClick={() => setOpen(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Staff</button>}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="divide-y">
            {users.data?.items.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium">{u.name} {u.isOwner && <span className="text-xs text-blue-600">(Owner)</span>}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3 text-xs">{u.roles.map((r) => r.name).join(', ')}</td>
                <td className="px-4 py-3"><StatusBadge status={u.isActive ? 'ACTIVE' : 'FAILED'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Staff Member" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3 text-sm">
          <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded border px-3 py-2" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded border px-3 py-2" />
          <input required type="password" placeholder="Password (min 10 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded border px-3 py-2" />
          <div>
            <div className="font-medium mb-1">Roles</div>
            <div className="grid grid-cols-2 gap-1">
              {roles.data?.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={form.roleIds.includes(r.id)} onChange={(e) => setForm({ ...form, roleIds: e.target.checked ? [...form.roleIds, r.id] : form.roleIds.filter((x) => x !== r.id) })} />
                  {r.name}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
