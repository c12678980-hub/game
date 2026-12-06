const TOKEN_KEY = 'nationlife.token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const auth = token ?? getToken();
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = { ok: false, error: 'Server returned an unreadable response.' };
  }
  if (!res.ok && json?.ok !== false) json = { ok: false, error: `Request failed (${res.status}).` };
  return json;
}

export const login = (username, password) => api('/auth/login', { method: 'POST', body: { username, password } });
export const register = (username, password, character) =>
  api('/auth/register', { method: 'POST', body: { username, password, character } });
export const loadSession = (token) => api('/session', { token });
export const logout = () => api('/auth/logout', { method: 'POST' });

export function money(n) {
  const value = Number(n) || 0;
  return `AVC ${value.toLocaleString('en-US')}`;
}

export function compactMoney(n) {
  const value = Number(n) || 0;
  if (Math.abs(value) >= 1e9) return `AVC ${(value / 1e9).toFixed(2)}B`;
  if (Math.abs(value) >= 1e6) return `AVC ${(value / 1e6).toFixed(2)}M`;
  if (Math.abs(value) >= 1e3) return `AVC ${(value / 1e3).toFixed(1)}K`;
  return `AVC ${value}`;
}
