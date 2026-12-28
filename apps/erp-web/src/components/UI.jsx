import { formatMoney } from '../context/LocaleContext.jsx';

export function StatusBadge({ status }) {
  const map = {
    ACTIVE: 'bg-emerald-100 text-emerald-800',
    CONFIRMED: 'bg-emerald-100 text-emerald-800',
    APPROVED: 'bg-emerald-100 text-emerald-800',
    SENT_MOCK: 'bg-emerald-100 text-emerald-800',
    DRAFT: 'bg-amber-100 text-amber-800',
    SUBMITTED: 'bg-blue-100 text-blue-800',
    CANCELLED: 'bg-red-100 text-red-800',
    REJECTED: 'bg-red-100 text-red-800',
    FAILED: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[status] || 'bg-slate-100 text-slate-700'}`}>
      {status}
    </span>
  );
}

export function Card({ title, value, sub, tooltip }) {
  return (
    <div className="group relative rounded-xl border bg-white p-4 shadow-xs" title={tooltip}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
        {tooltip && (
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-slate-400/50 text-[10px] font-semibold text-slate-400 group-hover:border-blue-500 group-hover:text-blue-500">
            ?
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      {tooltip && (
        <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden w-64 -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs font-normal leading-relaxed text-slate-100 shadow-xl group-hover:block">
          <div className="font-semibold text-white mb-0.5">{title}</div>
          <div className="text-slate-300 whitespace-pre-line">{tooltip}</div>
        </div>
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className={`max-h-[90vh] w-full ${maxWidth} overflow-y-auto rounded-xl bg-white p-6 shadow-xl`}>
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:opacity-80">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export const inr = (n) => formatMoney(n);
