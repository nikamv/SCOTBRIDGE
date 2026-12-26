const ACCESS_KEY = 'sb_erp_access';
const REFRESH_KEY = 'sb_erp_refresh';
const DOMAIN_KEY = 'sb_erp_domain';

export const erpTokens = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  getDomain: () => localStorage.getItem(DOMAIN_KEY),
  set: (access, refresh, domain) => {
    if (access) localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
    if (domain) localStorage.setItem(DOMAIN_KEY, domain);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

let refreshing = null;

async function refreshTokens() {
  const rt = erpTokens.getRefresh();
  const domain = erpTokens.getDomain();
  if (!rt || !domain) return null;
  if (!refreshing) {
    refreshing = fetch('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt, domain }),
    })
      .then(async (r) => {
        if (!r.ok) {
          erpTokens.clear();
          return null;
        }
        const data = await r.json();
        erpTokens.set(data.accessToken, data.refreshToken);
        return data.accessToken;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

export async function erpApi(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const token = erpTokens.getAccess();
  if (token) headers.Authorization = `Bearer ${token}`;
  headers['X-Tenant-Host'] = window.location.hostname;

  let res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body,
  });

  if (res.status === 401 && erpTokens.getRefresh() && !path.startsWith('/auth/login')) {
    const next = await refreshTokens();
    if (next) {
      headers.Authorization = `Bearer ${next}`;
      res = await fetch(`/api/v1${path}`, {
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
    err.status = res.status;
    throw err;
  }
  return data;
}
