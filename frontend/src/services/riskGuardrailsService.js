import { apiClient } from './apiClient';

const API_BASE = '/api/v1';

export const riskGuardrailsService = {
  get: () => apiClient.get('risk-guardrails'),
  update: async (payload) => {
    const res = await fetch(`${API_BASE}/risk-guardrails`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error?.message || 'Failed to update risk guardrails');
    }
    return json.data;
  },
};
