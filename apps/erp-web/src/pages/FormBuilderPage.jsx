import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/UI.jsx';

const FIELD_TYPES = [
  ['TEXT', 'Text'],
  ['NUMBER', 'Number / Price / Qty'],
  ['SELECT', 'Dropdown (Options)'],
  ['DATE', 'Date'],
  ['BOOLEAN', 'Yes / No Checkbox'],
  ['IMAGE', 'Image Upload'],
  ['CATEGORY', 'Category Master'],
  ['BRAND', 'Brand Master'],
  ['UNIT', 'Unit Master (KG/LTR/PCS)'],
  ['SUPPLIER', 'Supplier Master'],
  ['CUSTOMER', 'Customer Master'],
  ['LINE_ITEMS', 'Product Line Items'],
];

const PRODUCT_PRESETS = [
  {
    name: 'Loose / Weight Product (KG)',
    fields: [
      { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Sugar, Rice, Dal' },
      { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
      { key: 'unitId', label: 'Weight Unit', type: 'UNIT', required: true, showInTable: true },
      { key: 'retailPrice', label: 'Price per KG/Unit', type: 'NUMBER', required: true, showInTable: true },
      { key: 'openingStock', label: 'Stock Qty (KG)', type: 'NUMBER', required: false, showInTable: true },
      { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
    ],
  },
  {
    name: 'Liquid / Volume Product (LTR)',
    fields: [
      { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Cooking Oil, Milk' },
      { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
      { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
      { key: 'unitId', label: 'Volume Unit', type: 'UNIT', required: true, showInTable: true },
      { key: 'volume_ml', label: 'Pack Size (ml / L)', type: 'TEXT', required: false, showInTable: true, placeholder: 'e.g. 1 Ltr / 500 ml' },
      { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
      { key: 'openingStock', label: 'Opening Qty', type: 'NUMBER', required: false, showInTable: true },
    ],
  },
  {
    name: 'Fixed Price Pack (MRP)',
    fields: [
      { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Biscuit Pack, Soap' },
      { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
      { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
      { key: 'retailPrice', label: 'Fixed MRP Price', type: 'NUMBER', required: true, showInTable: true },
      { key: 'openingStock', label: 'Pack Qty', type: 'NUMBER', required: false, showInTable: true },
      { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
    ],
  },
];

const slugKey = (label) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || `field_${Date.now()}`;

export default function FormBuilderPage() {
  const { push } = useToast();
  const qc = useQueryClient();

  const [entity, setEntity] = useState('PRODUCT');
  const [selectedId, setSelectedId] = useState('');
  const [formName, setFormName] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [fields, setFields] = useState([]);

  const formsQuery = useQuery({
    queryKey: ['erp-forms', entity],
    queryFn: () => erpApi(`/forms?entity=${entity}`),
  });

  const forms = formsQuery.data || [];
  const activeForm = forms.find((f) => f.id === selectedId) || forms.find((f) => f.isDefault) || forms[0] || null;

  useEffect(() => {
    if (activeForm) {
      setSelectedId(activeForm.id);
      setFormName(activeForm.name);
      setIsDefault(Boolean(activeForm.isDefault));
      setFields(activeForm.fields || []);
    }
  }, [activeForm]);

  const createMut = useMutation({
    mutationFn: (body) => erpApi('/forms', { method: 'POST', body }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['erp-forms'] });
      setSelectedId(created.id);
      setFormName(created.name);
      setIsDefault(Boolean(created.isDefault));
      setFields(created.fields || []);
      push(`Form "${created.name}" created`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }) => erpApi(`/forms/${id}`, { method: 'PUT', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-forms'] });
      push('Form saved across all firms');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => erpApi(`/forms/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-forms'] });
      setSelectedId('');
      push('Form deleted');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const addBlankForm = () => {
    const starter =
      entity === 'PRODUCT'
        ? [{ key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true }]
        : entity === 'PURCHASE'
          ? [
              { key: 'supplierId', label: 'Supplier', type: 'SUPPLIER', required: true, showInTable: true },
              { key: 'items', label: 'Purchase Items', type: 'LINE_ITEMS', required: true, showInTable: false },
            ]
          : [
              { key: 'type', label: 'Invoice Type', type: 'SELECT', required: true, showInTable: true, options: ['RETAIL', 'WHOLESALE'] },
              { key: 'items', label: 'Line Items', type: 'LINE_ITEMS', required: true, showInTable: false },
            ];
    createMut.mutate({ entity, name: `Custom ${entity} Form ${forms.length + 1}`, isDefault: false, fields: starter });
  };

  const addField = () => {
    setFields((prev) => [
      ...prev,
      { key: `custom_${Date.now().toString(36)}`, label: 'New Field', type: 'TEXT', required: false, showInTable: true, options: [] },
    ]);
  };

  const updateField = (idx, patch) => {
    setFields((prev) => {
      const next = [...prev];
      const merged = { ...next[idx], ...patch };
      if (patch.label !== undefined && next[idx].key.startsWith('custom_')) {
        merged.key = slugKey(patch.label);
      }
      next[idx] = merged;
      return next;
    });
  };

  const moveField = (idx, dir) => {
    setFields((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Form Builder & Dynamic Columns"
        subtitle="Create multiple custom forms & table columns for Products, Purchases & Sales — applies across all firms"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-sm">
        <div className="flex gap-2">
          {[['PRODUCT', 'Products Form'], ['PURCHASE', 'Purchases Form'], ['SALE', 'Sales Form']].map(([k, l]) => (
            <button
              key={k}
              onClick={() => { setEntity(k); setSelectedId(''); }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold ${entity === k ? 'bg-blue-600 text-white' : 'border bg-white'}`}
            >
              {l}
            </button>
          ))}
        </div>

        {entity === 'PRODUCT' && (
          <div className="flex flex-wrap gap-1.5">
            {PRODUCT_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => createMut.mutate({ entity: 'PRODUCT', name: p.name, isDefault: false, fields: p.fields })}
                className="rounded border px-2.5 py-1.5 text-xs font-medium"
              >
                + {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Forms List */}
        <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Your {entity} Forms ({forms.length})</h3>
            <button onClick={addBlankForm} className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">
              + New Form
            </button>
          </div>
          <div className="space-y-2">
            {forms.map((f) => {
              const selected = f.id === activeForm?.id;
              return (
                <div
                  key={f.id}
                  onClick={() => { setSelectedId(f.id); setFormName(f.name); setIsDefault(Boolean(f.isDefault)); setFields(f.fields || []); }}
                  className={`cursor-pointer rounded-lg border p-3 transition ${selected ? 'border-blue-600 ring-1 ring-blue-600/30' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs">{f.name}</span>
                    {f.isDefault && <span className="rounded bg-emerald-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">DEFAULT</span>}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{f.fields?.length || 0} fields</span>
                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      {!f.isDefault && (
                        <button
                          type="button"
                          onClick={() => updateMut.mutate({ id: f.id, body: { isDefault: true } })}
                          className="text-blue-500 hover:underline"
                        >
                          Set Default
                        </button>
                      )}
                      {forms.length > 1 && (
                        <button type="button" onClick={() => deleteMut.mutate(f.id)} className="text-red-500 hover:underline">
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Field Editor */}
        {activeForm && (
          <div className="lg:col-span-2 rounded-xl border bg-white p-5 space-y-4 text-sm">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
              <div className="flex-1 min-w-[200px]">
                <label className="mb-1 block text-xs font-medium text-slate-500">Form Name</label>
                <input value={formName} onChange={(e) => setFormName(e.target.value)} className="w-full rounded border px-3 py-2 text-sm font-medium" />
              </div>
              <label className="flex items-center gap-2 pb-2 text-xs font-medium">
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
                Default {entity} Form
              </label>
              <button
                type="button"
                disabled={updateMut.isPending}
                onClick={() => updateMut.mutate({ id: activeForm.id, body: { name: formName.trim() || activeForm.name, isDefault, fields } })}
                className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white"
              >
                {updateMut.isPending ? 'Saving…' : 'Save Form'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="text-xs text-slate-500">
                Configure fields, key names, required rules, and which columns show in the <strong>{entity}</strong> table.
              </div>
              <button type="button" onClick={addField} className="rounded border px-3 py-1.5 text-xs font-semibold">
                + Add Field
              </button>
            </div>

            <div className="space-y-2">
              {fields.map((fld, idx) => (
                <div key={idx} className="rounded-lg border p-3 space-y-2 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-400 block">Label</label>
                      <input value={fld.label} onChange={(e) => updateField(idx, { label: e.target.value })} className="w-full rounded border px-2 py-1.5" />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-400 block">Key</label>
                      <input value={fld.key} onChange={(e) => updateField(idx, { key: e.target.value })} className="w-full rounded border px-2 py-1.5 font-mono" />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-slate-400 block">Type</label>
                      <select value={fld.type} onChange={(e) => updateField(idx, { type: e.target.value })} className="w-full rounded border px-2 py-1.5">
                        {FIELD_TYPES.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-3 flex items-center justify-end gap-2 pt-4">
                      <label className="flex items-center gap-1" title="Required">
                        <input type="checkbox" checked={Boolean(fld.required)} onChange={(e) => updateField(idx, { required: e.target.checked })} />
                        Req
                      </label>
                      <label className="flex items-center gap-1" title="Show column in table">
                        <input type="checkbox" checked={fld.showInTable !== false} onChange={(e) => updateField(idx, { showInTable: e.target.checked })} />
                        Col
                      </label>
                      <button type="button" onClick={() => moveField(idx, -1)} className="rounded border px-1.5 py-0.5">↑</button>
                      <button type="button" onClick={() => moveField(idx, 1)} className="rounded border px-1.5 py-0.5">↓</button>
                      <button type="button" disabled={fields.length === 1} onClick={() => setFields((p) => p.filter((_, i) => i !== idx))} className="text-red-500 px-1 disabled:opacity-30">✕</button>
                    </div>
                  </div>
                  {fld.type === 'SELECT' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block">Dropdown Options (comma-separated)</label>
                      <input
                        placeholder="Option 1, Option 2, Option 3"
                        value={(fld.options || []).join(', ')}
                        onChange={(e) => updateField(idx, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
                        className="w-full rounded border px-2 py-1"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
