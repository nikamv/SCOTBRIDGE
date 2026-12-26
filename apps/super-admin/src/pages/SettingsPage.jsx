import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/UI.jsx';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const settings = useQuery({ queryKey: ['sa-settings'], queryFn: () => api('/settings') });
  const [draft, setDraft] = useState(null);
  const [mfaSetup, setMfaSetup] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    if (settings.data && !draft) setDraft(settings.data);
  }, [settings.data, draft]);

  const saveSettings = useMutation({
    mutationFn: (body) => api('/settings', { method: 'PUT', body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sa-settings'] }); push('Settings saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const setupMfa = useMutation({
    mutationFn: () => api('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: setMfaSetup,
    onError: (e) => push(e.message, 'error'),
  });

  const enableMfa = useMutation({
    mutationFn: () => api('/auth/mfa/enable', { method: 'POST', body: { code: otpCode } }),
    onSuccess: () => { setMfaSetup(null); setOtpCode(''); setUser({ ...user, mfaEnabled: true }); push('MFA enabled'); },
    onError: (e) => push(e.message, 'error'),
  });

  const changePw = useMutation({
    mutationFn: () => api('/auth/change-password', { method: 'POST', body: pwForm }),
    onSuccess: () => { setPwForm({ currentPassword: '', newPassword: '' }); push('Password changed'); },
    onError: (e) => push(e.message, 'error'),
  });

  if (settings.isLoading || !draft) return <div className="text-sm text-slate-500">Loading settings...</div>;

  const setNested = (group, key, val) =>
    setDraft({ ...draft, [group]: { ...(draft[group] || {}), [key]: val } });

  return (
    <div className="space-y-6">
      <PageHeader
        title="System & Security Settings"
        subtitle="Configure platform branding, main domain, maintenance mode, communication & your account security"
        action={
          <button onClick={() => saveSettings.mutate(draft)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            Save All Settings
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">Platform Branding & Domain</h2>
          <div><label className="text-xs text-slate-500">Platform Name</label><input value={draft.branding?.platformName || ''} onChange={(e) => setNested('branding', 'platformName', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Support Email</label><input value={draft.branding?.supportEmail || ''} onChange={(e) => setNested('branding', 'supportEmail', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Main Domain</label><input value={draft.mainDomain?.domain || ''} onChange={(e) => setNested('mainDomain', 'domain', e.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono" /></div>
          <label className="flex items-center gap-2 pt-2">
            <input type="checkbox" checked={Boolean(draft.maintenanceMode?.enabled)} onChange={(e) => setNested('maintenanceMode', 'enabled', e.target.checked)} />
            Enable Maintenance Mode
          </label>
        </div>

        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">Email, SMS & WhatsApp Defaults</h2>
          <div><label className="text-xs text-slate-500">SMTP Host</label><input value={draft.emailConfig?.host || ''} onChange={(e) => setNested('emailConfig', 'host', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">From Email</label><input value={draft.emailConfig?.fromEmail || ''} onChange={(e) => setNested('emailConfig', 'fromEmail', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">SMS Provider</label><input value={draft.smsConfig?.provider || ''} onChange={(e) => setNested('smsConfig', 'provider', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">WhatsApp Provider</label><input value={draft.whatsappConfig?.provider || ''} onChange={(e) => setNested('whatsappConfig', 'provider', e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
        </div>

        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">My Security: Two-Factor Authentication (MFA)</h2>
          <p className="text-xs text-slate-500">Status: <strong>{user?.mfaEnabled ? 'Enabled' : 'Not enabled'}</strong></p>
          {!user?.mfaEnabled && !mfaSetup && (
            <button onClick={() => setupMfa.mutate()} className="rounded border px-3 py-1.5 text-xs font-medium">Setup TOTP Authenticator</button>
          )}
          {mfaSetup && (
            <div className="space-y-2 rounded bg-slate-50 p-3 text-xs">
              <div>Secret Key: <code className="font-bold">{mfaSetup.secret}</code></div>
              <div className="break-all text-slate-500">{mfaSetup.otpauthUrl}</div>
              <div className="flex gap-2 pt-1">
                <input placeholder="6-digit code" maxLength={6} value={otpCode} onChange={(e) => setOtpCode(e.target.value)} className="rounded border bg-white px-2.5 py-1.5" />
                <button onClick={() => enableMfa.mutate()} className="rounded bg-emerald-600 px-3 py-1.5 text-white">Verify & Enable</button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">Change My Password</h2>
          <input type="password" placeholder="Current password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
          <input type="password" placeholder="New password (min 10 chars, upper, lower, digit)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
          <button onClick={() => changePw.mutate()} className="rounded bg-slate-900 px-4 py-2 text-xs font-semibold text-white">Update Password</button>
        </div>
      </div>
    </div>
  );
}
