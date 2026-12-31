/**
 * Production-Ready API Client with Global Failure Handling
 * Connects directly to backend (/api/v1) with active health detection,
 * error broadcasting, and resilient offline caching.
 */
import { storage } from '@/utils/storage';

const API_BASE = '/api/v1';

// Connection event subscribers
const listeners = new Set();

function notifyListeners(status) {
  listeners.forEach((callback) => {
    try {
      callback(status);
    } catch (e) {
      console.error('[API Client] Listener error:', e);
    }
  });
}

class ApiError extends Error {
  constructor(message, status = 500, details = null, endpoint = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.endpoint = endpoint;
    this.timestamp = new Date().toISOString();
  }
}

function handleUnauthorized(res, endpoint) {
  if (res.status === 401 && !String(endpoint).startsWith('auth/')) {
    window.dispatchEvent(new CustomEvent('nag:unauthorized'));
  }
}

export const apiClient = {
  /**
   * Subscribe to connection status changes
   */
  subscribe: (callback) => {
    listeners.add(callback);
    return () => listeners.delete(callback);
  },

  /**
   * Check backend & database health (with 10s timeout and HTML interstitial guard for Render cold starts)
   */
  checkHealth: async (timeoutMs = 10000) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetch(`${API_BASE}/health`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        ...(controller ? { signal: controller.signal } : {}),
      });
      const contentType = res.headers?.get?.('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        notifyListeners({ isOnline: true, isDegraded: !data.success, error: null });
        return { isOnline: true, data };
      }

      if (res.ok) {
        // Non-JSON 200 (e.g. Render wake-up HTML page or proxy fallback)
        const wakingError = new ApiError(
          'Backend is waking up (received non-JSON response)',
          503,
          null,
          'health'
        );
        notifyListeners({ isOnline: false, error: wakingError });
        return { isOnline: false, status: 503, error: wakingError.message };
      }

      const text = await res.text();
      notifyListeners({
        isOnline: false,
        error: new ApiError(`Server returned status ${res.status}`, res.status, text, 'health'),
      });
      return { isOnline: false, status: res.status };
    } catch (err) {
      const message =
        err?.name === 'AbortError'
          ? 'Health check timed out — backend may be waking up'
          : 'Unable to connect to backend server. Is it running on port 5000?';
      notifyListeners({
        isOnline: false,
        error: new ApiError(message, 0, err.message, 'health'),
      });
      return { isOnline: false, error: err.message };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  },

  /**
   * GET Request
   */
  get: async (endpoint) => {
    try {
      const res = await fetch(`${API_BASE}/${endpoint}`, {
        credentials: 'include',
      });

      if (!res.ok) {
        handleUnauthorized(res, endpoint);
        const errJson = await res.json().catch(() => ({}));
        const error = new ApiError(
          errJson.error?.message || `API error ${res.status} on /${endpoint}`,
          res.status,
          errJson.error?.details,
          endpoint
        );
        notifyListeners({ isOnline: res.status < 500, error });
        throw error;
      }

      const json = await res.json();
      if (json.success && json.data !== undefined) {
        // Cache in storage for offline resiliency
        storage.set(`cache_${endpoint}`, json.data);
        notifyListeners({ isOnline: true, error: null });
        return json.data;
      }

      return json.data || [];
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      // Network failure / ECONNREFUSED
      const netError = new ApiError(
        `Network connection to /${endpoint} failed`,
        0,
        err.message,
        endpoint
      );
      notifyListeners({ isOnline: false, error: netError });
      throw netError;
    }
  },

  /**
   * POST Request
   */
  post: async (endpoint, data) => {
    try {
      const res = await fetch(`${API_BASE}/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        handleUnauthorized(res, endpoint);
        const errJson = await res.json().catch(() => ({}));
        const error = new ApiError(
          errJson.error?.message || `Failed to create record on /${endpoint}`,
          res.status,
          errJson.error?.details,
          endpoint
        );
        notifyListeners({ isOnline: res.status < 500, error });
        throw error;
      }

      const json = await res.json();
      notifyListeners({ isOnline: true, error: null });
      return json.data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const netError = new ApiError(`Network error posting to /${endpoint}`, 0, err.message, endpoint);
      notifyListeners({ isOnline: false, error: netError });
      throw netError;
    }
  },

  /**
   * PUT Request
   */
  put: async (endpoint, id, data) => {
    try {
      const res = await fetch(`${API_BASE}/${endpoint}/${id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        handleUnauthorized(res, endpoint);
        const errJson = await res.json().catch(() => ({}));
        const error = new ApiError(
          errJson.error?.message || `Failed to update record on /${endpoint}/${id}`,
          res.status,
          errJson.error?.details,
          endpoint
        );
        notifyListeners({ isOnline: res.status < 500, error });
        throw error;
      }

      const json = await res.json();
      notifyListeners({ isOnline: true, error: null });
      return json.data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const netError = new ApiError(`Network error updating /${endpoint}/${id}`, 0, err.message, endpoint);
      notifyListeners({ isOnline: false, error: netError });
      throw netError;
    }
  },

  /**
   * DELETE Request
   */
  delete: async (endpoint, id) => {
    try {
      const res = await fetch(`${API_BASE}/${endpoint}/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok) {
        handleUnauthorized(res, endpoint);
        const errJson = await res.json().catch(() => ({}));
        const error = new ApiError(
          errJson.error?.message || `Failed to delete record on /${endpoint}/${id}`,
          res.status,
          errJson.error?.details,
          endpoint
        );
        notifyListeners({ isOnline: res.status < 500, error });
        throw error;
      }

      const json = await res.json();
      notifyListeners({ isOnline: true, error: null });
      return json.data || { success: true };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const netError = new ApiError(`Network error deleting /${endpoint}/${id}`, 0, err.message, endpoint);
      notifyListeners({ isOnline: false, error: netError });
      throw netError;
    }
  },
};
export { ApiError };
