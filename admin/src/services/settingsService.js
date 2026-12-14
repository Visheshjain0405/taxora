import { apiClient } from './apiClient';

export const settingsService = {
  async getEmailStatus() {
    return apiClient.get('/settings/email-status');
  },

  async getNotificationPreferences() {
    return apiClient.get('/settings/notifications');
  },

  async updateNotificationPreferences(preferences) {
    return apiClient.patch('/settings/notifications', { preferences });
  },

  async getNotificationDeliveries(limit = 20) {
    return apiClient.get('/settings/notification-deliveries', { params: { limit } });
  },

  async getFirmProfile() {
    return apiClient.get('/settings/firm-profile');
  },

  async updateFirmProfile(firmProfile) {
    return apiClient.patch('/settings/firm-profile', { firmProfile });
  },

  async getAccountProfile() {
    return apiClient.get('/settings/account');
  },

  async updateAccountProfile(payload) {
    return apiClient.patch('/settings/account', payload);
  },

  async getStorageStatus() {
    return apiClient.get('/settings/storage-status');
  },

  async getReminderPreferences() {
    return apiClient.get('/settings/reminders');
  },

  async updateReminderPreferences(reminderPreferences) {
    return apiClient.patch('/settings/reminders', { reminderPreferences });
  },
};
