import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { Card, PageHeader, StatusBadge, inr } from '../components/UI.jsx';

export default function DashboardPage() {
  const { firmId, firmScopeId, isAllFirms, activeFirm } = useErpAuth();
  const { t } = useLocale();
  const dash = useQuery({
    queryKey: ['erp-dash', firmScopeId],
    queryFn: () => erpApi(`/dashboard${firmScopeId ? `?firmId=${firmScopeId}` : ''}`),
    enabled: Boolean(firmId),
  });

  if (!firmId) return <div className="text-sm text-slate-500">Select or create a firm to view dashboard.</div>;
  if (dash.isLoading) return <div className="text-sm text-slate-500">Loading dashboard...</div>;
  if (dash.error) return <div className="rounded bg-red-50 p-4 text-sm text-red-700">{dash.error.message}</div>;

  const d = dash.data;
  return (
    <div className="space-y-6">
      <PageHeader title={t('dash.title')} subtitle={isAllFirms ? t('common.allFirms') : `${t('common.firm')}: ${activeFirm?.name}`} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          title={t('dash.totalSales')}
          value={inr(d.sales)}
          sub={`${d.salesCount} invoices`}
          tooltip={`Sum of all confirmed POS & Sales invoices.\nTotal: ${inr(d.sales)} across ${d.salesCount} invoice(s).`}
        />
        <Card
          title={t('dash.totalPurchases')}
          value={inr(d.purchases)}
          sub={`${d.purchasesCount} bills`}
          tooltip={`Sum of all confirmed Purchase bills from suppliers.\nTotal: ${inr(d.purchases)} across ${d.purchasesCount} bill(s).`}
        />
        <Card
          title={t('dash.expensesNet')}
          value={inr(d.profit)}
          sub={`${t('acc.expenses')}: ${inr(d.expenses)}`}
          tooltip={`Net Profit = Sales (${inr(d.sales)}) − Cost of Sold Items − Expenses (${inr(d.expenses)}) = ${inr(d.profit)}.`}
        />
        <Card
          title={t('dash.stockValue')}
          value={inr(d.stockValue)}
          sub={`Low stock: ${d.lowStockCount}`}
          tooltip={`Value of unsold inventory on hand (Available Qty × Purchase Price).\nCurrent Stock Value: ${inr(d.stockValue)}.`}
        />
        <Card
          title={t('dash.custOut')}
          value={inr(d.customerOutstanding)}
          tooltip={`Money customers still owe you on credit/unpaid sales (Opening Balance + Sales − Collected).`}
        />
        <Card
          title={t('dash.suppOut')}
          value={inr(d.supplierOutstanding)}
          tooltip={`Money you still owe suppliers on credit/unpaid purchase bills (Opening Balance + Purchases − Paid).`}
        />
        <Card
          title={t('dash.cashBank')}
          value={inr(d.cashAndBank)}
          tooltip={`Net money in your cash drawer & bank (Opening Balance + Sales Collected − Purchases Paid − Expenses Paid).`}
        />
      </div>

      {d.paymentBreakdown?.length > 0 && (
        <div className="rounded-xl border bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">Payment Methods (Cash, UPI, Card &amp; Bank)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            {d.paymentBreakdown.map((pm) => (
              <div key={pm.method} className="rounded-lg border p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider">{pm.method}</span>
                  <span className={`font-bold ${pm.net >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{inr(pm.net)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Received (Sales)</span>
                  <span className="text-emerald-600">+{inr(pm.received)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Paid Out</span>
                  <span className="text-red-500">-{inr(pm.paid)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">{t('dash.recentSales')}</h2>
          {d.recentTransactions.length === 0 ? (
            <p className="text-sm text-slate-500">No sales recorded yet.</p>
          ) : (
            <div className="divide-y text-sm">
              {d.recentTransactions.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-mono text-xs font-semibold">{s.invoiceNo}</div>
                    <div className="text-xs text-slate-500">{s.customer} • {s.type}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{inr(s.total)}</div>
                    <StatusBadge status={s.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">{t('dash.lowStock')}</h2>
          {d.lowStock.length === 0 ? (
            <p className="text-sm text-slate-500">All products are above minimum stock levels.</p>
          ) : (
            <div className="divide-y text-sm">
              {d.lowStock.map((x) => (
                <div key={x.productId} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-medium">{x.name}</div>
                    <div className="text-xs text-slate-500">SKU: {x.sku}</div>
                  </div>
                  <div className="text-xs font-semibold text-red-600">{x.quantity} / min {x.minStock}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
