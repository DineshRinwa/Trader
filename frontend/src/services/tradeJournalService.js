import { apiClient } from '@/services/apiClient';

export const tradeJournalService = {
  getAll: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.status && filters.status !== 'ALL') params.append('status', filters.status);
    if (filters.symbol) params.append('symbol', filters.symbol);
    if (filters.patternId && filters.patternId !== 'ALL') params.append('patternId', filters.patternId);

    const qs = params.toString();
    const endpoint = qs ? `trade-journals?${qs}` : 'trade-journals';
    return apiClient.get(endpoint);
  },

  getByOrderKey: async (orderKey) => {
    return apiClient.get(`trade-journals/orders/${encodeURIComponent(orderKey)}`);
  },

  upsertByOrderKey: async (orderKey, payload) => {
    return apiClient.put('trade-journals/orders', encodeURIComponent(orderKey), payload);
  },

  create: async (payload) => {
    return apiClient.post('trade-journals', payload);
  },

  remove: async (id) => {
    return apiClient.delete('trade-journals', id);
  },
};
