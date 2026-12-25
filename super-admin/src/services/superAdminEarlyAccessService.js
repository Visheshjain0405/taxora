import { apiClient } from './apiClient';

export const superAdminEarlyAccessService = {
  async getOverview() {
    return apiClient.get('/super-admin/early-access/overview');
  },

  async listEnquiries({
    page = 1,
    limit = 10,
    search = '',
    status = 'ALL',
    startDate = '',
    endDate = '',
    sortOrder = 'desc',
  } = {}) {
    const params = { page, limit, sortOrder };
    if (search && search.trim()) params.search = search.trim();
    if (status && status !== 'ALL') params.status = status;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    return apiClient.get('/super-admin/early-access', { params });
  },

  async getEnquiryById(id) {
    return apiClient.get(`/super-admin/early-access/${id}`);
  },

  async updateEnquiry(id, payload) {
    return apiClient.patch(`/super-admin/early-access/${id}`, payload);
  },
};
