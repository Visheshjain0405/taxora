import { apiClient } from './apiClient';

export const ACTION_TYPE_OPTIONS = [
  { value: 'ADMIN_LOGIN', label: 'Admin Sign In' },
  { value: 'ADMIN_LOGOUT', label: 'Admin Sign Out' },
  { value: 'CREATE_CLIENT', label: 'Client Created' },
  { value: 'UPDATE_CLIENT', label: 'Client Updated' },
  { value: 'STATUS_CLIENT', label: 'Client Status Changed' },
  { value: 'ARCHIVE_CLIENT', label: 'Client Archived' },
  { value: 'CREATE_DOCUMENT', label: 'Document Record Created' },
  { value: 'UPDATE_DOCUMENT', label: 'Document Metadata Updated' },
  { value: 'ARCHIVE_DOCUMENT', label: 'Document Archived' },
  { value: 'RESTORE_DOCUMENT', label: 'Document Restored' },
  { value: 'UPLOAD_DOCUMENT_FILE', label: 'File Uploaded' },
  { value: 'VIEW_DOCUMENT', label: 'Document Previewed' },
  { value: 'DOWNLOAD_DOCUMENT_FILE', label: 'File Downloaded' },
  { value: 'DELETE_DOCUMENT_FILE', label: 'File Deleted' },
  { value: 'DOCUMENT_UPLOAD_FAILED', label: 'File Upload Failed' },
];

export const activityService = {
  async getActivityLogs({
    page = 1,
    limit = 12,
    search = '',
    actionType = '',
    userId = '',
    clientId = '',
    documentId = '',
    startDate = '',
    endDate = '',
  } = {}) {
    const params = { page, limit };
    if (search.trim()) params.search = search.trim();
    if (actionType && actionType !== 'all') params.actionType = actionType;
    if (userId && userId !== 'all') params.userId = userId;
    if (clientId && clientId !== 'all') params.clientId = clientId;
    if (documentId && documentId !== 'all') params.documentId = documentId;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    return apiClient.get('/activity-logs', { params });
  },
};
