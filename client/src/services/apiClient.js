import { API_URL } from '../config/env';

/**
 * Normalized API error thrown by apiClient.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function getStoredToken() {
  try {
    return localStorage.getItem('pulsechat_token') || '';
  } catch {
    return '';
  }
}

function buildUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/api/')) return path;
  return `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Centralized fetch wrapper for PulseChat client services and components.
 * Handles auth headers, cookies, JSON/FormData bodies, timeouts, and error normalization.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    token = null,
    timeoutMs = 20000,
    signal: externalSignal
  } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const authToken = token || getStoredToken();
  const finalHeaders = {
    ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...headers
  };

  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  if (externalSignal) {
    externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(buildUrl(path), {
      method,
      headers: finalHeaders,
      credentials: 'include',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new ApiError(data.message || `Request failed (${res.status})`, {
        status: res.status,
        code: data.code || (res.status === 401 ? 'UNAUTHORIZED' : res.status === 403 ? 'FORBIDDEN' : 'API_ERROR'),
        data
      });
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiError('Request timed out. Please try again.', { status: 0, code: 'TIMEOUT' });
    }
    throw new ApiError(err?.message || 'Network error. Check your connection.', {
      status: 0,
      code: 'NETWORK_ERROR'
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const apiClient = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' })
};
