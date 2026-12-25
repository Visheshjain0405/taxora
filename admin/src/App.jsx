import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TaxoraProvider } from './context/TaxoraContext';
import {
  ProtectedRoute,
  ClientProtectedRoute,
  GuestRoute,
} from './components/auth/ProtectedRoute';
import { AdminLayout } from './components/layout/AdminLayout';
import { ClientPortalLayout } from './components/layout/ClientPortalLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { SetupPage } from './pages/auth/SetupPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { AdminActivatePage } from './pages/auth/AdminActivatePage';
import { ClientLoginPage } from './pages/client-portal/ClientLoginPage';
import { AcceptInvitationPage } from './pages/client-portal/AcceptInvitationPage';
import { ClientPortalHomePage } from './pages/client-portal/ClientPortalHomePage';
import { ClientDocumentsPage } from './pages/client-portal/ClientDocumentsPage';
import { ClientDocumentRequestsPage } from './pages/client-portal/ClientDocumentRequestsPage';
import { ClientNotificationsPage } from './pages/client-portal/ClientNotificationsPage';
import { ClientProfilePage } from './pages/client-portal/ClientProfilePage';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientDetailsPage } from './pages/ClientDetailsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { BulkDocumentUploadPage } from './pages/BulkDocumentUploadPage';
import { AiBatchReviewPage } from './pages/AiBatchReviewPage';
import { DocumentDetailsPage } from './pages/DocumentDetailsPage';
import { DocumentRequestsPage } from './pages/DocumentRequestsPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <TaxoraProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
            <Route path="/admin/activate/:token" element={<AdminActivatePage />} />

            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="/client/login" element={<ClientLoginPage />} />
              <Route path="/client/activate/:token" element={<AcceptInvitationPage />} />
            </Route>

            <Route element={<ClientProtectedRoute />}>
              <Route element={<ClientPortalLayout />}>
                <Route path="/client/portal" element={<ClientPortalHomePage />} />
                <Route path="/client/documents" element={<ClientDocumentsPage />} />
                <Route path="/client/document-requests" element={<ClientDocumentRequestsPage />} />
                <Route path="/client/notifications" element={<ClientNotificationsPage />} />
                <Route path="/client/profile" element={<ClientProfilePage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<AdminLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/clients" element={<ClientsPage />} />
                <Route path="/clients/:id" element={<ClientDetailsPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/documents/bulk-upload" element={<BulkDocumentUploadPage />} />
                <Route path="/documents/bulk-upload/:batchId/ai-review" element={<AiBatchReviewPage />} />
                <Route path="/documents/:id" element={<DocumentDetailsPage />} />
                <Route path="/admin/document-requests" element={<DocumentRequestsPage />} />
                <Route path="/document-requests" element={<DocumentRequestsPage />} />
                <Route path="/activity-logs" element={<ActivityLogsPage />} />
                <Route path="/feedback" element={<FeedbackPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/admin/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </TaxoraProvider>
    </AuthProvider>
  );
}
