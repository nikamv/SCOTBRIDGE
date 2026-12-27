import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/UI.jsx';
import InvoiceRenderer, { DEFAULT_COLUMNS, DEFAULT_HEADER_BLOCKS, DEFAULT_TEMPLATE_CONFIG } from '../components/InvoiceRenderer.jsx';

const DOC_TYPES = [
  ['RETAIL', 'Retail Invoice'],
  ['WHOLESALE', 'Wholesale Invoice'],
  ['POS', 'POS Receipt'],
  ['PURCHASE', 'Purchase Invoice'],
  ['ESTIMATE', 'Estimate'],
  ['QUOTATION', 'Quotation'],
  ['DELIVERY_CHALLAN', 'Delivery Challan'],
  ['SALES_RETURN', 'Sales Return'],
  ['CREDIT_NOTE', 'Credit Note'],
  ['DEBIT_NOTE', 'Debit Note'],
];

const COLUMN_VALUES = [
  ['index', '# (Serial)'],
  ['itemName', 'Product / Item Name'],
  ['sku', 'SKU Code'],
  ['hsn', 'HSN / SAC'],
  ['qty', 'Quantity'],
  ['rate', 'Unit Rate / Price'],
  ['discount', 'Line Discount'],
  ['taxRate', 'GST %'],
  ['taxAmount', 'Tax Amount'],
  ['total', 'Line Total'],
];

const SAMPLE_DOC = {
  invoiceNo: 'INV-2026-27-00018',
  type: 'RETAIL',
  createdAt: new Date().toISOString(),
  customer: { name: 'Amit Sharma', mobile: '9876500001' },
  subtotal: 2400,
  discount: 0,
  tax: 120,
  roundOff: 0,
  total: 2520,
  paid: 2520,
  items: [
    { id: '1', product: { name: 'Cotton Formal Shirt (L / White)', sku: 'RAY-WHT-01', hsn: '6205' }, quantity: 2, price: 1200, discount: 0, taxRate: 5, taxAmount: 120, total: 2520 },
  ],
};

function reorder(list, fromIdx, toIdx) {
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export default function InvoiceDesignerPage() {
  const { firmId, firmScopeId, activeFirm } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();

  const [docType, setDocType] = useState('RETAIL');
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('Standard Retail Format');
  const [isDefault, setIsDefault] = useState(true);
  const [cfg, setCfg] = useState(DEFAULT_TEMPLATE_CONFIG);
  const [dragHeaderIdx, setDragHeaderIdx] = useState(null);
  const [dragColIdx, setDragColIdx] = useState(null);

  const templates = useQuery({
    queryKey: ['erp-tpls', firmScopeId, docType],
    queryFn: () => erpApi(`/invoice-templates?${firmScopeId ? `firmId=${firmScopeId}&` : ''}docType=${docType}`),
    enabled: Boolean(firmId),
  });

  useEffect(() => {
    const def = templates.data?.find((t) => t.isDefault) || templates.data?.[0];
    if (def) {
      setEditingId(def.id);
      setName(def.name);
      setIsDefault(def.isDefault);
      setCfg({ ...DEFAULT_TEMPLATE_CONFIG, ...(def.config || {}) });
    } else {
      setEditingId(null);
      setName(`Default ${docType}`);
      setIsDefault(true);
      setCfg(DEFAULT_TEMPLATE_CONFIG);
    }
  }, [templates.data, docType]);

  const saveMut = useMutation({
    mutationFn: () =>
      editingId
        ? erpApi(`/invoice-templates/${editingId}`, { method: 'PUT', body: { name, isDefault, config: cfg } })
        : erpApi('/invoice-templates', { method: 'POST', body: { firmId, docType, name, isDefault, config: cfg } }),
    onSuccess: (saved) => {
      setEditingId(saved.id);
      qc.invalidateQueries({ queryKey: ['erp-tpls'] });
      push(`Template "${name}" saved for ${docType}`);
    },
    onError: (e) => push(e.message, 'error'),
  });

  const setDefaultMut = useMutation({
    mutationFn: (id) => erpApi(`/invoice-templates/${id}/default`, { method: 'PATCH' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-tpls'] }); push('Default template updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => erpApi(`/invoice-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setEditingId(null); qc.invalidateQueries({ queryKey: ['erp-tpls'] }); push('Template deleted'); },
    onError: (e) => push(e.message, 'error'),
  });

  const handleImageUpload = (field, file) => {
    if (!file) return;
    if (file.size > 350 * 1024) return push('Image must be under 350 KB', 'error');
    const reader = new FileReader();
    reader.onload = () => setCfg((prev) => ({ ...prev, [field]: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const blocks = cfg.headerBlocks?.length ? cfg.headerBlocks : DEFAULT_HEADER_BLOCKS;
  const cols = cfg.columns?.length ? cfg.columns : DEFAULT_COLUMNS;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoice Template Designer"
        subtitle="Drag & drop firm header details, customize table columns, upload logo/signature/stamp and set defaults per invoice type"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => { setEditingId(null); setName(`Custom ${docType}`); setIsDefault(false); setCfg(DEFAULT_TEMPLATE_CONFIG); }}
              className="rounded-lg border bg-white px-3 py-2 text-xs font-medium"
            >
              + New Template
            </button>
            <button onClick={() => window.print()} className="rounded-lg border bg-white px-3 py-2 text-xs font-medium">
              Print Preview
            </button>
            <button onClick={() => saveMut.mutate()} disabled={saveMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
              {saveMut.isPending ? 'Saving...' : editingId ? 'Update Template' : 'Save Template'}
            </button>
          </div>
        }
      />

      {/* Document type tabs + existing templates */}
      <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
        <div className="flex flex-wrap gap-2">
          {DOC_TYPES.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setDocType(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${docType === k ? 'bg-blue-600 text-white' : 'border bg-white'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {templates.data?.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
            <span className="text-slate-500">Saved {docType} formats:</span>
            {templates.data.map((t) => (
              <div key={t.id} className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${editingId === t.id ? 'border-blue-600' : ''}`}>
                <button onClick={() => { setEditingId(t.id); setName(t.name); setIsDefault(t.isDefault); setCfg({ ...DEFAULT_TEMPLATE_CONFIG, ...(t.config || {}) }); }} className="font-medium">
                  {t.name} {t.isDefault && <span className="text-emerald-600 font-bold">(Default)</span>}
                </button>
                {!t.isDefault && (
                  <button onClick={() => setDefaultMut.mutate(t.id)} className="text-blue-600 underline ml-1">Set Default</button>
                )}
                <button onClick={() => deleteMut.mutate(t.id)} className="text-red-500 ml-1">✕</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Split screen: Designer Controls (left) + Live Preview (right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-4 text-sm">
          {/* Basic & Page Layout */}
          <div className="rounded-xl border bg-white p-4 space-y-3">
            <h3 className="font-semibold">1. Template Info &amp; Page Setup</h3>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs text-slate-500">Template Name</label><input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded border px-2.5 py-1.5" /></div>
              <div>
                <label className="text-xs text-slate-500">Paper Size</label>
                <select value={cfg.paperSize} onChange={(e) => setCfg({ ...cfg, paperSize: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5">
                  <option value="A4">A4</option><option value="A5">A5</option><option value="THERMAL_80MM">Thermal 80mm</option><option value="THERMAL_58MM">Thermal 58mm</option>
                </select>
              </div>
              <div><label className="text-xs text-slate-500">Font Size (px)</label><input type="number" min={8} max={20} value={cfg.fontSize} onChange={(e) => setCfg({ ...cfg, fontSize: Number(e.target.value) })} className="mt-1 w-full rounded border px-2.5 py-1.5" /></div>
              <div><label className="text-xs text-slate-500">Header / Accent Color</label><input type="color" value={cfg.accentColor || '#1e293b'} onChange={(e) => setCfg({ ...cfg, accentColor: e.target.value })} className="mt-1 h-9 w-full rounded border p-1" /></div>
              <div><label className="text-xs text-slate-500">Background Color</label><input type="color" value={cfg.backgroundColor || '#ffffff'} onChange={(e) => setCfg({ ...cfg, backgroundColor: e.target.value })} className="mt-1 h-9 w-full rounded border p-1" /></div>
              <div><label className="text-xs text-slate-500">Text Color</label><input type="color" value={cfg.textColor || '#0f172a'} onChange={(e) => setCfg({ ...cfg, textColor: e.target.value })} className="mt-1 h-9 w-full rounded border p-1" /></div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              Set as default template for all <strong>{docType}</strong> invoices
            </label>
          </div>

          {/* Drag & Drop Header Builder */}
          <div className="rounded-xl border bg-white p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">2. Header Builder (Drag &amp; Drop Firm Details)</h3>
              <span className="text-xs text-slate-500">Drag rows to reorder</span>
            </div>
            <div className="space-y-1.5">
              {blocks.map((b, idx) => (
                <div
                  key={b.id}
                  draggable
                  onDragStart={() => setDragHeaderIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragHeaderIdx !== null && dragHeaderIdx !== idx) {
                      setCfg({ ...cfg, headerBlocks: reorder(blocks, dragHeaderIdx, idx) });
                    }
                    setDragHeaderIdx(null);
                  }}
                  className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs cursor-move"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">⋮⋮</span>
                    <input
                      type="checkbox"
                      checked={b.visible}
                      onChange={(e) => setCfg({ ...cfg, headerBlocks: blocks.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x)) })}
                    />
                    <span className="font-medium">{b.label}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <select
                      value={b.align}
                      onChange={(e) => setCfg({ ...cfg, headerBlocks: blocks.map((x, i) => (i === idx ? { ...x, align: e.target.value } : x)) })}
                      className="rounded border px-1.5 py-0.5"
                    >
                      <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                    </select>
                    <button type="button" disabled={idx === 0} onClick={() => setCfg({ ...cfg, headerBlocks: reorder(blocks, idx, idx - 1) })} className="rounded border px-1.5 py-0.5 disabled:opacity-30">↑</button>
                    <button type="button" disabled={idx === blocks.length - 1} onClick={() => setCfg({ ...cfg, headerBlocks: reorder(blocks, idx, idx + 1) })} className="rounded border px-1.5 py-0.5 disabled:opacity-30">↓</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Drag & Drop Columns Builder */}
          <div className="rounded-xl border bg-white p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">3. Table Columns (Order, Label, Value &amp; Width %)</h3>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, columns: [...cols, { key: 'sku', label: 'SKU', widthPct: 12, align: 'left', visible: true }] })}
                className="rounded border px-2.5 py-1 text-xs font-medium"
              >
                + Add Column
              </button>
            </div>
            <div className="space-y-1.5">
              {cols.map((c, idx) => (
                <div
                  key={idx}
                  draggable
                  onDragStart={() => setDragColIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragColIdx !== null && dragColIdx !== idx) {
                      setCfg({ ...cfg, columns: reorder(cols, dragColIdx, idx) });
                    }
                    setDragColIdx(null);
                  }}
                  className="grid grid-cols-12 items-center gap-1.5 rounded border p-1.5 text-xs cursor-move"
                >
                  <span className="col-span-1 text-center text-slate-400">⋮⋮</span>
                  <select
                    value={c.key}
                    onChange={(e) => setCfg({ ...cfg, columns: cols.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)) })}
                    className="col-span-4 rounded border px-1.5 py-1"
                  >
                    {COLUMN_VALUES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <input
                    value={c.label}
                    onChange={(e) => setCfg({ ...cfg, columns: cols.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) })}
                    className="col-span-3 rounded border px-1.5 py-1"
                    placeholder="Label"
                  />
                  <input
                    type="number"
                    min={4}
                    max={60}
                    value={c.widthPct}
                    onChange={(e) => setCfg({ ...cfg, columns: cols.map((x, i) => (i === idx ? { ...x, widthPct: Number(e.target.value) } : x)) })}
                    className="col-span-2 rounded border px-1.5 py-1 text-center"
                    title="Width %"
                  />
                  <div className="col-span-2 flex items-center justify-end gap-1">
                    <input
                      type="checkbox"
                      checked={c.visible}
                      onChange={(e) => setCfg({ ...cfg, columns: cols.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x)) })}
                    />
                    <button type="button" onClick={() => setCfg({ ...cfg, columns: cols.filter((_, i) => i !== idx) })} className="text-red-500 px-1">✕</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Logo, Signature, Stamp, Text */}
          <div className="rounded-xl border bg-white p-4 space-y-3 text-xs">
            <h3 className="font-semibold text-sm">4. Logo, Signature, Stamp &amp; Terms</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-medium mb-1">Company Logo</label>
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload('logoUrl', e.target.files?.[0])} className="w-full" />
              </div>
              <div>
                <label className="block font-medium mb-1">Signature Image</label>
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload('signatureUrl', e.target.files?.[0])} className="w-full" />
              </div>
              <div>
                <label className="block font-medium mb-1">Company Stamp</label>
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload('stampUrl', e.target.files?.[0])} className="w-full" />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              {[['showLogo', 'Logo'], ['showGstin', 'GSTIN'], ['showTaxBreakup', 'Tax Breakup'], ['showRoundOff', 'Round Off'], ['showPaymentDetails', 'Payments'], ['showSignature', 'Signature'], ['showStamp', 'Stamp']].map(([k, l]) => (
                <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: e.target.checked })} /> {l}</label>
              ))}
            </div>
            <input placeholder="Header title (e.g. TAX INVOICE)" value={cfg.headerText} onChange={(e) => setCfg({ ...cfg, headerText: e.target.value })} className="w-full rounded border px-2.5 py-1.5" />
            <input placeholder="Footer text" value={cfg.footerText} onChange={(e) => setCfg({ ...cfg, footerText: e.target.value })} className="w-full rounded border px-2.5 py-1.5" />
            <textarea rows={2} placeholder="Terms & Conditions" value={cfg.terms} onChange={(e) => setCfg({ ...cfg, terms: e.target.value })} className="w-full rounded border px-2.5 py-1.5" />
          </div>
        </div>

        {/* Live Preview */}
        <div className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
            <span>Live Preview ({cfg.paperSize}) — {activeFirm?.name}</span>
            <span>Used for {docType}</span>
          </div>
          <div className="overflow-x-auto bg-slate-100 p-4 rounded-lg">
            <InvoiceRenderer config={cfg} firm={activeFirm} doc={{ ...SAMPLE_DOC, type: docType }} />
          </div>
        </div>
      </div>
    </div>
  );
}
