import { apiClient } from './apiClient';

export const clientService = {
  async getClients(
    { page = 1, limit = 8, search = '', status = '', clientType = '' } = {},
    { signal } = {}
  ) {
    const params = { page, limit };
    if (search.trim()) params.search = search.trim();
    if (status && status !== 'all') params.status = status;
    if (clientType && clientType !== 'all') params.clientType = clientType;

    return apiClient.get('/clients', { params, signal });
  },

  async getClientById(id) {
    return apiClient.get(`/clients/${id}`);
  },

  async createClient(payload) {
    return apiClient.post('/clients', payload);
  },

  async updateClient(id, payload) {
    return apiClient.put(`/clients/${id}`, payload);
  },

  async toggleClientStatus(id, status) {
    return apiClient.patch(`/clients/${id}/status`, status ? { status } : {});
  },

  async archiveClient(id) {
    return apiClient.delete(`/clients/${id}`);
  },
};
