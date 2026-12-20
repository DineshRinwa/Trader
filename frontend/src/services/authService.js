const API_BASE = '/api/v1';

async function requestJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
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
}

export const authService = {
  getSession: () => requestJson('/auth/session', { method: 'GET' }),
  login: (password) =>
    requestJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    requestJson('/auth/logout', {
      method: 'POST',
    }),
  listAccessPasses: () => requestJson('/access-passes', { method: 'GET' }),
  createAccessPass: (payload) =>
    requestJson('/access-passes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAccessPass: (id, payload) =>
    requestJson(`/access-passes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAccessPass: (id) =>
    requestJson(`/access-passes/${id}`, {
      method: 'DELETE',
    }),
};
