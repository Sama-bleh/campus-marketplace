import { API_BASE_URL } from '../config';

// Where we keep the login token in the browser
const TOKEN_KEY = 'cm_token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Thefunction that calls the backend
export async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  const token = tokenStore.get();
  if (token) finalHeaders.Authorization = `Bearer ${token}`;          // add the wristband automatically
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,  // object -> JSON text
    });
  } catch {
    // fetch only throws when NO answer came back (server off, wrong address)
    throw new Error('Cannot reach the server. Is the backend running?');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // 401 = token missing/expired -> tell the app to log out
    if (response.status === 401 && token) window.dispatchEvent(new Event('auth:expired'));
    const error = new Error(data?.error?.message || `Request failed (${response.status})`);
    error.status = response.status;
    error.details = data?.error?.details; // per-field messages from your 400s
    throw error;
  }
  return data;
}

// Service A: every endpoint you built, as a function
export const authApi = {
  register: (data, turnstileToken) => apiRequest('/api/auth/register', {
    method: 'POST', body: data, headers: { 'X-Turnstile-Token': turnstileToken },
  }),
  login: (data) => apiRequest('/api/auth/login', { method: 'POST', body: data }),
  me: () => apiRequest('/api/users/me'),
  updateMe: (changes) => apiRequest('/api/users/me', { method: 'PATCH', body: changes }),
  changePassword: (data) => apiRequest('/api/users/me/password', { method: 'PATCH', body: data }),
};

export const adminApi = {
  reports: (status = 'open') => apiRequest(`/api/admin/reports?status=${status}`),
  reviewReport: (id, action, note) => apiRequest(`/api/admin/reports/${id}`, { method: 'PATCH', body: { action, note } }),
  users: (q = '', status = '') =>
    apiRequest(`/api/admin/users?q=${encodeURIComponent(q)}&status=${status}`),
  setUserStatus: (id, status, reason) =>
    apiRequest(`/api/admin/users/${id}/status`, { method: 'PATCH', body: { status, reason } }),
};
// Service C (Mostafa): requests, messages and reports
export const requestsApi = {
  create: (listingId, message) => apiRequest('/api/requests', { method: 'POST', body: { listingId, message } }),
  list: (type, status) => apiRequest(`/api/requests?type=${type}${status ? `&status=${status}` : ''}`),
  get: (id) => apiRequest(`/api/requests/${id}`),
  setStatus: (id, status) => apiRequest(`/api/requests/${id}/status`, { method: 'PATCH', body: { status } }),
  messages: (id) => apiRequest(`/api/requests/${id}/messages`),
  sendMessage: (id, body) => apiRequest(`/api/requests/${id}/messages`, { method: 'POST', body: { body } }),
};

// Integration: minimal read-only listings (stand-in for Service B)
export const listingsApi = {
  list: (q = '') => apiRequest(`/api/listings${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  get: (id) => apiRequest(`/api/listings/${id}`),
};

export const reportsApi = {
  create: (listingId, reason, note) => apiRequest('/api/reports', { method: 'POST', body: { listingId, reason, note } }),
};
