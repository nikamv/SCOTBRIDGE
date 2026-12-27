import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ACCENT_COLORS, RADIUS_OPTIONS, THEME_MODES, useTheme } from '../context/ThemeContext.jsx';
import { PageHeader } from '../components/UI.jsx';

const INDUSTRY_PRESETS = {
  MEDICAL: [
    { entity: 'PRODUCT', name: 'Salt Composition', type: 'TEXT' },
    { entity: 'PRODUCT', name: 'Manufacturer', type: 'TEXT' },
    { entity: 'PRODUCT', name: 'Drug Schedule', type: 'SELECT', options: { choices: ['OTC', 'Schedule H', 'Schedule H1', 'Schedule X'] } },
    { entity: 'PURCHASE', name: 'Batch No.', type: 'TEXT' },
    { entity: 'PURCHASE', name: 'Expiry Date', type: 'DATE' },
  ],
  KIRANA: [
    { entity: 'PRODUCT', name: 'Weight / Pack Size', type: 'TEXT' },
    { entity: 'PRODUCT', name: 'Shelf / Rack No.', type: 'TEXT' },
    { entity: 'PURCHASE', name: 'Expiry Date', type: 'DATE' },
  ],
  MENS_WEAR: [
    { entity: 'PRODUCT', name: 'Size', type: 'SELECT', options: { choices: ['S', 'M', 'L', 'XL', 'XXL', '30', '32', '34', '36'] } },
    { entity: 'PRODUCT', name: 'Color', type: 'TEXT' },
    { entity: 'PRODUCT', name: 'Fabric / Style', type: 'TEXT' },
  ],
  JEWELLERY: [
    { entity: 'PRODUCT', name: 'Purity', type: 'SELECT', options: { choices: ['24K', '22K', '18K', 'Silver 925'] } },
    { entity: 'PRODUCT', name: 'Gross Weight (g)', type: 'NUMBER' },
    { entity: 'PRODUCT', name: 'Net Weight (g)', type: 'NUMBER' },
    { entity: 'PRODUCT', name: 'HUID / Hallmark No.', type: 'TEXT' },
  ],
  ELECTRONICS: [
    { entity: 'PRODUCT', name: 'Warranty (Months)', type: 'NUMBER' },
    { entity: 'PRODUCT', name: 'Model Number', type: 'TEXT' },
    { entity: 'PURCHASE', name: 'IMEI / Serial No.', type: 'TEXT' },
  ],
  HARDWARE: [
    { entity: 'PRODUCT', name: 'Dimensions (L x W)', type: 'TEXT' },
    { entity: 'PRODUCT', name: 'Material / Grade', type: 'TEXT' },
  ],
};

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { tenant } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [entity, setEntity] = useState('PRODUCT');
  const [cfForm, setCfForm] = useState({ name: '', type: 'TEXT', choices: '', required: false });

  const chgPw = useMutation({
    mutationFn: () => erpApi('/auth/change-password', { method: 'POST', body: pw }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '' }); push('Password updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const customFields = useQuery({
    queryKey: ['erp-custom-fields', entity],
    queryFn: () => erpApi(`/custom-fields?entity=${entity}`),
  });
  const formSettings = useQuery({
    queryKey: ['erp-form-settings'],
    queryFn: () => erpApi('/custom-fields/settings'),
  });

  const toggleUnitsMut = useMutation({
    mutationFn: (enableUnits) => erpApi('/custom-fields/settings', { method: 'PUT', body: { enableUnits } }),
    onSuccess: (val) => {
      qc.invalidateQueries({ queryKey: ['erp-form-settings'] });
      push(val.enableUnits ? 'Product Units (KG, PCS, LTR, etc.) enabled' : 'Product Units hidden');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const addCf = useMutation({
    mutationFn: (body) => erpApi('/custom-fields', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-custom-fields'] });
      setCfForm({ name: '', type: 'TEXT', choices: '', required: false });
      push('Custom field added');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const delCf = useMutation({
    mutationFn: (id) => erpApi(`/custom-fields/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-custom-fields'] });
      push('Custom field removed');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const presets = INDUSTRY_PRESETS[tenant?.industry] || [];

  const applyPresets = async () => {
    const existing = new Set((customFields.data || []).map((f) => f.name.toLowerCase()));
    const toAdd = presets.filter((p) => p.entity === entity && !existing.has(p.name.toLowerCase()));
    if (!toAdd.length) return push('All industry preset fields already added');
    for (const p of toAdd) await addCf.mutateAsync(p);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="ERP Settings"
        subtitle="Customize Product & Purchase forms, appearance theme and account security"
        action={
          <div className="flex gap-2">
            <Link to="/forms" className="rounded-lg border px-4 py-2 text-xs font-semibold">Open Form Builder →</Link>
            <Link to="/invoice-designer" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Open Invoice Designer →</Link>
          </div>
        }
      />

      {/* Form Customization */}
      <div className="rounded-xl border bg-white p-5 space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-base">Form Customization (Extra Fields)</h2>
            <p className="text-xs text-slate-500">
              Product and Purchase forms show only common fields by default. Add extra industry-specific fields here.
            </p>
          </div>
          {presets.some((p) => p.entity === entity) && (
            <button type="button" onClick={applyPresets} className="rounded border px-3 py-1.5 text-xs font-medium">
              + Add {tenant?.industry} Presets
            </button>
          )}
        </div>

        <label className="flex items-center justify-between rounded-lg border p-3 text-xs cursor-pointer">
          <div>
            <div className="font-semibold">Enable Product Units (KG, GM, LTR, PCS, BOX, MTR)</div>
            <div className="text-slate-500">Turn on for Kirana / Hardware / Weight-based items so you can buy &amp; sell in KG, Litre, etc.</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(formSettings.data?.enableUnits)}
            onChange={(e) => toggleUnitsMut.mutate(e.target.checked)}
            className="h-4 w-4"
          />
        </label>

        <div className="flex gap-2 border-b text-xs">
          {[['PRODUCT', 'Add Product Form'], ['PURCHASE', 'Record Purchase Form']].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setEntity(k)}
              className={`border-b-2 px-4 py-2 font-medium ${entity === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}
            >
              {l}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addCf.mutate({
              entity,
              name: cfForm.name.trim(),
              type: cfForm.type,
              options: {
                required: cfForm.required,
                ...(cfForm.type === 'SELECT'
                  ? { choices: cfForm.choices.split(',').map((s) => s.trim()).filter(Boolean) }
                  : {}),
              },
            });
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Field Label *</label>
            <input required placeholder="e.g. Batch No., Size, Purity" value={cfForm.name} onChange={(e) => setCfForm({ ...cfForm, name: e.target.value })} className="w-full rounded border px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Field Type</label>
            <select value={cfForm.type} onChange={(e) => setCfForm({ ...cfForm, type: e.target.value })} className="w-full rounded border px-3 py-2 text-xs">
              <option value="TEXT">Text</option>
              <option value="NUMBER">Number</option>
              <option value="DATE">Date</option>
              <option value="SELECT">Dropdown (Select)</option>
              <option value="BOOLEAN">Yes / No</option>
            </select>
          </div>
          <div>
            {cfForm.type === 'SELECT' ? (
              <>
                <label className="mb-1 block text-xs font-medium text-slate-500">Options (comma-separated)</label>
                <input required placeholder="S, M, L, XL" value={cfForm.choices} onChange={(e) => setCfForm({ ...cfForm, choices: e.target.value })} className="w-full rounded border px-3 py-2 text-xs" />
              </>
            ) : (
              <label className="flex items-center gap-2 py-2 text-xs text-slate-600">
                <input type="checkbox" checked={cfForm.required} onChange={(e) => setCfForm({ ...cfForm, required: e.target.checked })} />
                Required field
              </label>
            )}
          </div>
          <button type="submit" disabled={addCf.isPending} className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
            + Add Field
          </button>
        </form>

        <div className="divide-y rounded-lg border">
          {customFields.data?.map((f) => (
            <div key={f.id} className="flex items-center justify-between px-3 py-2 text-xs">
              <div>
                <span className="font-semibold">{f.name}</span>
                <span className="ml-2 rounded border px-1.5 py-0.5 text-[10px] text-slate-500">{f.type}</span>
                {f.options?.required && <span className="ml-1.5 text-[10px] text-amber-500">Required</span>}
                {f.options?.choices?.length > 0 && <span className="ml-2 text-slate-400">[{f.options.choices.join(', ')}]</span>}
              </div>
              <button type="button" onClick={() => delCf.mutate(f.id)} className="rounded bg-red-600 px-2 py-1 text-[11px] text-white">
                Remove
              </button>
            </div>
          ))}
          {!customFields.data?.length && (
            <div className="px-3 py-4 text-center text-xs text-slate-400">
              No extra fields added for {entity === 'PRODUCT' ? 'Add Product' : 'Record Purchase'}. Only common fields are shown.
            </div>
          )}
        </div>
      </div>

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
