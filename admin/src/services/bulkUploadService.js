import { apiClient } from './apiClient';

export const bulkUploadService = {
  async validateItems(items) {
    return apiClient.post('/documents/bulk/validate', { items });
  },

  async createBatch(items) {
    return apiClient.post('/documents/bulk', { items });
  },

  async getBatchStatus(batchId) {
    return apiClient.get(`/documents/bulk/${encodeURIComponent(batchId)}`);
  },

  async uploadBatchItem(batchId, itemKey, file, { onProgress, signal } = {}) {
    const formData = new FormData();
    formData.append('itemKey', itemKey);
    formData.append('file', file);

    return apiClient.post(
      `/documents/bulk/${encodeURIComponent(batchId)}/upload`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 120000,
        signal,
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      }
    );
  },

  async retryFailed(batchId, itemKeys = null) {
    return apiClient.post(`/documents/bulk/${encodeURIComponent(batchId)}/retry`, {
      itemKeys,
    });
  },

  async cancelBatch(batchId) {
    return apiClient.post(`/documents/bulk/${encodeURIComponent(batchId)}/cancel`);
  },
};
