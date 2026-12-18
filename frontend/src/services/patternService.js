import { apiClient } from './apiClient';

const ENDPOINT = 'patterns';

export const patternService = {
  /**
   * Retrieves all patterns from the production database.
   * Returns empty array if no patterns have been configured yet.
   */
  getAll: async () => {
    const list = await apiClient.get(ENDPOINT);
    return Array.isArray(list) ? list : [];
  },

  /**
   * Creates a new pattern setup
   */
  create: async (patternData) => {
    const newPattern = {
      id: `pat-${Date.now()}`,
      isArchived: false,
      createdAt: new Date().toISOString(),
      ...patternData,
    };
    return apiClient.post(ENDPOINT, newPattern);
  },

  /**
   * Updates existing pattern
   */
  update: async (id, data) => {
    return apiClient.put(ENDPOINT, id, data);
  },

  /**
   * Archives a pattern (PAT-02: preserves historic trade linkages)
   */
  archive: async (id) => {
    return apiClient.put(ENDPOINT, id, { isArchived: true });
  },

  /**
   * Unarchives a pattern
   */
  unarchive: async (id) => {
    return apiClient.put(ENDPOINT, id, { isArchived: false });
  },

  /**
   * Deletes a pattern only if no trades are associated
   */
  delete: async (id, hasTrades = false) => {
    if (hasTrades) {
      throw new Error('Cannot delete pattern with associated trades. Use archive instead.');
    }
    return apiClient.delete(ENDPOINT, id);
  },
};
