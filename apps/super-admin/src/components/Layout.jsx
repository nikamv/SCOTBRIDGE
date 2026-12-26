import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', perm: 'dashboard.view' },
  { to: '/customers', label: 'Customers', perm: 'tenants.view' },
  { to: '/industries', label: 'Industries & Features', perm: 'industries.view' },
  { to: '/databases', label: 'Databases & Migrations', perm: 'databases.view' },
  { to: '/domains', label: 'Domains', perm: 'domains.view' },
  { to: '/staff', label: 'Staff & Roles', perm: 'staff.view' },
  { to: '/support', label: 'Support Tickets', perm: 'support.view' },
  { to: '/reports', label: 'Reports', perm: 'reports.view' },
  { to: '/audit-logs', label: 'Audit Logs', perm: 'audit.view' },
  { to: '/settings', label: 'System Settings', perm: 'settings.view' },
];

export default function Layout() {
  const { user, logout, hasPerm } = useAuth();
  const loc = useLocation();
  const current = NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)));

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-100">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="text-lg font-bold tracking-wide text-white">SCOTBRIDGE</div>
          <div className="text-xs text-slate-400">Super Admin Console</div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.filter((n) => hasPerm(n.perm)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
          <div className="truncate font-medium text-slate-200">{user?.name}</div>
          <div className="truncate">{user?.email}</div>
          <button
            onClick={logout}
            className="mt-3 w-full rounded bg-slate-800 px-3 py-1.5 text-left text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="text-sm text-slate-500">
            Super Admin <span className="mx-1">/</span>
            <span className="font-medium text-slate-900">{current?.label || 'Detail'}</span>
          </div>
          <div className="text-xs text-slate-500">Platform v0.2</div>
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
