import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ACCENT_COLORS, RADIUS_OPTIONS, THEME_MODES, useTheme } from '../context/ThemeContext.jsx';
import { PageHeader } from '../components/UI.jsx';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { push } = useToast();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  const chgPw = useMutation({
    mutationFn: () => erpApi('/auth/change-password', { method: 'POST', body: pw }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '' }); push('Password updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="ERP Settings"
        subtitle="Customize appearance theme and account security"
        action={
          <div className="flex gap-2">
            <Link to="/forms" className="rounded-lg border px-4 py-2 text-xs font-semibold">Open Form Builder →</Link>
            <Link to="/invoice-designer" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Open Invoice Designer →</Link>
          </div>
        }
      />

      {/* Appearance & Theme */}
      <div className="rounded-xl border bg-white p-5 space-y-5 text-sm">
        <h2 className="font-semibold text-base">Appearance &amp; Theme</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {THEME_MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => setTheme({ mode: m.id })} className={`flex items-center gap-3 rounded-lg border p-3 text-left ${theme.mode === m.id ? 'border-blue-600 ring-2 ring-blue-600/30' : ''}`}>
              <span className="flex h-6 w-6 overflow-hidden rounded-full border"><span className="w-1/2" style={{ backgroundColor: m.sidebar }} /><span className="w-1/2" style={{ backgroundColor: m.bg }} /></span>
              <span className="text-xs font-medium">{m.label}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {ACCENT_COLORS.map((c) => (
            <button key={c.id} type="button" onClick={() => setTheme({ accent: c.id })} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${theme.accent === c.id ? 'border-blue-600 ring-2 ring-blue-600/30' : ''}`}>
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.hex }} /> {c.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {RADIUS_OPTIONS.map((r) => (
            <button key={r.id} type="button" onClick={() => setTheme({ radius: r.id })} className={`border px-3 py-1.5 text-xs ${theme.radius === r.id ? 'bg-blue-600 text-white' : ''}`} style={{ borderRadius: r.value }}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Change Password */}
      <form onSubmit={(e) => { e.preventDefault(); chgPw.mutate(); }} className="max-w-md rounded-xl border bg-white p-5 space-y-3 text-sm">
        <h2 className="font-semibold text-base">Change Password</h2>
        <input type="password" required placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
        <input type="password" required placeholder="New password (min 10 chars, upper, lower, digit)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
        <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Update Password</button>
      </form>
    </div>
  );
}
