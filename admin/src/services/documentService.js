import { apiClient } from './apiClient';

export const DOCUMENT_CATEGORIES = [
  { value: 'ITR', label: 'ITR & Income Tax', color: 'blue' },
  { value: 'GST_RETURN', label: 'GST Return', color: 'indigo' },
  { value: 'AUDIT_REPORT', label: 'Audit Report', color: 'emerald' },
  { value: 'BALANCE_SHEET', label: 'Balance Sheet', color: 'amber' },
  { value: 'FORM_16', label: 'Form 16 / TDS', color: 'purple' },
  { value: 'FINANCIAL_STATEMENT', label: 'Financial Statement', color: 'cyan' },
  { value: 'TAX_NOTICE', label: 'Tax Notice', color: 'rose' },
  { value: 'OTHER', label: 'Other', color: 'slate' },
];

export function getCategoryMeta(category) {
  return (
    DOCUMENT_CATEGORIES.find((c) => c.value === category) || {
      value: category,
      label: category || 'Other',
      color: 'slate',
    }
  );
}

export const documentService = {
  async getDocuments({
    page = 1,
    limit = 8,
    search = '',
    clientId = '',
    category = '',
    financialYear = '',
    assessmentYear = '',
    status = 'ACTIVE',
  } = {}) {
    const params = { page, limit, status };
    if (search.trim()) params.search = search.trim();
    if (clientId && clientId !== 'all') params.clientId = clientId;
    if (category && category !== 'all') params.category = category;
    if (financialYear && financialYear !== 'all') params.financialYear = financialYear;
    if (assessmentYear && assessmentYear !== 'all') params.assessmentYear = assessmentYear;

    return apiClient.get('/documents', { params });
  },

  async getDocumentById(id) {
    return apiClient.get(`/documents/${id}`);
  },

  async createDocument(payload) {
    return apiClient.post('/documents', payload);
  },

  async updateDocument(id, payload) {
    return apiClient.put(`/documents/${id}`, payload);
  },

  async archiveDocument(id) {
    return apiClient.patch(`/documents/${id}/archive`);
  },

  async restoreDocument(id) {
    return apiClient.patch(`/documents/${id}/restore`);
  },

  async getClientDocuments(clientId, { page = 1, limit = 5, status = 'ACTIVE' } = {}) {
    return apiClient.get(`/clients/${clientId}/documents`, {
      params: { page, limit, status },
    });
  },

  async uploadDocumentFile(id, file, onProgress) {
    const formData = new FormData();
    formData.append('file', file);

    return apiClient.post(`/documents/${id}/upload`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 120000,
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded * 100) / event.total));
        }
      },
    });
  },

  async getPreviewData(id) {
    return apiClient.get(`/documents/${id}/preview`);
  },

  async getDownloadUrl(id) {
    return apiClient.get(`/documents/${id}/download`);
  },

  async deleteDocumentFile(id) {
    return apiClient.delete(`/documents/${id}/file`);
  },
};
