import { apiClient } from './apiClient';

function buildDateParams(dateFilter = {}) {
  const params = {};
  if (dateFilter.preset) params.preset = dateFilter.preset;
  if (dateFilter.preset === 'custom') {
    if (dateFilter.startDate) params.startDate = dateFilter.startDate;
    if (dateFilter.endDate) params.endDate = dateFilter.endDate;
  }
  return params;
}

export const superAdminAnalyticsService = {
  async getOverview(dateFilter = {}) {
    return apiClient.get('/super-admin/analytics/overview', {
      params: buildDateParams(dateFilter),
    });
  },

  async getFirmsUsage({
    page = 1,
    limit = 10,
    search = '',
    status = 'ALL',
    sortBy = 'storageBytes',
    sortOrder = 'desc',
  } = {}) {
    const params = { page, limit, sortBy, sortOrder };
    if (search && search.trim()) params.search = search.trim();
    if (status && status !== 'ALL') params.status = status;
    return apiClient.get('/super-admin/analytics/firms', { params });
  },

  async getFirmUsageDetails(firmId, dateFilter = {}) {
    return apiClient.get(`/super-admin/analytics/firms/${firmId}`, {
      params: buildDateParams(dateFilter),
    });
  },

  async getStorageAnalytics(limit = 10) {
    return apiClient.get('/super-admin/analytics/storage', { params: { limit } });
  },

  async getDocumentAnalytics(dateFilter = {}) {
    return apiClient.get('/super-admin/analytics/documents', {
      params: buildDateParams(dateFilter),
    });
  },

  async getRequestAnalytics(dateFilter = {}) {
    return apiClient.get('/super-admin/analytics/requests', {
      params: buildDateParams(dateFilter),
    });
  },

  async getActivityAnalytics({ page = 1, limit = 10, dateFilter = {} } = {}) {
    return apiClient.get('/super-admin/analytics/activity', {
      params: { page, limit, ...buildDateParams(dateFilter) },
    });
  },
};
