import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { inr } from './UI.jsx';

export function useDynamicForms(entity) {
  const [selectedId, setSelectedId] = useState('');
  const q = useQuery({
    queryKey: ['erp-forms', entity],
    queryFn: () => erpApi(`/forms?entity=${entity}`),
  });
  const forms = q.data || [];
  const defaultForm = forms.find((f) => f.isDefault) || forms[0] || null;
  const activeForm = forms.find((f) => f.id === selectedId) || defaultForm;
  return {
    forms,
    defaultForm,
    activeForm,
    setActiveFormId: setSelectedId,
    isLoading: q.isLoading,
  };
}

export function renderDynamicCell(field, row) {
  const k = field.key;
  const custom = row.industryData?.values || row.customData?.values || {};

  // Product core keys
  if (k === 'name') {
    return (
      <div className="flex items-center gap-2">
        {row.imageUrl && <img src={row.imageUrl} alt="" className="h-7 w-7 rounded border bg-white object-cover" />}
        <span className="font-medium">{row.name}</span>
      </div>
    );
  }
  if (k === 'categoryName') return row.category?.name || custom[k] || '—';
  if (k === 'brandName') return row.brand?.name || custom[k] || '—';
  if (k === 'unitId' || k === 'unitName') return row.unit ? `${row.unit.name} (${row.unit.symbol})` : custom[k] || '—';
  if (k === 'retailPrice' || k === 'purchasePrice' || k === 'wholesalePrice' || k === 'mrp') return inr(row[k] ?? custom[k] ?? 0);
  if (k === 'openingStock') {
    const qty = row.totalStock ?? row.quantity ?? 0;
    return <span className="font-semibold">{qty} {row.unit?.symbol || ''}</span>;
  }
  if (k === 'minStock') return row.minStock ?? 0;
  if (k === 'sku' || k === 'barcode' || k === 'hsn') return <span className="font-mono text-xs">{row[k] || custom[k] || '—'}</span>;
  if (k === 'taxRate') return `${row.taxRate ?? 0}%`;

  // Purchase core keys
  if (k === 'supplierId') return row.supplier?.name || '—';
  if (k === 'billNo') return <span className="font-mono text-xs font-semibold">{row.billNo || '—'}</span>;

  // Sale core keys
  if (k === 'type') return <span className="text-xs">{row.type || '—'}</span>;
  if (k === 'customerId') return row.customer?.name || 'Walk-in';
  if (k === 'paid' || k === 'discount') return inr(row[k] ?? 0);

  const val = custom[k] ?? row[k];
  if (val === undefined || val === null || val === '') return '—';
  if (field.type === 'BOOLEAN') return val === true || val === 'true' ? 'Yes' : 'No';
  return String(val);
}

export function DynamicFieldInput({
  field,
  value,
  onChange,
  categories = [],
  brands = [],
  units = [],
  suppliers = [],
  customers = [],
  onImageError,
}) {
  const req = Boolean(field.required);
  const commonCls = 'mt-1 w-full rounded border px-3 py-2 text-sm';

  if (field.type === 'CATEGORY') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <input
          required={req}
          list={`dyn-cat-${field.key}`}
          placeholder={field.placeholder || 'Select or type category'}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={commonCls}
        />
        <datalist id={`dyn-cat-${field.key}`}>
          {categories.map((c) => <option key={c.id} value={c.name} />)}
        </datalist>
      </div>
    );
  }

  if (field.type === 'BRAND') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <input
          required={req}
          list={`dyn-brand-${field.key}`}
          placeholder={field.placeholder || 'Select or type brand'}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={commonCls}
        />
        <datalist id={`dyn-brand-${field.key}`}>
          {brands.map((b) => <option key={b.id} value={b.name} />)}
        </datalist>
      </div>
    );
  }

  if (field.type === 'UNIT') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <select required={req} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={commonCls}>
          <option value="">Select unit</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
        </select>
      </div>
    );
  }

  if (field.type === 'SUPPLIER') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <select required={req} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={commonCls}>
          <option value="">Select supplier</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    );
  }

  if (field.type === 'CUSTOMER') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <select required={req} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={commonCls}>
          <option value="">Walk-in Customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
    );
  }

  if (field.type === 'SELECT') {
    return (
      <div>
        <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
        <select required={req} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={commonCls}>
          <option value="">Select {field.label}</option>
          {(field.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      </div>
    );
  }

  if (field.type === 'BOOLEAN') {
    return (
      <label className="flex items-center gap-2 pt-6 text-xs font-medium">
        <input type="checkbox" checked={value === true || value === 'true'} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  }

  if (field.type === 'IMAGE') {
    const handleFile = (file) => {
      if (!file) return;
      if (file.size > 1024 * 1024) {
        onImageError?.('Image must be under 1 MB');
        return;
      }
      const r = new FileReader();
      r.onload = () => onChange(String(r.result || ''));
      r.readAsDataURL(file);
    };
    return (
      <div>
        <label className="font-medium text-xs block">{field.label}</label>
        <div className="mt-1 flex items-center gap-2">
          <label className="cursor-pointer rounded border px-3 py-2 text-xs font-medium hover:bg-slate-50">
            {value ? 'Change Image' : 'Upload Image'}
            <input type="file" accept="image/*" onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" />
          </label>
          {value && (
            <>
              <img src={value} alt="Preview" className="h-8 w-8 rounded border bg-white object-cover" />
              <button type="button" onClick={() => onChange('')} className="text-xs text-red-500">Remove</button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <label className="font-medium text-xs block">{field.label} {req && '*'}</label>
      <input
        type={field.type === 'NUMBER' ? 'number' : field.type === 'DATE' ? 'date' : 'text'}
        step={field.type === 'NUMBER' ? '0.001' : undefined}
        required={req}
        placeholder={field.placeholder || ''}
        value={value ?? ''}
        onFocus={field.type === 'NUMBER' ? (e) => e.target.select() : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={commonCls}
      />
    </div>
  );
}
