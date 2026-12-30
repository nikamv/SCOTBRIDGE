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
    <div className="rounded-xl border bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
        {tooltip && (
          <span
            title={tooltip}
            className="group/tip relative inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-slate-400/50 text-[10px] font-semibold text-slate-400 hover:border-blue-500 hover:text-blue-500"
          >
            ?
            <span className="pointer-events-none absolute bottom-full right-0 z-40 mb-2 hidden w-64 max-w-[calc(100vw-2rem)] sm:w-72 rounded-lg border border-slate-700 bg-slate-900 p-3 text-left text-xs font-normal normal-case leading-relaxed text-slate-100 shadow-xl group-hover/tip:block">
              <span className="block font-semibold text-white mb-0.5">{title}</span>
              <span className="block text-slate-300 whitespace-pre-line">{tooltip}</span>
            </span>
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4">
      <div className={`max-h-[92vh] w-full ${maxWidth} overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6`}>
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
