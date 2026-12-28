import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { Modal, PageHeader, StatusBadge, formatBytes } from '../components/UI.jsx';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [note, setNote] = useState('');
  const [tempPw, setTempPw] = useState(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [sendPwEmail, setSendPwEmail] = useState(true);
  const [resendOpen, setResendOpen] = useState(false);
  const [resendPwInput, setResendPwInput] = useState('');
  const [sentCreds, setSentCreds] = useState(null);
  const [ngPwOpen, setNgPwOpen] = useState(false);
  const [ngPwInput, setNgPwInput] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const tenant = useQuery({
    queryKey: ['sa-tenant', id],
    queryFn: () => api(`/tenants/${id}`),
    refetchInterval: (q) => (q.state.data?.jobs?.some((j) => j.status === 'RUNNING') ? 3000 : false),
  });
  const firms = useQuery({ queryKey: ['sa-tenant-firms', id], queryFn: () => api(`/tenants/${id}/firms`), enabled: tab === 'firms' });
  const logins = useQuery({ queryKey: ['sa-tenant-logins', id], queryFn: () => api(`/tenants/${id}/login-history`), enabled: tab === 'activity' });
  const activity = useQuery({ queryKey: ['sa-tenant-activity', id], queryFn: () => api(`/tenants/${id}/activity`), enabled: tab === 'activity' });
  const allFeatures = useQuery({
    queryKey: ['sa-features-ind', tenant.data?.industryId],
    queryFn: () => api(`/features?pageSize=100&industryId=${tenant.data.industryId}`),
    enabled: Boolean(tenant.data?.industryId),
  });
  const packages = useQuery({ queryKey: ['sa-packages-all'], queryFn: () => api('/packages') });

  const applyPkgMut = useMutation({
    mutationFn: (packageId) => api(`/packages/${packageId}/apply/${id}`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-tenant', id] }); push('Package applied to customer'); },
    onError: (e) => push(e.message, 'error'),
  });

  const [limitsForm, setLimitsForm] = useState(null);
  const [selectedFeatures, setSelectedFeatures] = useState(null);

  const statusMut = useMutation({
    mutationFn: (status) => api(`/tenants/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-tenant', id] }); push('Status updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const limitsMut = useMutation({
    mutationFn: (body) => api(`/tenants/${id}/limits`, { method: 'PUT', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-tenant', id] }); push('Limits saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const featuresMut = useMutation({
    mutationFn: (featureIds) => api(`/tenants/${id}/features`, { method: 'PUT', body: { featureIds } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-tenant', id] }); push('Features saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const noteMut = useMutation({
    mutationFn: (body) => api(`/tenants/${id}/notes`, { method: 'POST', body: { body } }),
    onSuccess: () => { setNote(''); qc.invalidateQueries({ queryKey: ['sa-tenant', id] }); push('Note added'); },
    onError: (e) => push(e.message, 'error'),
  });

  const resetPwMut = useMutation({
    mutationFn: () =>
      api(`/tenants/${id}/reset-owner-password`, {
        method: 'POST',
        body: { ...(pwInput.trim() ? { newPassword: pwInput.trim() } : {}), sendEmail: sendPwEmail },
      }),
    onSuccess: (r) => {
      setPwOpen(false);
      setPwInput('');
      setTempPw(r.temporaryPassword || 'Updated to custom password');
      if (sendPwEmail) {
        if (r.email?.sent) push('Password updated & emailed to owner');
        else push(`Password updated, but email failed: ${r.email?.error || 'SMTP error'}`, 'error');
      } else {
        push('Owner password updated');
      }
    },
    onError: (e) => push(e.message, 'error'),
  });

  const resendCredsMut = useMutation({
    mutationFn: () =>
      api(`/tenants/${id}/resend-credentials`, {
        method: 'POST',
        body: resendPwInput.trim() ? { newPassword: resendPwInput.trim() } : {},
      }),
    onSuccess: (r) => {
      setResendOpen(false);
      setResendPwInput('');
      setSentCreds(r);
      if (r.email?.sent) {
        push(`Login email, password & link sent to ${r.ownerEmail}`);
      } else {
        push(`Credentials updated, but email failed: ${r.email?.error || 'SMTP not configured'}`, 'error');
      }
    },
    onError: (e) => push(e.message, 'error'),
  });

  const retryProvMut = useMutation({
    mutationFn: () => api(`/tenants/${id}/retry-provisioning`, { method: 'POST' }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['sa-tenant', id] });
      if (r?.generatedPassword) setTempPw(r.generatedPassword);
      push(r?.email?.sent ? 'Provisioning completed — credentials emailed to owner' : 'Provisioning completed');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const ngPwMut = useMutation({
    mutationFn: () => api(`/tenants/${id}/non-gst-password`, { method: 'POST', body: { password: ngPwInput } }),
    onSuccess: () => { setNgPwOpen(false); setNgPwInput(''); push('Non-GST login password set'); },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: () => api(`/tenants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-tenants'] });
      push('Customer, subdomain and database deleted');
      navigate('/customers', { replace: true });
    },
    onError: (e) => push(e.message, 'error'),
  });

  if (tenant.isLoading) return <div className="text-sm text-slate-500">Loading customer...</div>;
  if (tenant.error) return <div className="rounded bg-red-50 p-4 text-sm text-red-700">{tenant.error.message}</div>;

  const t = tenant.data;
  const lim = limitsForm || t.limits || {};
  const featIds = selectedFeatures || t.features?.map((f) => f.featureId) || [];
  const jobRunning = t.jobs?.some((j) => j.status === 'RUNNING');
  const provisioningIncomplete =
    ['PROVISIONING', 'PROVISIONING_FAILED'].includes(t.status) || !t.database || t.database.status !== 'HEALTHY' || !t.domains?.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.businessName}
        subtitle={`${t.industry?.name} • Owner: ${t.ownerName} (${t.email})`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/customers" className="rounded border bg-white px-3 py-1.5 text-sm">← Back</Link>
            <button onClick={() => setResendOpen(true)} className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700">Resend Login Email</button>
            <button onClick={() => setPwOpen(true)} className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Set Password</button>
            <button onClick={() => setNgPwOpen(true)} className="rounded border px-3 py-1.5 text-sm font-medium">Set Non-GST Pass</button>
            <button onClick={() => setDeleteOpen(true)} className="rounded bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700">Delete Customer</button>
          </div>
        }
      />

      {tempPw && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          Owner password: <code className="font-bold">{tempPw}</code>
        </div>
      )}

      {sentCreds && (
        <div className={`rounded-lg border p-4 text-sm space-y-1 ${sentCreds.email?.sent ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              {sentCreds.email?.sent
                ? `Credentials emailed to ${sentCreds.ownerEmail}`
                : `Email not sent (${sentCreds.email?.error || 'SMTP error'}) — share these credentials manually:`}
            </span>
            <button onClick={() => setSentCreds(null)} className="text-xs underline text-slate-500">Dismiss</button>
          </div>
          <div>Login Link: <a href={sentCreds.loginUrl} target="_blank" rel="noreferrer" className="font-mono text-blue-700 underline">{sentCreds.loginUrl}</a></div>
          <div>Email: <code className="font-bold">{sentCreds.ownerEmail}</code></div>
          <div>Password: <code className="font-bold">{sentCreds.password}</code></div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 text-sm">
        {['overview', 'limits', 'firms', 'activity', 'notes'].map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 font-medium capitalize ${
              tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border bg-white p-5 space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge status={t.status} /></div>
            <div className="flex justify-between"><span className="text-slate-500">Mobile</span><span>{t.mobile || '—'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Mobile App Access</span><span>{t.mobileAppAccess ? 'Enabled' : 'Disabled'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Primary Subdomain</span><span className="font-mono">{t.domains?.[0]?.host || '—'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Database</span><span className="font-mono">{t.database?.databaseName || '—'} ({formatBytes(t.database?.sizeBytes)})</span></div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Package</span>
              <select
                value={t.packageId || ''}
                onChange={(e) => e.target.value && applyPkgMut.mutate(e.target.value)}
                className="rounded border px-2 py-1 text-xs"
              >
                <option value="" disabled>Select Package</option>
                {packages.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>
                ))}
              </select>
            </div>
            {provisioningIncomplete && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
                Provisioning is not complete — database, subdomain or owner account is missing. The customer cannot log in
                until provisioning succeeds. Click <b>Retry Provisioning</b>; a new password will be emailed to the owner.
              </div>
            )}
            <div className="pt-3 flex flex-wrap gap-2 border-t">
              {!provisioningIncomplete && ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLOCKED'].map((s) => (
                <button
                  key={s}
                  disabled={t.status === s}
                  onClick={() => statusMut.mutate(s)}
                  className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-40"
                >
                  Set {s}
                </button>
              ))}
              {provisioningIncomplete && (
                <button
                  onClick={() => retryProvMut.mutate()}
                  disabled={retryProvMut.isPending || jobRunning}
                  className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  {retryProvMut.isPending || jobRunning ? 'Provisioning…' : 'Retry Provisioning'}
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border bg-white p-5 text-sm">
            <h3 className="mb-3 font-semibold">Provisioning Jobs</h3>
            <div className="space-y-2">
              {t.jobs?.map((j) => (
                <div key={j.id} className="rounded border p-2.5">
                  <div className="flex justify-between">
                    <StatusBadge status={j.status} />
                    <span className="text-xs text-slate-400">{new Date(j.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">Step: {j.step || '—'} {j.error && <span className="text-red-600">({j.error})</span>}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'limits' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border bg-white p-5 text-sm space-y-3">
            <h3 className="font-semibold">Customer Limits</h3>
            <div className="grid grid-cols-2 gap-3">
              {['maxFirms', 'maxBranches', 'maxStaff', 'maxProducts', 'maxWarehouses', 'maxStorageMb', 'maxDevices'].map((k) => (
                <div key={k}>
                  <label className="text-xs text-slate-500">{k}</label>
                  <input
                    type="number"
                    min={1}
                    value={lim[k] ?? 1}
                    onChange={(e) => setLimitsForm({ ...lim, [k]: Number(e.target.value) })}
                    className="mt-1 w-full rounded border px-2.5 py-1.5"
                  />
                </div>
              ))}
            </div>
            <button onClick={() => limitsMut.mutate(lim)} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Save Limits</button>
          </div>

          <div className="rounded-xl border bg-white p-5 text-sm space-y-3">
            <h3 className="font-semibold">Feature Permissions</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {allFeatures.data?.items.map((f) => {
                const on = featIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setSelectedFeatures(on ? featIds.filter((x) => x !== f.id) : [...featIds, f.id])
                    }
                    className={`flex items-center justify-between rounded-lg border p-2.5 text-left transition ${
                      on ? 'border-blue-600 bg-blue-50/40' : 'opacity-65'
                    }`}
                  >
                    <div className="pr-2">
                      <div className="text-xs font-semibold">{f.name}</div>
                      <div className="text-[11px] text-slate-400">{f.code}</div>
                    </div>
                    <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${on ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'}`}>
                      <span className="h-4 w-4 rounded-full bg-white shadow" />
                    </span>
                  </button>
                );
              })}
            </div>
            <button onClick={() => featuresMut.mutate(featIds)} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Save Features</button>
          </div>
        </div>
      )}

      {tab === 'firms' && (
        <div className="rounded-xl border bg-white p-5 text-sm">
          <h3 className="mb-3 font-semibold">Firms in Tenant Database</h3>
          {firms.isLoading ? 'Loading...' : (
            <table className="w-full text-left">
              <thead><tr className="border-b text-xs text-slate-500"><th className="py-2">Name</th><th>Branches</th><th>Warehouses</th><th>Users</th><th>Status</th></tr></thead>
              <tbody>
                {firms.data?.map((f) => (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="py-2 font-medium">{f.name}</td>
                    <td>{f._count?.branches}</td>
                    <td>{f._count?.warehouses}</td>
                    <td>{f._count?.users}</td>
                    <td>{f.isActive ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Customer Login History</h3>
            {logins.data?.length === 0 && <p className="text-slate-500">No logins yet.</p>}
            {logins.data?.map((l) => (
              <div key={l.id} className="border-b py-2 text-xs">
                <div className="font-medium">{l.user?.email} • {l.ip || 'local'}</div>
                <div className="text-slate-400">{new Date(l.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-3 font-semibold">Platform & Tenant Activity</h3>
            {activity.data?.platformLogs?.map((a) => (
              <div key={a.id} className="border-b py-2 text-xs">
                <div className="font-medium">{a.action}</div>
                <div className="text-slate-400">{new Date(a.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'notes' && (
        <div className="rounded-xl border bg-white p-5 text-sm space-y-4">
          <div className="flex gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add internal note..." className="flex-1 rounded border px-3 py-2" />
            <button onClick={() => note.trim() && noteMut.mutate(note)} className="rounded bg-blue-600 px-4 py-2 text-white">Add Note</button>
          </div>
          <div className="space-y-2">
            {t.notes?.map((n) => (
              <div key={n.id} className="rounded border p-3">
                <div>{n.body}</div>
                <div className="mt-1 text-xs text-slate-400">{new Date(n.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <Modal open={resendOpen} onClose={() => setResendOpen(false)} title="Resend Login Email & Credentials" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resendCredsMut.mutate();
          }}
          className="space-y-3 text-sm"
        >
          <p className="text-xs text-slate-600">
            This will send the ERP login link, email (<strong>{t.email}</strong>), and a fresh password to the customer.
            Leave password blank to auto-generate a strong password, or enter one below.
          </p>
          <input
            type="password"
            placeholder="Custom password (optional, min 10 chars)"
            value={resendPwInput}
            onChange={(e) => setResendPwInput(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setResendOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={resendCredsMut.isPending} className="rounded bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700">
              {resendCredsMut.isPending ? 'Sending...' : 'Send Email Now'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Set Owner Password" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resetPwMut.mutate();
          }}
          className="space-y-3 text-sm"
        >
          <p className="text-xs text-slate-500">
            Enter a custom password (min 10 chars, upper, lower, digit) or leave blank to auto-generate one.
          </p>
          <input
            type="password"
            placeholder="New password (optional)"
            value={pwInput}
            onChange={(e) => setPwInput(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={sendPwEmail} onChange={(e) => setSendPwEmail(e.target.checked)} />
            Send login credentials to owner email ({t.email})
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPwOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={resetPwMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {resetPwMut.isPending ? 'Saving...' : 'Save Password'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal open={ngPwOpen} onClose={() => setNgPwOpen(false)} title="Set Non-GST Login Password" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); ngPwMut.mutate(); }} className="space-y-3 text-sm">
          <p className="text-xs text-slate-500">
            Separate passcode required when logging into hidden Non-GST Mode on Customer ERP (min 4 characters).
          </p>
          <input
            type="password"
            required
            minLength={4}
            placeholder="Non-GST passcode"
            value={ngPwInput}
            onChange={(e) => setNgPwInput(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNgPwOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button type="submit" disabled={ngPwMut.isPending} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">
              {ngPwMut.isPending ? 'Saving...' : 'Save Non-GST Pass'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Customer Permanently" maxWidth="max-w-md">
        <div className="space-y-4 text-sm">
          <p className="text-red-600 font-medium">
            This will permanently delete <strong>{t.businessName}</strong>, its subdomain (<code>{t.domains?.[0]?.host || '—'}</code>), backups, and drop its PostgreSQL database (<code>{t.database?.databaseName || '—'}</code>).
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteOpen(false)} className="rounded border px-4 py-2">Cancel</button>
            <button
              type="button"
              disabled={deleteMut.isPending}
              onClick={() => deleteMut.mutate()}
              className="rounded bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
            >
              {deleteMut.isPending ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
