import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  Clock,
  DollarSign,
  Package,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { formatPKR } from '../utils/currency.js';

export function HomePage() {
  const { user } = useAuthStore();
  const { settings } = useSettingsStore();
  const sym = settings.currencySymbol || 'Rs.';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/reports/dashboard');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load live dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const today = data?.today || {};
  const balances = data?.balances || { cashInDrawer: 0, totalOnlineBalance: 0, accounts: [], totalSupplierPayables: 0 };
  const alerts = data?.alerts || { lowStockCount: 0, slowMovingCount: 0, expiringSoonCount: 0 };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {settings.shopName} — Owner Live Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Signed in as {user?.name} &middot; Today&apos;s Sales, COGS, Profit &amp; Live Balances
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data?.openShift ? (
            <Link
              to="/accounts"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200"
            >
              <Clock className="h-3.5 w-3.5" />
              Shift Open ({formatPKR(data.openShift.openingCash, sym)})
            </Link>
          ) : (
            <Link
              to="/accounts"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200"
            >
              <Clock className="h-3.5 w-3.5" />
              No Open Shift
            </Link>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Live Daily Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Today&apos;s Net Sales</span>
            <ShoppingCart className="h-4 w-4 text-pink-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">
            {formatPKR(today.netSales, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Cash: {formatPKR(today.cashSales, sym)} &middot; Online: {formatPKR(today.onlineSales, sym)}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Today&apos;s COGS</span>
            <Package className="h-4 w-4 text-slate-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1.5">
            {formatPKR(today.cogs, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            From snapshot purchase rates ({today.billCount || 0} bills)
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Today&apos;s Gross Profit</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5">
            {formatPKR(today.grossProfit, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Net Sales minus COGS</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            <span>Today&apos;s Expenses</span>
            <Receipt className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-rose-600 mt-1.5">
            {formatPKR(today.totalExpenses, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Daily: {formatPKR(today.variableExpenses, sym)} &middot; Fixed: {formatPKR(today.fixedExpenses, sym)}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-pink-200 bg-pink-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-pink-700">
            <span>Today&apos;s Net Profit</span>
            <DollarSign className="h-4 w-4 text-pink-600" />
          </div>
          <p
            className={`text-2xl font-bold mt-1.5 ${
              Number(today.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatPKR(today.netProfit, sym)}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">Gross Profit minus Expenses</p>
        </div>
      </div>

      {/* Live Cash, Online Accounts & Supplier Payables */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
              <Wallet className="h-4 w-4 text-pink-600" />
              Live Cash Drawer &amp; Online Account Balances
            </h2>
            <Link to="/accounts" className="text-xs font-semibold text-pink-600 hover:underline">
              Manage Accounts &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {balances.accounts.map((acc) => (
              <div
                key={acc._id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <p className="text-[11px] font-semibold uppercase text-slate-500 truncate">
                  {acc.name}
                </p>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {formatPKR(acc.currentBalance, sym)}
                </p>
                <p className="text-[10px] text-slate-400 uppercase">{acc.type}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <BookOpen className="h-4 w-4 text-rose-600" />
                Total Supplier Payables
              </h2>
              <Link to="/suppliers" className="text-xs font-semibold text-pink-600 hover:underline">
                Khata &rarr;
              </Link>
            </div>
            <p className="text-3xl font-bold text-rose-600 mt-3">
              {formatPKR(balances.totalSupplierPayables, sym)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Remaining wholesaler credit (Udhaar) across all suppliers
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
            <Link to="/products" className="p-2 rounded-lg bg-amber-50 hover:bg-amber-100">
              <AlertTriangle className="h-4 w-4 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-amber-800 mt-0.5">{alerts.lowStockCount}</p>
              <p className="text-[10px] text-amber-700">Low Stock</p>
            </Link>
            <Link to="/products" className="p-2 rounded-lg bg-sky-50 hover:bg-sky-100">
              <TrendingDown className="h-4 w-4 text-sky-600 mx-auto" />
              <p className="text-sm font-bold text-sky-800 mt-0.5">{alerts.slowMovingCount}</p>
              <p className="text-[10px] text-sky-700">Slow (30d)</p>
            </Link>
            <Link to="/products" className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100">
              <CalendarClock className="h-4 w-4 text-rose-600 mx-auto" />
              <p className="text-sm font-bold text-rose-800 mt-0.5">{alerts.expiringSoonCount}</p>
              <p className="text-[10px] text-rose-700">Expiring</p>
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Module Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          to="/pos"
          className="bg-white rounded-xl border border-slate-200 p-4 hover:border-pink-300 flex items-center gap-3"
        >
          <ShoppingCart className="h-5 w-5 text-pink-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Open POS</p>
            <p className="text-[11px] text-slate-500">New sale &amp; receipt</p>
          </div>
        </Link>
        <Link
          to="/reports"
          className="bg-white rounded-xl border border-slate-200 p-4 hover:border-pink-300 flex items-center gap-3"
        >
          <BarChart3 className="h-5 w-5 text-pink-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Full Reports</p>
            <p className="text-[11px] text-slate-500">P&amp;L, PDF &amp; CSV</p>
          </div>
        </Link>
        <Link
          to="/returns"
          className="bg-white rounded-xl border border-slate-200 p-4 hover:border-pink-300 flex items-center gap-3"
        >
          <RotateCcw className="h-5 w-5 text-pink-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Returns</p>
            <p className="text-[11px] text-slate-500">Refunds &amp; exchanges</p>
          </div>
        </Link>
        <Link
          to="/expenses"
          className="bg-white rounded-xl border border-slate-200 p-4 hover:border-pink-300 flex items-center gap-3"
        >
          <Receipt className="h-5 w-5 text-pink-600 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Expenses</p>
            <p className="text-[11px] text-slate-500">Daily &amp; fixed bills</p>
          </div>
        </Link>
      </div>
    </div>
  );
}
