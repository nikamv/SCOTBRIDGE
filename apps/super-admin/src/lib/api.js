const ACCESS_KEY = 'sb_sa_access';
const REFRESH_KEY = 'sb_sa_refresh';

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access, refresh) => {
    if (access) localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

let refreshing = null;

async function refreshTokens() {
  const rt = tokenStore.getRefresh();
  if (!rt) return null;
  if (!refreshing) {
    refreshing = fetch('/api/v1/platform/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    })
      .then(async (r) => {
        if (!r.ok) {
          tokenStore.clear();
          return null;
        }
        const data = await r.json();
        tokenStore.set(data.accessToken, data.refreshToken);
        return data.accessToken;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const token = tokenStore.getAccess();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res = await fetch(`/api/v1/platform${path}`, {
    ...options,
    headers,
    body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body,
  });

  if (res.status === 401 && tokenStore.getRefresh() && !path.startsWith('/auth/login')) {
    const nextToken = await refreshTokens();
    if (nextToken) {
      headers.Authorization = `Bearer ${nextToken}`;
      res = await fetch(`/api/v1/platform${path}`, {
        ...options,
        headers,
        body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
      });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = data?.error?.details;
    const detailMsg = Array.isArray(details) && details.length
      ? details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join(' • ')
      : '';
    const err = new Error(detailMsg || data?.error?.message || `Request failed (${res.status})`);
    err.code = data?.error?.code;
    err.details = details;
    err.status = res.status;
    throw err;
  }
  return data;
}
