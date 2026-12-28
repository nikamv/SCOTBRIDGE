import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useErpAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { LocaleProvider } from './context/LocaleContext.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PosPage from './pages/PosPage.jsx';
import SalesPage from './pages/SalesPage.jsx';
import PurchasesPage from './pages/PurchasesPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import BarcodeLabelsPage from './pages/BarcodeLabelsPage.jsx';
import CategoriesBrandsPage from './pages/CategoriesBrandsPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import PartiesPage from './pages/PartiesPage.jsx';
import AccountingPage from './pages/AccountingPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import IndustryPage from './pages/IndustryPage.jsx';
import CommunicationPage from './pages/CommunicationPage.jsx';
import FirmsPage from './pages/FirmsPage.jsx';
import StaffPage from './pages/StaffPage.jsx';
import InvoiceDesignerPage from './pages/InvoiceDesignerPage.jsx';
import FormBuilderPage from './pages/FormBuilderPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

function Protected({ children }) {
  const { user, loading } = useErpAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading ERP...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <LocaleProvider>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<Protected><Layout /></Protected>}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/pos" element={<PosPage />} />
                <Route path="/sales" element={<SalesPage />} />
                <Route path="/purchases" element={<PurchasesPage />} />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/barcode-labels" element={<BarcodeLabelsPage />} />
                <Route path="/categories-brands" element={<CategoriesBrandsPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/customers" element={<PartiesPage mode="customers" />} />
                <Route path="/suppliers" element={<PartiesPage mode="suppliers" />} />
                <Route path="/accounting" element={<AccountingPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/industry" element={<IndustryPage />} />
                <Route path="/communication" element={<CommunicationPage />} />
                <Route path="/firms" element={<FirmsPage />} />
                <Route path="/staff" element={<StaffPage />} />
                <Route path="/invoice-designer" element={<InvoiceDesignerPage />} />
                <Route path="/forms" element={<FormBuilderPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}
