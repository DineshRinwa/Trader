import { apiClient } from '@/services/apiClient';

export const dayContextService = {
  listAll: async ({ date } = {}) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiClient.get(`day-context${qs}`);
  },

  getCalendarSummary: async ({ startDate, endDate } = {}) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const qs = params.toString();
    return apiClient.get(qs ? `day-context/summary?${qs}` : 'day-context/summary');
  },

  getByDate: async (date) => {
    return apiClient.get(`day-context/${encodeURIComponent(date)}`);
  },

  upsertMacro: async (date, payload) => {
    return apiClient.put('day-context', `${encodeURIComponent(date)}/macro`, payload);
  },

  createNote: async (payload) => {
    return apiClient.post('day-context/notes', payload);
  },

  updateNote: async (id, payload) => {
    return apiClient.put('day-context/notes', id, payload);
  },

  deleteNote: async (id) => {
    return apiClient.delete('day-context/notes', id);
  },
};
