import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore.js';
import { useSettingsStore } from '../store/useSettingsStore.js';
import { flushSyncQueue, getPendingSyncCount } from '../offline/syncService.js';

const ADMIN_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/pos', label: 'POS Billing', icon: ShoppingCart },
  { to: '/sales', label: 'Bills & Invoices', icon: FileText },
  { to: '/products', label: 'Inventory & Alerts', icon: Package },
  { to: '/returns', label: 'Returns & Exchanges', icon: RotateCcw },
  { to: '/suppliers', label: 'Suppliers (Khata)', icon: BookOpen },
  { to: '/accounts', label: 'Ledger & Accounts', icon: Wallet },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/reports', label: 'Reports & P&L', icon: BarChart3 },
  { to: '/users', label: 'Employees', icon: Users },
  { to: '/settings', label: 'Shop Settings', icon: Settings },
];

const EMPLOYEE_NAV = [
  { to: '/pos', label: 'POS Billing', icon: ShoppingCart },
  { to: '/sales', label: 'Recent Bills', icon: FileText },
  { to: '/products', label: 'Low-Stock Restock', icon: Package },
  { to: '/returns', label: 'Returns & Exchanges', icon: RotateCcw },
  { to: '/expenses', label: 'Daily Petty Expense', icon: Receipt },
  { to: '/shifts', label: 'Shift Cash Entry', icon: Wallet },
];

export function AppLayout() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { settings } = useSettingsStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);

  useEffect(() => {
    const refreshPending = async () => {
      try {
        setPendingSync(await getPendingSyncCount());
      } catch {
        // Ignore
      }
    };
    refreshPending();
    window.addEventListener('sync:queue-updated', refreshPending);
    return () => window.removeEventListener('sync:queue-updated', refreshPending);
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const navItems = user?.role === 'admin' ? ADMIN_NAV : EMPLOYEE_NAV;
  const mobileBottomNav =
    user?.role === 'admin'
      ? [
          { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
          { to: '/pos', label: 'POS', icon: ShoppingCart },
          { to: '/products', label: 'Stock', icon: Package },
          { to: '/accounts', label: 'Ledger', icon: Wallet },
        ]
      : [
          { to: '/pos', label: 'POS', icon: ShoppingCart },
          { to: '/sales', label: 'Bills', icon: FileText },
          { to: '/products', label: 'Stock', icon: Package },
          { to: '/returns', label: 'Returns', icon: RotateCcw },
        ];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transform transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.shopName}
                className="h-9 w-9 rounded-lg object-contain border border-slate-200 bg-white shrink-0"
              />
            ) : (
              <div className="h-9 w-9 rounded-lg bg-pink-600 text-white flex items-center justify-center shrink-0">
                <Store className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">{settings.shopName}</p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-pink-600">
                {user?.role === 'admin' ? 'Owner Portal' : 'Cashier POS'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-pink-50 text-pink-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 mb-2">
            <p className="text-sm font-semibold text-slate-800 truncate">{user?.name}</p>
            <p className="text-xs text-slate-500 truncate">
              @{user?.username} &middot; {user?.role}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {!isOnline && (
          <div className="bg-amber-500 text-white text-xs sm:text-sm font-semibold px-4 py-1.5 flex items-center justify-center gap-2 no-print">
            <WifiOff className="h-4 w-4" />
            <span>Offline Mode - Saving Locally</span>
          </div>
        )}

        <header className="h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 truncate lg:hidden">
              {settings.shopName}
            </span>
            <span className="text-sm font-medium text-slate-500 hidden lg:inline">
              Currency: <strong className="text-slate-800">{settings.currencyCode} ({settings.currencySymbol})</strong>
              {' '}&middot;{' '}
              Printer: <strong className="text-slate-800">{settings.printerWidth}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {pendingSync > 0 && (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => flushSyncQueue()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-pink-50 text-pink-700 border border-pink-200 cursor-pointer disabled:opacity-60"
              >
                {pendingSync} Pending {isOnline ? '· Sync' : ''}
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden xs:inline">{isOnline ? 'Online' : 'Offline'}</span>
            </span>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 pb-24 lg:pb-6 overflow-y-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-1 py-1.5 grid grid-cols-5 gap-1 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] no-print"
        >
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-pink-700 bg-pink-50' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
