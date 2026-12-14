import { apiClient } from './apiClient';

export const REQUEST_STATUS_META = {
  PENDING: { label: 'Pending', variant: 'amber' },
  SUBMITTED: { label: 'Submitted', variant: 'blue' },
  UNDER_REVIEW: { label: 'Under Review', variant: 'indigo' },
  REVISION_REQUESTED: { label: 'Revision Requested', variant: 'rose' },
  APPROVED: { label: 'Approved', variant: 'emerald' },
  CANCELLED: { label: 'Cancelled', variant: 'slate' },
  OVERDUE: { label: 'Overdue', variant: 'rose' },
};

export const SUBMISSION_STATUS_META = {
  SUBMITTED: { label: 'Submitted', variant: 'blue' },
  UNDER_REVIEW: { label: 'Under Review', variant: 'indigo' },
  APPROVED: { label: 'Approved', variant: 'emerald' },
  REJECTED: { label: 'Rejected', variant: 'rose' },
  SUPERSEDED: { label: 'Superseded', variant: 'slate' },
};

export const REQUEST_PRIORITY_META = {
  LOW: { label: 'Low', variant: 'slate' },
  MEDIUM: { label: 'Medium', variant: 'blue' },
  HIGH: { label: 'High', variant: 'amber' },
  URGENT: { label: 'Urgent', variant: 'rose' },
};

export const documentRequestService = {
  // Admin APIs
  async getTemplates() {
    return apiClient.get('/document-requests/templates');
  },

  async listAdminRequests(params = {}) {
    return apiClient.get('/document-requests', { params });
  },

  async createRequest(payload) {
    return apiClient.post('/document-requests', payload);
  },

  async getAdminRequest(requestId) {
    return apiClient.get(`/document-requests/${requestId}`);
  },

  async cancelRequest(requestId) {
    return apiClient.post(`/document-requests/${requestId}/cancel`);
  },

  async previewAdminSubmission(requestId, submissionId) {
    return apiClient.get(`/document-requests/${requestId}/submissions/${submissionId}/preview`);
  },

  async downloadAdminSubmission(requestId, submissionId) {
    return apiClient.get(`/document-requests/${requestId}/submissions/${submissionId}/download`);
  },

  async approveSubmission(requestId, submissionId) {
    return apiClient.post(`/document-requests/${requestId}/submissions/${submissionId}/approve`);
  },

  async rejectSubmission(requestId, submissionId, reason) {
    return apiClient.post(`/document-requests/${requestId}/submissions/${submissionId}/reject`, {
      reason,
    });
  },

  async sendManualReminder(requestId) {
    return apiClient.post(`/document-requests/${requestId}/remind`);
  },

  async getReminderHistory(requestId) {
    return apiClient.get(`/document-requests/${requestId}/reminders`);
  },

  async getReminderSummary() {
    return apiClient.get('/document-requests/reminders/summary');
  },

  // Client Portal APIs
  async listClientRequests(params = {}) {
    return apiClient.get('/client-portal/document-requests', { params });
  },

  async getClientRequest(requestId) {
    return apiClient.get(`/client-portal/document-requests/${requestId}`);
  },

  async submitClientFile(requestId, file, onUploadProgress) {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/client-portal/document-requests/${requestId}/submissions`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },

  async previewClientSubmission(requestId, submissionId) {
    return apiClient.get(
      `/client-portal/document-requests/${requestId}/submissions/${submissionId}/preview`
    );
  },

  async downloadClientSubmission(requestId, submissionId) {
    return apiClient.get(
      `/client-portal/document-requests/${requestId}/submissions/${submissionId}/download`
    );
  },
};
