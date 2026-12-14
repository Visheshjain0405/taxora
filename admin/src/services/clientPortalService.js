import { apiClient } from './apiClient';

export const clientPortalService = {
  // Admin-side portal management
  async getPortalStatus(clientId) {
    return apiClient.get(`/clients/${clientId}/portal-status`);
  },

  async inviteClient(clientId) {
    return apiClient.post(`/clients/${clientId}/invite`);
  },

  async disablePortal(clientId) {
    return apiClient.post(`/clients/${clientId}/disable-portal`);
  },

  async enablePortal(clientId) {
    return apiClient.post(`/clients/${clientId}/enable-portal`);
  },

  // Client-facing portal endpoints
  async getDashboard() {
    return apiClient.get('/client-portal/dashboard');
  },

  async getMyDocuments({
    page = 1,
    limit = 10,
    search = '',
    category = '',
    financialYear = '',
    sort = 'newest',
  } = {}) {
    const params = { page, limit, sort };
    if (search.trim()) params.search = search.trim();
    if (category && category !== 'all') params.category = category;
    if (financialYear && financialYear !== 'all') params.financialYear = financialYear;
    return apiClient.get('/client-portal/documents', { params });
  },

  async getMyDocumentById(documentId) {
    return apiClient.get(`/client-portal/documents/${documentId}`);
  },

  async getMyDocumentPreview(documentId) {
    return apiClient.get(`/client-portal/documents/${documentId}/preview`);
  },

  async getMyDocumentDownload(documentId) {
    return apiClient.get(`/client-portal/documents/${documentId}/download`);
  },

  async getMyProfile() {
    return apiClient.get('/client-portal/profile');
  },

  async getNotifications({ page = 1, limit = 20, status = 'all', type = '' } = {}) {
    const params = { page, limit, status };
    if (type) params.type = type;
    return apiClient.get('/client-portal/notifications', { params });
  },

  async getUnreadNotificationCount() {
    return apiClient.get('/client-portal/notifications/unread-count');
  },

  async markNotificationAsRead(notificationId) {
    return apiClient.patch(`/client-portal/notifications/${notificationId}/read`);
  },

  async markAllNotificationsAsRead() {
    return apiClient.patch('/client-portal/notifications/read-all');
  },

  async getFirmInfo() {
    return apiClient.get('/client-portal/firm-info');
  },
};
