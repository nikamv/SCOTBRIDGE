export function StatusBadge({ status }) {
  const map = {
    ACTIVE: 'bg-emerald-100 text-emerald-800',
    UPDATED: 'bg-emerald-100 text-emerald-800',
    HEALTHY: 'bg-emerald-100 text-emerald-800',
    SUCCEEDED: 'bg-emerald-100 text-emerald-800',
    COMPLETED: 'bg-emerald-100 text-emerald-800',
    RESOLVED: 'bg-emerald-100 text-emerald-800',
    PENDING: 'bg-amber-100 text-amber-800',
    PROVISIONING: 'bg-amber-100 text-amber-800',
    IN_PROGRESS: 'bg-blue-100 text-blue-800',
    OPEN: 'bg-blue-100 text-blue-800',
    INACTIVE: 'bg-slate-100 text-slate-700',
    SUSPENDED: 'bg-orange-100 text-orange-800',
    BLOCKED: 'bg-red-100 text-red-800',
    FAILED: 'bg-red-100 text-red-800',
    PROVISIONING_FAILED: 'bg-red-100 text-red-800',
    UNREACHABLE: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[status] || 'bg-slate-100 text-slate-700'}`}>
      {status}
    </span>
  );
}

export function Card({ title, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4">
      <div className={`max-h-[92vh] w-full ${maxWidth} overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6`}>
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            ✕
          </button>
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
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Pagination({ page, totalPages, total, pageSize, onPageChange }) {
  const safePages = Math.max(1, totalPages || 1);
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = total ? Math.min(page * pageSize, total) : 0;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
      <span>
        {total != null ? (total === 0 ? '0 records' : `Showing ${from}–${to} of ${total}`) : ''}
        {total != null ? ' • ' : ''}Page {page} of {safePages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded border px-3 py-1 hover:bg-slate-50 disabled:opacity-40"
        >
          Prev
        </button>
        <button
          type="button"
          disabled={page >= safePages}
          onClick={() => onPageChange(page + 1)}
          className="rounded border px-3 py-1 hover:bg-slate-50 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function paginateArray(list, page, pageSize = 10) {
  const items = Array.isArray(list) ? list : [];
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const slice = items.slice((safePage - 1) * pageSize, safePage * pageSize);
  return { items: slice, total, totalPages, page: safePage };
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = Number(bytes);
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
