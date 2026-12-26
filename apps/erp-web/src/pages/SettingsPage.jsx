import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ACCENT_COLORS, RADIUS_OPTIONS, THEME_MODES, useTheme } from '../context/ThemeContext.jsx';
import { PageHeader } from '../components/UI.jsx';

export default function SettingsPage() {
  const { firmId } = useErpAuth();
  const { theme, setTheme } = useTheme();
  const { push } = useToast();
  const qc = useQueryClient();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [tpl, setTpl] = useState({
    docType: 'RETAIL',
    name: 'Standard A4',
    paperSize: 'A4',
    fontSize: 12,
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showTaxBreakup: true,
    showSignature: true,
    headerText: '',
    footerText: 'Thank you for your business!',
    terms: '',
  });

  const templates = useQuery({
    queryKey: ['erp-tpls', firmId],
    queryFn: () => erpApi(`/invoice-templates?firmId=${firmId}`),
    enabled: Boolean(firmId),
  });

  const saveTpl = useMutation({
    mutationFn: () => erpApi('/invoice-templates', {
      method: 'POST',
      body: {
        firmId,
        docType: tpl.docType,
        name: tpl.name,
        isDefault: true,
        config: {
          paperSize: tpl.paperSize,
          fontSize: Number(tpl.fontSize),
          showLogo: tpl.showLogo,
          showGstin: tpl.showGstin,
          showHsn: tpl.showHsn,
          showTaxBreakup: tpl.showTaxBreakup,
          showSignature: tpl.showSignature,
          headerText: tpl.headerText,
          footerText: tpl.footerText,
          terms: tpl.terms,
        },
      },
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-tpls'] }); push('Invoice template saved'); },
    onError: (e) => push(e.message, 'error'),
  });

  const chgPw = useMutation({
    mutationFn: () => erpApi('/auth/change-password', { method: 'POST', body: pw }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '' }); push('Password updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="ERP Settings & Invoice Designer" subtitle="Customize appearance theme, invoice templates and account security" />

      <div className="rounded-xl border bg-white p-5 space-y-5 text-sm">
        <h2 className="font-semibold text-base">Appearance & Theme</h2>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        <form onSubmit={(e) => { e.preventDefault(); saveTpl.mutate(); }} className="rounded-xl border bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">Invoice Template Designer</h2>
          <div className="grid grid-cols-2 gap-2">
            <select value={tpl.docType} onChange={(e) => setTpl({ ...tpl, docType: e.target.value })} className="rounded border px-2 py-1.5">
              <option value="RETAIL">Retail Invoice</option><option value="WHOLESALE">Wholesale Invoice</option><option value="POS">POS Receipt</option><option value="PURCHASE">Purchase Invoice</option>
            </select>
            <select value={tpl.paperSize} onChange={(e) => setTpl({ ...tpl, paperSize: e.target.value })} className="rounded border px-2 py-1.5">
              <option value="A4">A4</option><option value="A5">A5</option><option value="THERMAL_80MM">Thermal 80mm</option><option value="THERMAL_58MM">Thermal 58mm</option>
            </select>
          </div>
          <input required placeholder="Template Name" value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} className="w-full rounded border px-3 py-2" />
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[['showLogo', 'Show Logo'], ['showGstin', 'Show GSTIN'], ['showHsn', 'Show HSN'], ['showTaxBreakup', 'Tax Breakup'], ['showSignature', 'Signature']].map(([k, l]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={tpl[k]} onChange={(e) => setTpl({ ...tpl, [k]: e.target.checked })} /> {l}</label>
            ))}
          </div>
          <input placeholder="Footer text" value={tpl.footerText} onChange={(e) => setTpl({ ...tpl, footerText: e.target.value })} className="w-full rounded border px-3 py-2" />
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Save Default Template</button>
          {templates.data?.length > 0 && (
            <div className="border-t pt-2 text-xs text-slate-500">Saved: {templates.data.map((t) => `${t.name} (${t.docType})`).join(', ')}</div>
          )}
        </form>

        <form onSubmit={(e) => { e.preventDefault(); chgPw.mutate(); }} className="rounded-xl border bg-white p-5 space-y-3 h-fit">
          <h2 className="font-semibold text-base">Change Password</h2>
          <input type="password" required placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
          <input type="password" required placeholder="New password (min 10 chars, upper, lower, digit)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className="w-full rounded border px-3 py-2" />
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Update Password</button>
        </form>
      </div>
    </div>
  );
}
