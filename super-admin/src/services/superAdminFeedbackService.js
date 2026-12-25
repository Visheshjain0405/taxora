import { apiClient } from './apiClient';

export const superAdminFeedbackService = {
  async getOverview() {
    return apiClient.get('/super-admin/feedback/overview');
  },

  async listFeedback({
    page = 1,
    limit = 10,
    search = '',
    status = 'ALL',
    category = 'ALL',
    priority = 'ALL',
    firmId = 'ALL',
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = {}) {
    const params = { page, limit, sortBy, sortOrder };
    if (search && search.trim()) params.search = search.trim();
    if (status && status !== 'ALL') params.status = status;
    if (category && category !== 'ALL') params.category = category;
    if (priority && priority !== 'ALL') params.priority = priority;
    if (firmId && firmId !== 'ALL') params.firmId = firmId;
    return apiClient.get('/super-admin/feedback', { params });
  },

  async getFeedbackById(id) {
    return apiClient.get(`/super-admin/feedback/${id}`);
  },

  async updateFeedback(id, payload) {
    return apiClient.patch(`/super-admin/feedback/${id}`, payload);
  },
};

