import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useSuperAdminAuth } from '../contexts/SuperAdminAuthContext';
import { SuperAdminLayout } from '../layouts/SuperAdminLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { FirmsPage } from '../pages/firms/FirmsPage';
import { EarlyAccessManagementPage } from '../pages/EarlyAccessManagementPage';
import { StoragePage } from '../pages/storage/StoragePage';
import { UsageAnalyticsPage } from '../pages/usage/UsageAnalyticsPage';
import { AiUsageAnalyticsPage } from '../pages/ai-usage/AiUsageAnalyticsPage';
import { FeedbackManagementPage } from '../pages/feedback/FeedbackManagementPage';
import { SupportPage } from '../pages/support/SupportPage';
import { SettingsPage } from '../pages/settings/SettingsPage';

function FullScreenAuthLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-slate-200 border-t-blue-600" />
        <p className="text-xs font-medium text-slate-500">Verifying Super Admin session...</p>
      </div>
    </div>
  );
}

function ProtectedSuperAdminRoute() {
  const { isAuthenticated, loading } = useSuperAdminAuth();
  const location = useLocation();

  if (loading) {
    return <FullScreenAuthLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

function PublicLoginRoute() {
  const { isAuthenticated, loading } = useSuperAdminAuth();

  if (loading) {
    return <FullScreenAuthLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LoginPage />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<PublicLoginRoute />} />

      <Route element={<ProtectedSuperAdminRoute />}>
        <Route element={<SuperAdminLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/firms" element={<FirmsPage />} />
          <Route path="/early-access" element={<EarlyAccessManagementPage />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="/analytics" element={<UsageAnalyticsPage />} />
          <Route path="/ai-usage" element={<AiUsageAnalyticsPage />} />
          <Route path="/usage" element={<Navigate to="/analytics" replace />} />
          <Route path="/feedback" element={<FeedbackManagementPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
