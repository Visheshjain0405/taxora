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

  async clientLogin({ email, password }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/client/login', { email, password });
  },

  async getClientInvitation(token) {
    return apiClient.get(`/client-invitations/${encodeURIComponent(token)}`);
  },

  async acceptClientInvitation({ token, password, confirmPassword }) {
    await this.ensureCsrfToken();
    return apiClient.post('/client-invitations/accept', {
      token,
      password,
      confirmPassword,
    });
  },

  async logout() {
    return apiClient.post('/auth/logout');
  },

  async getMe() {
    return apiClient.get('/auth/me');
  },
};
