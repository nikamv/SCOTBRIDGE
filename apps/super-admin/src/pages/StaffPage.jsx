import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, Pagination, StatusBadge, paginateArray } from '../components/UI.jsx';

const MODULE_GROUPS = [
  { module: 'Dashboard', perms: ['dashboard.view'] },
  { module: 'Customers (Full Technical)', perms: ['tenants.view', 'tenants.create', 'tenants.edit', 'tenants.status', 'tenants.impersonate'] },
  { module: 'Our Customers (Business Info Only)', perms: ['directory.view'] },
  { module: 'Leads & Inquiries', perms: ['leads.view', 'leads.manage'] },
  { module: 'Industries & Features', perms: ['industries.view', 'industries.manage'] },
  { module: 'Packages & Quotations', perms: ['features.manage'] },
  { module: 'Databases & Migrations', perms: ['databases.view', 'databases.manage'] },
  { module: 'Domains', perms: ['domains.view', 'domains.manage'] },
  { module: 'Admins & Roles', perms: ['staff.view', 'staff.manage'] },
  { module: 'Support Tickets', perms: ['support.view', 'support.manage'] },
  { module: 'Website & Footer CMS', perms: ['website.view', 'website.manage'] },
  { module: 'Reports', perms: ['reports.view'] },
  { module: 'Audit Logs', perms: ['audit.view'] },
  { module: 'System Settings', perms: ['settings.view', 'settings.manage'] },
];

function ToggleSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600' : 'bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default function StaffPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('staff');
  const [staffPage, setStaffPage] = useState(1);
  const [rolePage, setRolePage] = useState(1);
  const pageSize = 10;
  const [openStaff, setOpenStaff] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [openRole, setOpenRole] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', roleIds: [] });
  const [roleForm, setRoleForm] = useState({ name: '', description: '', permissions: [] });

  const staff = useQuery({ queryKey: ['sa-staff', staffPage], queryFn: () => api(`/staff?page=${staffPage}&pageSize=${pageSize}`) });
  const roles = useQuery({ queryKey: ['sa-roles'], queryFn: () => api('/roles') });
  const perms = useQuery({ queryKey: ['sa-perms'], queryFn: () => api('/roles/permissions') });

  const permLabelMap = new Map((perms.data || []).map((p) => [p.code, p.label]));

  const createStaff = useMutation({
    mutationFn: (body) => api('/staff', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-staff'] }); setOpenStaff(false); push('Admin / Staff created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const updateStaff = useMutation({
    mutationFn: ({ id, body }) => api(`/staff/${id}`, { method: 'PUT', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-staff'] }); setOpenStaff(false); setEditingStaff(null); push('Admin / Staff updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const createRole = useMutation({
    mutationFn: (body) => api('/roles', { method: 'POST', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-roles'] }); setOpenRole(false); push('Role created'); },
    onError: (e) => push(e.message, 'error'),
  });

  const updateRole = useMutation({
    mutationFn: ({ id, body }) => api(`/roles/${id}`, { method: 'PUT', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-roles'] }); setOpenRole(false); setEditingRole(null); push('Role permissions updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteStaff = useMutation({
    mutationFn: (id) => api(`/staff/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-staff'] }); push('Admin / Staff deleted'); },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteRole = useMutation({
    mutationFn: (id) => api(`/roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-roles'] }); push('Role deleted'); },
    onError: (e) => push(e.message, 'error'),
  });

  const openNewStaff = () => {
    setEditingStaff(null);
    setStaffForm({ name: '', email: '', password: '', roleIds: [] });
    setOpenStaff(true);
  };

  const openEditStaff = (u) => {
    setEditingStaff(u);
    setStaffForm({ name: u.name, email: u.email, password: '', roleIds: u.roles.map((r) => r.id) });
    setOpenStaff(true);
  };

  const openNewRole = () => {
    setEditingRole(null);
    setRoleForm({ name: '', description: '', permissions: [] });
    setOpenRole(true);
  };

  const openEditRole = (r) => {
    setEditingRole(r);
    setRoleForm({ name: r.name, description: r.description || '', permissions: r.permissions || [] });
    setOpenRole(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Admins, Staff & Module Access"
        subtitle="Create sub-admin accounts and control exact module-wise permissions"
        action={
          tab === 'staff' ? (
            <button onClick={openNewStaff} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Add Admin / Staff</button>
          ) : (
            <button onClick={openNewRole} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">+ Create Custom Role</button>
          )
        }
      />

      <div className="flex gap-2 border-b text-sm">
        {[['staff', 'Admin & Staff Accounts'], ['roles', 'Roles & Module Access']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'staff' && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Assigned Roles</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y">
              {staff.data?.items.map((u) => {
                const isSuperAdmin = u.roles.some((r) => r.name === 'Super Admin');
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium">{u.name}</td>
                    <td className="px-4 py-3">{u.email}</td>
                    <td className="px-4 py-3 text-xs">{u.roles.map((r) => r.name).join(', ') || 'No Role'}</td>
                    <td className="px-4 py-3"><StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => openEditStaff(u)} className="rounded border px-2.5 py-1 text-xs">Edit</button>
                      {!isSuperAdmin && (
                        <>
                          <button onClick={() => updateStaff.mutate({ id: u.id, body: { isActive: !u.isActive } })} className="rounded border px-2.5 py-1 text-xs">
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete ${u.name} (${u.email})?`)) deleteStaff.mutate(u.id);
                            }}
                            className="rounded border border-red-500/40 px-2.5 py-1 text-xs text-red-500"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {staff.data && (
            <Pagination page={staffPage} totalPages={staff.data.pages} total={staff.data.total} pageSize={pageSize} onPageChange={setStaffPage} />
          )}
        </div>
      )}

      {tab === 'roles' && (() => {
        const pagedRoles = paginateArray(roles.data, rolePage, 9);
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {pagedRoles.items.map((r) => (
                <div key={r.id} className="rounded-xl border bg-white p-4 text-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">{r.name}</h3>
                      <span className="text-xs text-slate-500">{r.users} users</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{r.description}</p>
                    <div className="mt-3 text-xs text-slate-600">{r.permissions.length} module permissions</div>
                  </div>
                  {r.name !== 'Super Admin' && (
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => openEditRole(r)} className="flex-1 rounded border px-3 py-1.5 text-xs font-medium">
                        Customize Module Access
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Delete role "${r.name}"?`)) deleteRole.mutate(r.id);
                        }}
                        className="rounded border border-red-500/40 px-3 py-1.5 text-xs text-red-500"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="rounded-xl border bg-white">
              <Pagination page={pagedRoles.page} totalPages={pagedRoles.totalPages} total={pagedRoles.total} pageSize={9} onPageChange={setRolePage} />
            </div>
          </div>
        );
      })()}

      <Modal open={openStaff} onClose={() => setOpenStaff(false)} title={editingStaff ? `Edit Admin / Staff — ${editingStaff.name}` : 'Create Admin / Staff Member'} maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editingStaff) {
              const body = { name: staffForm.name, email: staffForm.email, roleIds: staffForm.roleIds };
              if (staffForm.password.trim()) body.password = staffForm.password.trim();
              updateStaff.mutate({ id: editingStaff.id, body });
            } else {
              createStaff.mutate(staffForm);
            }
          }}
          className="space-y-3 text-sm"
        >
          <div><label className="font-medium">Name</label><input required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="font-medium">Email</label><input type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div>
            <label className="font-medium">{editingStaff ? 'New Password (optional)' : 'Password'}</label>
            <input type="password" required={!editingStaff} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} placeholder={editingStaff ? 'Leave blank to keep existing' : ''} className="mt-1 w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="font-medium">Assign Roles (Module Access)</label>
            <div className="mt-1.5 space-y-1.5 rounded border p-2.5 max-h-48 overflow-y-auto">
              {roles.data?.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffForm.roleIds.includes(r.id)}
                    onChange={(e) => setStaffForm({ ...staffForm, roleIds: e.target.checked ? [...staffForm.roleIds, r.id] : staffForm.roleIds.filter((x) => x !== r.id) })}
                  />
                  <span className="font-medium">{r.name}</span>
                  <span className="text-slate-500">({r.permissions.length} perms)</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenStaff(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">{editingStaff ? 'Save Access' : 'Create'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={openRole} onClose={() => setOpenRole(false)} title={editingRole ? `Edit Module Access — ${editingRole.name}` : 'Create Custom Role'} maxWidth="max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editingRole) updateRole.mutate({ id: editingRole.id, body: roleForm });
            else createRole.mutate(roleForm);
          }}
          className="space-y-4 text-sm"
        >
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-medium">Role Name</label><input required value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
            <div><label className="font-medium">Description</label><input value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="font-medium">Module-Wise Access ({roleForm.permissions.length} enabled)</label>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">All Modules</span>
                <ToggleSwitch
                  checked={MODULE_GROUPS.every((g) => g.perms.every((c) => roleForm.permissions.includes(c)))}
                  onChange={(on) =>
                    setRoleForm({
                      ...roleForm,
                      permissions: on ? [...new Set(MODULE_GROUPS.flatMap((g) => g.perms))] : [],
                    })
                  }
                />
              </div>
            </div>
            <div className="mt-2 space-y-2.5 max-h-80 overflow-y-auto rounded-lg border p-3">
              {MODULE_GROUPS.map((g) => {
                const allOn = g.perms.every((c) => roleForm.permissions.includes(c));
                return (
                  <div key={g.module} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between border-b pb-2 mb-2">
                      <span className="font-semibold text-xs">{g.module}</span>
                      <ToggleSwitch
                        checked={allOn}
                        onChange={(on) =>
                          setRoleForm({
                            ...roleForm,
                            permissions: on
                              ? [...new Set([...roleForm.permissions, ...g.perms])]
                              : roleForm.permissions.filter((x) => !g.perms.includes(x)),
                          })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {g.perms.map((code) => {
                        const checked = roleForm.permissions.includes(code);
                        return (
                          <div key={code} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-300">{permLabelMap.get(code) || code}</span>
                            <ToggleSwitch
                              checked={checked}
                              onChange={(on) =>
                                setRoleForm({
                                  ...roleForm,
                                  permissions: on
                                    ? [...new Set([...roleForm.permissions, code])]
                                    : roleForm.permissions.filter((x) => x !== code),
                                })
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenRole(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">{editingRole ? 'Save Permissions' : 'Create Role'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
