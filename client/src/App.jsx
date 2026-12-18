import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { PwaInstallToast } from './components/PwaInstallToast.jsx';
import { AccountsShiftsPage } from './pages/AccountsShiftsPage.jsx';
import { ExpensesPage } from './pages/ExpensesPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { PosPage } from './pages/PosPage.jsx';
import { ProductsPage } from './pages/ProductsPage.jsx';
import { ReportsPage } from './pages/ReportsPage.jsx';
import { ReturnsPage } from './pages/ReturnsPage.jsx';
import { SalesHistoryPage } from './pages/SalesHistoryPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { ShiftEntryPage } from './pages/ShiftEntryPage.jsx';
import { SuppliersPage } from './pages/SuppliersPage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { useAuthStore } from './store/useAuthStore.js';
import { useSettingsStore } from './store/useSettingsStore.js';
import { flushSyncQueue, syncLocalCatalogCache } from './offline/syncService.js';

export default function App() {
  const { user, token, bootstrapAuth, logout } = useAuthStore();
  const { fetchSettings } = useSettingsStore();

  useEffect(() => {
    bootstrapAuth();
  }, [bootstrapAuth]);

  useEffect(() => {
    if (token && user) {
      fetchSettings();
      syncLocalCatalogCache();
      flushSyncQueue();
    }
  }, [token, user, fetchSettings]);

  useEffect(() => {
    const handleOnline = () => {
      if (token && user) {
        flushSyncQueue();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [token, user]);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [logout]);

  return (
    <BrowserRouter>
      <PwaInstallToast />
      <Routes>
        <Route
          path="/login"
          element={
            user && token ? (
              <Navigate to={user.role === 'admin' ? '/' : '/pos'} replace />
            ) : (
              <LoginPage />
            )
          }
        />

        {/* Authenticated routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            {/* Shared / Role-filtered operational routes */}
            <Route path="/pos" element={<PosPage />} />
            <Route path="/sales" element={<SalesHistoryPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/returns" element={<ReturnsPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/shifts" element={<ShiftEntryPage />} />

            {/* Strictly Admin-only routes */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/suppliers" element={<SuppliersPage />} />
              <Route path="/accounts" element={<AccountsShiftsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
