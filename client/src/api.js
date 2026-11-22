// Small fetch wrapper: adds the JWT, turns error responses into exceptions,
// and tells the app when the session has expired.

// Where the API lives. Empty in development (Vite proxies /api to localhost:5000);
// set VITE_API_URL to the deployed API's address when building for production.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export function getToken() {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { 'content-type': 'application/json' };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    const e = new Error("Can't reach the server. Check that the API is running.");
    e.status = 0;
    throw e;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}
