import { apiClient, clearCsrfMemory } from './apiClient';

export const superAdminAuthService = {
  async ensureCsrfToken() {
    return apiClient.get('/super-admin/auth/csrf');
  },

  async login({ email, password }) {
    await this.ensureCsrfToken();
    return apiClient.post('/super-admin/auth/login', { email, password });
  },

  async getMe() {
    return apiClient.get('/super-admin/auth/me');
  },

  async logout() {
    try {
      await this.ensureCsrfToken();
      return await apiClient.post('/super-admin/auth/logout');
    } finally {
      clearCsrfMemory();
    }
  },

  async getDashboardOverview() {
    return apiClient.get('/super-admin/dashboard/overview');
  },
};
