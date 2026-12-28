import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ACCENT_COLORS, RADIUS_OPTIONS, THEME_MODES, useTheme } from '../context/ThemeContext.jsx';
import { COUNTRIES, CURRENCIES, LANGUAGES, useLocale } from '../context/LocaleContext.jsx';
import { PageHeader, inr } from '../components/UI.jsx';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const { push } = useToast();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  const saveLocaleMut = useMutation({
    mutationFn: (body) => erpApi('/custom-fields/locale', { method: 'PUT', body }),
    onSuccess: () => push('Language, Country & Currency saved'),
    onError: (e) => push(e.message, 'error'),
  });

  const chgPw = useMutation({
    mutationFn: () => erpApi('/auth/change-password', { method: 'POST', body: pw }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '' }); push('Password updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const handleCountryChange = (countryCode) => {
    const found = COUNTRIES.find((c) => c.code === countryCode);
    setLocale({
      country: countryCode,
      ...(found ? { currency: found.currency } : {}),
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
        action={
          <div className="flex gap-2">
            <Link to="/forms" className="rounded-lg border px-4 py-2 text-xs font-semibold">{t('settings.openForms')}</Link>
            <Link to="/invoice-designer" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">{t('settings.openInvoice')}</Link>
          </div>
        }
      />

      {/* Global Language, Country & Currency */}
      <div className="rounded-xl border bg-white p-5 space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <h2 className="font-semibold text-base">{t('settings.localeTitle')}</h2>
          <span className="text-xs text-slate-500">{t('common.preview')}: <strong>{inr(12345.5)}</strong></span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-slate-500">{t('settings.language')}</label>
            <select
              value={locale.language}
              onChange={(e) => setLocale({ language: e.target.value })}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">{t('settings.country')}</label>
            <select
              value={locale.country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">{t('settings.currency')}</label>
            <select
              value={locale.currency}
              onChange={(e) => setLocale({ currency: e.target.value })}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.symbol.trim()} — {c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={saveLocaleMut.isPending}
            onClick={() => saveLocaleMut.mutate(locale)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            {saveLocaleMut.isPending ? 'Saving...' : t('settings.saveLocale')}
          </button>
        </div>
      </div>

      {/* Appearance & Theme */}
      <div className="rounded-xl border bg-white p-5 space-y-5 text-sm">
        <h2 className="font-semibold text-base">{t('settings.appearance')}</h2>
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
        <h2 className="font-semibold text-base">{t('settings.changePassword')}</h2>
        <input type="password" required placeholder={t('settings.currentPassword')} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
        <input type="password" required placeholder={t('settings.newPassword')} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
        <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">{t('settings.updatePassword')}</button>
      </form>
    </div>
  );
}
