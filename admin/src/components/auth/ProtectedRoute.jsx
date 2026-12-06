import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../BrandLogo';

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <BrandLogo showTagline />
      <div className="mt-6 flex items-center gap-2.5 text-sm font-medium text-slate-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        Verifying secure session...
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { isAuthenticated, user, loading, setupRequired } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    if (setupRequired) {
      return <Navigate to="/setup" replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.role === 'CLIENT') {
    return <Navigate to="/client/portal" replace />;
  }

  if (user?.status && user.status !== 'ACTIVE') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

export function ClientProtectedRoute() {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/client/login" state={{ from: location }} replace />;
  }

  if (user?.role !== 'CLIENT') {
    return <Navigate to="/" replace />;
  }

  if (user?.status !== 'ACTIVE' || user?.accountStatus !== 'ACTIVE') {
    return <Navigate to="/client/login" replace />;
  }

  return <Outlet />;
}

export function GuestRoute() {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to={user?.role === 'CLIENT' ? '/client/portal' : '/'} replace />;
  }

  return <Outlet />;
}
