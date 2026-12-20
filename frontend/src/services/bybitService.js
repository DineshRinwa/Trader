/**
 * Bybit API Client for Trade Synchronization & Account Metrics
 */

const API_BASE = '/api/v1/bybit';

export const bybitService = {
  /**
   * Retrieves connection status and active demo/live wallet balance
   */
  getStatus: async () => {
    try {
      const res = await fetch(`${API_BASE}/status`, { credentials: 'include' });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[BybitService] Failed to check status:', err);
    }
    return { success: false, connected: false };
  },

  /**
   * Connects and verifies Bybit API credentials
   */
  connect: async ({ apiKey, apiSecret, environment = 'demo' }) => {
    const res = await fetch(`${API_BASE}/connect`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, apiSecret, environment }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(json.error?.message || `Bybit connection failed (${res.status})`);
      err.code = json.error?.code;
      throw err;
    }

    return json;
  },

  /**
   * Disconnects Bybit credentials
   */
  disconnect: async () => {
    const res = await fetch(`${API_BASE}/disconnect`, { method: 'POST', credentials: 'include' });
    return res.ok;
  },

  /**
   * Retrieves trades closed on a specific calendar date (YYYY-MM-DD)
   */
  getTradesForDate: async (dateString, category = 'linear') => {
    try {
      const res = await fetch(`${API_BASE}/trades/${dateString}?category=${category}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        return json.data || [];
      }
    } catch (err) {
      console.warn('[BybitService] Failed to fetch trades for date:', err);
    }
    return [];
  },

  /**
   * Syncs trades across a custom range
   */
  syncTrades: async (params = {}) => {
    const res = await fetch(`${API_BASE}/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to sync trades from Bybit');
    }
    return json.data || [];
  },

  /**
   * Syncs and permanently archives trades from Bybit to protect against 6-month data purge
   */
  syncArchive: async (lookbackDays = 60, category = 'linear') => {
    const res = await fetch(`${API_BASE}/archive/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lookbackDays, category }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to sync & archive trades');
    }
    return json;
  },

  /**
   * Retrieves all lifetime permanently archived trades and summary
   */
  getAllArchived: async () => {
    const res = await fetch(`${API_BASE}/archive/all`, { credentials: 'include' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to fetch archived trades');
    }
    return json;
  },

  /**
   * Backs up permanent archive to Google Drive
   */
  backupToGoogleDrive: async (folderId) => {
    const res = await fetch(`${API_BASE}/archive/backup-drive`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to backup archive to Google Drive');
    }
    return json;
  },

  /**
   * Imports historical Bybit CSV export for trades older than 6 months
   */
  importCsv: async (csvContent) => {
    const res = await fetch(`${API_BASE}/archive/import-csv`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to import CSV');
    }
    return json;
  },

  /**
   * Retrieves live open positions and open limit orders from Bybit
   */
  getLiveOrdersAndPositions: async (category = 'linear') => {
    try {
      const res = await fetch(`${API_BASE}/live?category=${category}`, { credentials: 'include' });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[BybitService] Failed to fetch live positions & orders:', err);
    }
    return { success: false, connected: false, positions: [], openOrders: [] };
  },
};
