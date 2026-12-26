import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge } from '../components/UI.jsx';

export default function StaffPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('staff');
  const [openStaff, setOpenStaff] = useState(false);
  const [openRole, setOpenRole] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', roleIds: [] });
  const [roleForm, setRoleForm] = useState({ name: '', description: '', permissions: [] });

  const staff = useQuery({ queryKey: ['sa-staff'], queryFn: () => api('/staff?pageSize=100') });
  const roles = useQuery({ queryKey: ['sa-roles'], queryFn: () => api('/roles') });
  const perms = useQuery({ queryKey: ['sa-perms'], queryFn: () => api('/roles/permissions') });

  const createStaff = useMutation({
    mutationFn: (body) => api('/staff', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-staff'] }); setOpenStaff(false); push('Staff created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const toggleStaff = useMutation({
    mutationFn: ({ id, isActive }) => api(`/staff/${id}`, { method: 'PUT', body: { isActive } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-staff'] }); push('Staff updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const createRole = useMutation({
    mutationFn: (body) => api('/roles', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-roles'] }); setOpenRole(false); push('Role created'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Staff & Roles"
        subtitle="Manage Super Admin team members, roles and granular permissions"
        action={
          tab === 'staff' ? (
            <button onClick={() => setOpenStaff(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Staff</button>
          ) : (
            <button onClick={() => setOpenRole(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Create Role</button>
          )
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {[['staff', 'Staff Members'], ['roles', 'Roles & Permissions']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'staff' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">MFA</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y">
              {staff.data?.items.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.name}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3 text-xs">{u.roles.map((r) => r.name).join(', ')}</td>
                  <td className="px-4 py-3 text-xs">{u.mfaEnabled ? 'Enabled' : 'Off'}</td>
                  <td className="px-4 py-3"><StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => toggleStaff.mutate({ id: u.id, isActive: !u.isActive })} className="rounded border px-2.5 py-1 text-xs">
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {roles.data?.map((r) => (
            <div key={r.id} className="rounded-xl border bg-white p-4 text-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{r.name}</h3>
                <span className="text-xs text-slate-500">{r.users} users</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{r.description}</p>
              <div className="mt-3 text-xs text-slate-600">{r.permissions.length} permissions assigned</div>
            </div>
          ))}
        </div>
      )}

      <Modal open={openStaff} onClose={() => setOpenStaff(false)} title="Create Staff Member" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); createStaff.mutate(staffForm); }} className="space-y-3 text-sm">
          <div><label className="font-medium">Name</label><input required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Email</label><input type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Password</label><input type="password" required value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div>
            <label className="font-medium">Roles</label>
            <div className="mt-1 space-y-1">
              {roles.data?.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={staffForm.roleIds.includes(r.id)} onChange={(e) => setStaffForm({ ...staffForm, roleIds: e.target.checked ? [...staffForm.roleIds, r.id] : staffForm.roleIds.filter((x) => x !== r.id) })} />
                  {r.name}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenStaff(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create</button>
          </div>
        </form>
      </Modal>

      <Modal open={openRole} onClose={() => setOpenRole(false)} title="Create Role">
        <form onSubmit={(e) => { e.preventDefault(); createRole.mutate(roleForm); }} className="space-y-3 text-sm">
          <div><label className="font-medium">Role Name</label><input required value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Description</label><input value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div>
            <label className="font-medium">Permissions</label>
            <div className="mt-2 grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto border rounded p-2">
              {perms.data?.map((p) => (
                <label key={p.code} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={roleForm.permissions.includes(p.code)} onChange={(e) => setRoleForm({ ...roleForm, permissions: e.target.checked ? [...roleForm.permissions, p.code] : roleForm.permissions.filter((x) => x !== p.code) })} />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenRole(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Create Role</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
