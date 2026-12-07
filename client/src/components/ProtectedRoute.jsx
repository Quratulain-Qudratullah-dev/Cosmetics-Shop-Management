import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore.js';

export function ProtectedRoute({ allowedRoles }) {
  const { user, token, isBootstrapping } = useAuthStore();

  if (isBootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="h-9 w-9 mx-auto rounded-full border-4 border-pink-600 border-t-transparent animate-spin" />
          <p className="mt-3 text-sm text-slate-600">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Redirect unauthorized role to their safe home route
    return <Navigate to={user.role === 'admin' ? '/' : '/pos'} replace />;
  }

  return <Outlet />;
}
