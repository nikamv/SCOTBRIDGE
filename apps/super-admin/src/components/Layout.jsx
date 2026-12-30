import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', perm: 'dashboard.view' },
  { to: '/customers', label: 'Customers (Full)', perm: 'tenants.view' },
  { to: '/customer-directory', label: 'Our Customers', perm: 'directory.view' },
  { to: '/leads', label: 'Leads & Inquiries', perm: 'leads.view' },
  { to: '/industries', label: 'Industries & Features', perm: 'industries.view' },
  { to: '/packages', label: 'Packages & Quotations', perm: 'features.manage' },
  { to: '/databases', label: 'Databases & Migrations', perm: 'databases.view' },
  { to: '/domains', label: 'Domains', perm: 'domains.view' },
  { to: '/staff', label: 'Admins & Roles', perm: 'staff.view' },
  { to: '/support', label: 'Support Tickets', perm: 'support.view' },
  { to: '/website', label: 'Website & Footer CMS', perm: 'website.view' },
  { to: '/reports', label: 'Reports', perm: 'reports.view' },
  { to: '/audit-logs', label: 'Audit Logs', perm: 'audit.view' },
  { to: '/settings', label: 'System Settings', perm: 'settings.view' },
];

export default function Layout() {
  const { user, logout, hasPerm } = useAuth();
  const loc = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)));

  return (
    <div className="sb-app flex min-h-screen">
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}
      <aside
        className={`sb-sidebar fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-white/10 transition-transform duration-200 lg:static lg:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="text-lg font-bold tracking-wide">SCOTBRIDGE</div>
            <div className="text-xs opacity-60">Super Admin Console</div>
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
          {NAV.filter((n) => hasPerm(n.perm)).map((item) => (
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
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4 text-xs">
          <div className="truncate font-medium">{user?.name}</div>
          <div className="truncate opacity-60">{user?.email}</div>
          <button
            onClick={logout}
            className="mt-3 w-full rounded bg-white/10 px-3 py-1.5 text-left text-xs font-medium hover:bg-white/20"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b bg-white px-3 py-2 sm:px-6">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center justify-center rounded border px-2.5 py-1 text-sm font-semibold lg:hidden"
            >
              ☰
            </button>
            <span className="hidden sm:inline">Super Admin</span>
            <span className="hidden sm:inline mx-1">/</span>
            <span className="font-medium text-slate-900">{current?.label || 'Detail'}</span>
          </div>
          <div className="text-xs text-slate-500">Platform v0.2</div>
        </header>
        <main className="flex-1 p-3 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
