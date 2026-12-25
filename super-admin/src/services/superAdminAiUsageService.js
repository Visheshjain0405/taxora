import { apiClient } from './apiClient';

export const superAdminAiUsageService = {
  async getOverview(params = {}) {
    return apiClient.get('/super-admin/ai-usage/overview', { params });
  },

  async getFirms(params = {}) {
    return apiClient.get('/super-admin/ai-usage/firms', { params });
  },

  async getTrends(params = {}) {
    return apiClient.get('/super-admin/ai-usage/trends', { params });
  },

  async getRecords(params = {}) {
    return apiClient.get('/super-admin/ai-usage/records', { params });
  },

  async getConfig() {
    return apiClient.get('/super-admin/ai-usage/config');
  },

  async updateConfig(payload) {
    return apiClient.patch('/super-admin/ai-usage/config', payload);
  },
};
