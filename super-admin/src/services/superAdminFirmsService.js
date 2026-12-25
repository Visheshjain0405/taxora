import { apiClient } from './apiClient';

export const superAdminFirmsService = {
  async listFirms({ page = 1, limit = 10, search = '', status = 'ALL', sort = 'desc' } = {}) {
    const params = { page, limit, sort };
    if (search && search.trim()) params.search = search.trim();
    if (status && status !== 'ALL') params.status = status;
    return apiClient.get('/super-admin/firms', { params });
  },

  async createFirm(payload) {
    return apiClient.post('/super-admin/firms', payload);
  },

  async getFirmDetails(firmId) {
    return apiClient.get(`/super-admin/firms/${firmId}`);
  },

  async updateFirm(firmId, payload) {
    return apiClient.patch(`/super-admin/firms/${firmId}`, payload);
  },

  async updateFirmStatus(firmId, { status, reason = '' }) {
    return apiClient.patch(`/super-admin/firms/${firmId}/status`, { status, reason });
  },

  async getFirmUsage(firmId) {
    return apiClient.get(`/super-admin/firms/${firmId}/usage`);
  },

  async resendAdminInvite(firmId) {
    return apiClient.post(`/super-admin/firms/${firmId}/resend-invite`);
  },
};
