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

  async getAdminInvitation(token) {
    return apiClient.get(`/auth/admin-invitations/${encodeURIComponent(token)}`);
  },

  async acceptAdminInvitation({ token, password, confirmPassword }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/admin-invitations/accept', {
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

  async forgotPassword(email) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/forgot-password', { email });
  },

  async validateResetToken(token) {
    return apiClient.get(`/auth/reset-password/${encodeURIComponent(token)}/validate`);
  },

  async resetPassword({ token, newPassword }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/reset-password', { token, newPassword });
  },

  async changePassword({ currentPassword, newPassword }) {
    await this.ensureCsrfToken();
    return apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },
};
