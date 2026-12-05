import { apiClient, IS_MOCK_MODE } from './apiClient';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_CATEGORIES,
  INITIAL_CLIENTS,
  INITIAL_DOCUMENTS,
  INITIAL_SETTINGS,
  MONTHLY_UPLOAD_ANALYTICS,
} from '../data/mockData';

/**
 * Mock-backed service layer structured identically to the future REST API.
 * In Phase 2, set IS_MOCK_MODE = false and point endpoints to Express/MongoDB.
 */
const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export const taxoraService = {
  async getInitialBundle() {
    if (!IS_MOCK_MODE) {
      return apiClient.get('/bootstrap');
    }
    await delay(80);
    return {
      clients: [...INITIAL_CLIENTS],
      documents: [...INITIAL_DOCUMENTS],
      categories: [...INITIAL_CATEGORIES],
      activityLogs: [...INITIAL_ACTIVITY_LOGS],
      settings: structuredClone(INITIAL_SETTINGS),
      monthlyAnalytics: [...MONTHLY_UPLOAD_ANALYTICS],
    };
  },

  async createClient(payload) {
    if (!IS_MOCK_MODE) {
      return apiClient.post('/clients', payload);
    }
    await delay(150);
    return {
      ...payload,
      id: `cl-${Date.now().toString().slice(-5)}`,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
  },

  async updateClient(id, payload) {
    if (!IS_MOCK_MODE) {
      return apiClient.put(`/clients/${id}`, payload);
    }
    await delay(120);
    return { id, ...payload };
  },

  async uploadDocument(payload, onProgress) {
    if (!IS_MOCK_MODE) {
      return apiClient.post('/documents', payload, {
        onUploadProgress: (e) => {
          if (onProgress && e.total) {
            onProgress(Math.round((e.loaded * 100) / e.total));
          }
        },
      });
    }

    // Simulate realistic upload progress for UI feedback
    for (const pct of [20, 45, 72, 92, 100]) {
      await delay(130);
      if (onProgress) onProgress(pct);
    }

    return {
      ...payload,
      id: `doc-${Date.now().toString().slice(-5)}`,
      uploadDate: new Date().toISOString(),
    };
  },

  async deleteDocument(id) {
    if (!IS_MOCK_MODE) {
      return apiClient.delete(`/documents/${id}`);
    }
    await delay(100);
    return { deleted: true, id };
  },

  async updateSettings(section, data) {
    if (!IS_MOCK_MODE) {
      return apiClient.put(`/settings/${section}`, data);
    }
    await delay(120);
    return { section, data };
  },
};
