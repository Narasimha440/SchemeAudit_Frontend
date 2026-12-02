const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const API_KEY = '123456789';

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...(isFormData ? {} : { 'Content-Type': 'application/json' }), 'X-API-Key': API_KEY, ...options.headers },
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

// These paths mirror the API reference supplied with the project request.
export const api = {
  health: () => request('/health'),
  models: () => request('/api/models'),
  fundTrend: import.meta.env.VITE_API_TREND_PATH ? () => request(import.meta.env.VITE_API_TREND_PATH) : null,
  analyze: (file) => { const body = new FormData(); body.append('file', file); return request('/api/analyze', { method: 'POST', body }); },
  compare: (file) => { const body = new FormData(); body.append('file', file); return request('/api/compare', { method: 'POST', body }); },
  predict: (model, file) => { const body = new FormData(); body.append('file', file); return request(`/api/predict/${encodeURIComponent(model)}`, { method: 'POST', body }); },
};

export const apiBase = API_BASE || 'Same origin (set VITE_API_BASE_URL to your backend URL)';
