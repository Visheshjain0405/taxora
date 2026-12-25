import { apiClient } from './apiClient';

export const aiProcessingService = {
  async analyzeFile(itemKey, file, { batchTag = 'PRE_UPLOAD_DRAFT', signal } = {}) {
    const formData = new FormData();
    formData.append('itemKey', itemKey);
    formData.append('batchTag', batchTag);
    formData.append('file', file);

    return apiClient.post('/ai-processing/analyze-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
      signal,
    });
  },

  async getBatchSummary(batchId) {
    return apiClient.get(`/ai-processing/batches/${encodeURIComponent(batchId)}`);
  },

  async startBatchProcessing(batchId) {
    return apiClient.post(`/ai-processing/batches/${encodeURIComponent(batchId)}/start`);
  },

  async getJobStatus(jobId) {
    return apiClient.get(`/ai-processing/jobs/${encodeURIComponent(jobId)}`);
  },

  async cancelJob(jobId) {
    return apiClient.post(`/ai-processing/jobs/${encodeURIComponent(jobId)}/cancel`);
  },

  async retryDocument(documentId) {
    return apiClient.post(`/ai-processing/documents/${encodeURIComponent(documentId)}/retry`);
  },

  async reprocessDocument(documentId) {
    return apiClient.post(`/ai-processing/documents/${encodeURIComponent(documentId)}/reprocess`);
  },

  async reviewDocument(documentId, payload) {
    return apiClient.patch(
      `/ai-processing/documents/${encodeURIComponent(documentId)}/review`,
      payload
    );
  },

  async approveBatchResults(batchId, documentIds = null) {
    return apiClient.post(`/ai-processing/batches/${encodeURIComponent(batchId)}/approve`, {
      documentIds,
    });
  },
};
