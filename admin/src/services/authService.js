import { apiClient } from './apiClient';

export const authService = {
  async ensureCsrfToken() {
    return apiClient.get('/auth/csrf-token');
  },

  async getSetupStatus() {
    return apiClient.get('/auth/setup-status');
  },

  async setupAdmin({ name, email, password }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/setup', { name, email, password });
  },

  async login({ email, password }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/login', { email, password });
  },

  async logout() {
    return apiClient.post('/auth/logout');
  },

  async getMe() {
    return apiClient.get('/auth/me');
  },
};
