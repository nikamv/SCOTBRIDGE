import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import CustomerDirectoryPage from './pages/CustomerDirectoryPage.jsx';
import CustomerDetailPage from './pages/CustomerDetailPage.jsx';
import LeadsPage from './pages/LeadsPage.jsx';
import WebsiteCmsPage from './pages/WebsiteCmsPage.jsx';
import IndustriesPage from './pages/IndustriesPage.jsx';
import PackagesPage from './pages/PackagesPage.jsx';
import DatabasesPage from './pages/DatabasesPage.jsx';
import DomainsPage from './pages/DomainsPage.jsx';
import StaffPage from './pages/StaffPage.jsx';
import SupportPage from './pages/SupportPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import AuditLogsPage from './pages/AuditLogsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

const FALLBACK_ROUTES = [
  ['tenants.view', '/customers'],
  ['directory.view', '/customer-directory'],
  ['leads.view', '/leads'],
  ['support.view', '/support'],
  ['website.view', '/website'],
  ['industries.view', '/industries'],
  ['features.manage', '/packages'],
  ['staff.view', '/staff'],
  ['reports.view', '/reports'],
  ['settings.view', '/settings'],
];

function HomeEntry() {
  const { hasPerm } = useAuth();
  if (hasPerm('dashboard.view')) return <DashboardPage />;
  const first = FALLBACK_ROUTES.find(([perm]) => hasPerm(perm));
  if (first) return <Navigate to={first[1]} replace />;
  return <div className="rounded-xl border bg-white p-6 text-sm text-slate-500">No modules assigned to your account yet.</div>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <Protected>
                <Layout />
              </Protected>
            }
          >
            <Route path="/" element={<HomeEntry />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/customer-directory" element={<CustomerDirectoryPage />} />
            <Route path="/customers/:id" element={<CustomerDetailPage />} />
            <Route path="/leads" element={<LeadsPage />} />
            <Route path="/website" element={<WebsiteCmsPage />} />
            <Route path="/industries" element={<IndustriesPage />} />
            <Route path="/packages" element={<PackagesPage />} />
            <Route path="/databases" element={<DatabasesPage />} />
            <Route path="/domains" element={<DomainsPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
