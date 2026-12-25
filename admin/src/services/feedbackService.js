import { apiClient } from './apiClient';

export const feedbackService = {
  async listFeedback({ page = 1, limit = 10, search = '', status = 'ALL', category = 'ALL' } = {}) {
    const params = { page, limit };
    if (search && search.trim()) params.search = search.trim();
    if (status && status !== 'ALL') params.status = status;
    if (category && category !== 'ALL') params.category = category;
    return apiClient.get('/feedback', { params });
  },

  async createFeedback(payload) {
    return apiClient.post('/feedback', payload);
  },

  async getFeedbackById(id) {
    return apiClient.get(`/feedback/${id}`);
  },
};

