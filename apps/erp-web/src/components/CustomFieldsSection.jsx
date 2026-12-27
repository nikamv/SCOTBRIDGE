import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';

/**
 * Renders any extra fields configured in Settings > Form Customization for PRODUCT or PURCHASE.
 */
export default function CustomFieldsSection({ entity, values, onChange }) {
  const fields = useQuery({
    queryKey: ['erp-custom-fields', entity],
    queryFn: () => erpApi(`/custom-fields?entity=${entity}`),
  });

  if (!fields.data?.length) return null;

  const setVal = (id, v) => onChange({ ...(values || {}), [id]: v });

  return (
    <div className="sm:col-span-2 border-t pt-3 mt-1 space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Custom Fields</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.data.map((f) => {
          const val = values?.[f.id] ?? '';
          const req = Boolean(f.options?.required);
          const choices = f.options?.choices || [];
          return (
            <div key={f.id}>
              <label className="font-medium text-xs block mb-1">
                {f.name} {req && '*'}
              </label>
              {f.type === 'SELECT' ? (
                <select required={req} value={val} onChange={(e) => setVal(f.id, e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
                  <option value="">Select {f.name}</option>
                  {choices.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : f.type === 'BOOLEAN' ? (
                <label className="flex items-center gap-2 text-xs py-2">
                  <input type="checkbox" checked={val === 'true' || val === true} onChange={(e) => setVal(f.id, e.target.checked ? 'true' : '')} />
                  Yes
                </label>
              ) : (
                <input
                  type={f.type === 'NUMBER' ? 'number' : f.type === 'DATE' ? 'date' : 'text'}
                  required={req}
                  placeholder={f.options?.placeholder || ''}
                  value={val}
                  onChange={(e) => setVal(f.id, e.target.value)}
                  className="w-full rounded border px-3 py-2 text-sm"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
