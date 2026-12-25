import { apiClient } from './apiClient';

export const superAdminDashboardService = {
  async getOverview() {
    return apiClient.get('/super-admin/dashboard/overview');
  },

  async getFirmGrowth() {
    return apiClient.get('/super-admin/dashboard/firm-growth');
  },

  async getRevenue() {
    return apiClient.get('/super-admin/dashboard/revenue');
  },

  async getStorage() {
    return apiClient.get('/super-admin/dashboard/storage');
  },

  async getRecentFirms(params = { page: 1, limit: 5 }) {
    return apiClient.get('/super-admin/dashboard/recent-firms', { params });
  },

  async getRecentActivity(params = { page: 1, limit: 8 }) {
    return apiClient.get('/super-admin/dashboard/recent-activity', { params });
  },
};
