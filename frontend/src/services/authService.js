const API_BASE = '/api/v1';

async function requestJson(path, options = {}) {
  const { timeoutMs, ...fetchOptions } = options;
  const controller = timeoutMs ? new AbortController() : null;
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...fetchOptions,
      ...(controller ? { signal: controller.signal } : {}),
      headers: {
        ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...(fetchOptions.headers || {}),
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(json.error?.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = json.error?.code;
      throw err;
    }
    return json.data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const authService = {
  getSession: () => requestJson('/auth/session', { method: 'GET', timeoutMs: 5000 }),
  login: (password) =>
    requestJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    requestJson('/auth/logout', {
      method: 'POST',
    }),
};
