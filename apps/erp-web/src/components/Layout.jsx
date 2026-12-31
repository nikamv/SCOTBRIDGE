import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';

const NAV = [
  { to: '/', labelKey: 'nav.dashboard', pkg: 'dashboard' },
  { to: '/pos', labelKey: 'nav.pos', mod: 'sales', pkg: 'sales' },
  { to: '/sales', labelKey: 'nav.sales', mod: 'sales', pkg: 'sales' },
  { to: '/products', labelKey: 'nav.products', mod: 'products', pkg: 'products' },
  { to: '/barcode-labels', labelKey: 'nav.barcode', mod: 'products', feature: 'BARCODE_LABEL_PRINT' },
  { to: '/inventory', labelKey: 'nav.inventory', mod: 'inventory', pkg: 'inventory' },
  { to: '/purchases', labelKey: 'nav.purchases', mod: 'purchases', pkg: 'purchases' },
  { to: '/categories-brands', labelKey: 'nav.catBrands', mod: 'products', pkg: 'products' },
  { to: '/customers', labelKey: 'nav.customers', mod: 'customers', pkg: 'customers' },
  { to: '/suppliers', labelKey: 'nav.suppliers', mod: 'suppliers', pkg: 'customers' },
  { to: '/accounting', labelKey: 'nav.accounting', mod: 'accounts' },
  { to: '/reports', labelKey: 'nav.reports', mod: 'reports', pkg: 'reports' },
  { to: '/industry', labelKey: 'nav.industry', pkg: 'industry' },
  { to: '/communication', labelKey: 'nav.communication', mod: 'communication', pkg: 'communication' },
  { to: '/staff', labelKey: 'nav.staff', mod: 'users', pkg: 'users' },
  { to: '/invoice-designer', labelKey: 'nav.invoiceDesigner', mod: 'invoice_templates' },
  { to: '/forms', labelKey: 'nav.forms' },
  { to: '/firms', labelKey: 'nav.firms', mod: 'firms' },
  { to: '/settings', labelKey: 'nav.settings' },
];

export default function Layout() {
  const { user, tenant, firms, activeFirm, selectedFirmId, isAllFirms, branchId, setFirmId, setBranchId, logout, hasPerm, hasFeature, isNonGst, toggleNonGstMode } = useErpAuth();
  const { t, currencyMeta } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        toggleNonGstMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleNonGstMode]);

  return (
    <div className="sb-app flex min-h-screen">
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}
      <aside
        className={`sb-sidebar fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-white/10 transition-transform duration-200 print:hidden lg:static lg:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="truncate text-lg font-bold">{tenant?.businessName || 'SCOTBRIDGE'}</div>
            <div className="text-xs opacity-60">{tenant?.industryName} ERP</div>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="rounded p-1 text-sm opacity-70 hover:bg-white/10 lg:hidden"
          >
            ✕
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.filter((n) => (!n.mod || hasPerm(n.mod, 'view')) && (!n.pkg || !tenant?.enabledModules?.length || tenant.enabledModules.includes(n.pkg)) && (!n.feature || hasFeature(n.feature))).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? 'bg-blue-600 text-white' : 'opacity-80 hover:bg-white/10 hover:opacity-100'
                }`
              }
            >
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4 text-xs">
          <div className="truncate font-medium">{user?.name}</div>
          <div className="truncate opacity-60">{user?.email}</div>
          <button onClick={logout} className="mt-3 w-full rounded bg-white/10 px-3 py-1.5 text-left text-xs hover:bg-white/20">
            {t('common.signOut')}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {user?.impersonatedBy && (
          <div className="bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white print:hidden sm:px-6">
            Audited Super Admin Support Session active — all actions are logged.
          </div>
        )}
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b bg-white px-3 py-2 print:hidden sm:px-6">
          <div className="flex flex-wrap items-center gap-2 text-sm sm:gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center justify-center rounded border px-2.5 py-1 text-sm font-semibold lg:hidden"
            >
              ☰
            </button>
            <label className="hidden text-xs text-slate-500 sm:inline">{t('common.firm')}:</label>
            <select value={selectedFirmId} onChange={(e) => setFirmId(e.target.value)} className="max-w-[140px] rounded border px-2 py-1 text-xs font-medium sm:max-w-none sm:px-2.5">
              {firms.length > 0 && <option value="ALL">{t('common.allFirms')}</option>}
              {firms.length === 0 && <option value="">No Firm Created</option>}
              {firms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            {!isAllFirms && activeFirm?.branches?.length > 0 && (
              <>
                <label className="hidden text-xs text-slate-500 sm:inline">{t('common.branch')}:</label>
                <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="max-w-[130px] rounded border px-2 py-1 text-xs font-medium sm:max-w-none sm:px-2.5">
                  {activeFirm.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded border px-2 py-0.5 text-[10px] font-semibold">{currencyMeta.code} ({currencyMeta.symbol.trim()})</span>
            {isNonGst && (
              <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-white">NON-GST</span>
            )}
            <span className="hidden sm:inline">{tenant?.industry}</span>
          </div>
        </header>
        <main className="flex-1 p-3 sm:p-6 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
