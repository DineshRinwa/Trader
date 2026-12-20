/**
 * Google Drive API Client for Private Multi-Timeframe Chart Storage
 * Handles OAuth connection status, file upload to Google Drive folder,
 * and retrieval using standard Option A naming: "{date}_{timeframe}.png".
 */

const API_BASE = '/api/v1';

export const driveService = {
  /**
   * Retrieves current Google Drive connection status
   */
  getStatus: async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/google/status`, { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        return json;
      }
    } catch (e) {
      console.warn('[DriveService] Failed to check status:', e);
    }
    return { success: false, connected: false };
  },

  /**
   * Retrieves Google OAuth consent URL for user sign-in
   */
  getAuthUrl: async () => {
    const res = await fetch(`${API_BASE}/auth/google/url`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to retrieve Google Auth URL');
    const json = await res.json();
    return json.url;
  },

  /**
   * Disconnects Google Drive
   */
  disconnect: async () => {
    const res = await fetch(`${API_BASE}/auth/google/disconnect`, { method: 'POST', credentials: 'include' });
    return res.ok;
  },

  /**
   * Uploads chart image directly into user's Google Drive folder hierarchy:
   * Main -> Year -> Month -> Week -> Day -> Session -> {date}_{timeframe}.png
   */
  uploadChart: async (dateString, timeframe, file, options = {}) => {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('date', dateString);
    formData.append('timeframe', timeframe);
    if (options.sessionName) formData.append('sessionName', options.sessionName);
    if (options.subFolder) formData.append('subFolder', options.subFolder);
    if (options.isNewSession) formData.append('isNewSession', 'true');

    const res = await fetch(`${API_BASE}/drive/upload`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(json.error?.message || `Upload failed with status ${res.status}`);
      err.code = json.error?.code;
      throw err;
    }

    return json.data;
  },

  /**
   * Lists chart files for a date from Google Drive
   */
  listForDate: async (dateString, sessionName) => {
    try {
      const url = sessionName
        ? `${API_BASE}/drive/date/${dateString}?sessionName=${encodeURIComponent(sessionName)}`
        : `${API_BASE}/drive/date/${dateString}`;
      const res = await fetch(url, { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        const files = json.data || [];
        files.sessions = json.sessions || [];
        return files;
      }
    } catch (e) {
      console.warn('[DriveService] Failed to list files for date:', e);
    }
    const empty = [];
    empty.sessions = [];
    return empty;
  },

  /**
   * Deletes a chart image from Google Drive
   */
  deleteFile: async (fileId) => {
    if (!fileId) return false;
    const res = await fetch(`${API_BASE}/drive/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return res.ok;
  },
};
