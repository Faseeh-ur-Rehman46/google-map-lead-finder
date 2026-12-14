let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = localStorage.getItem('leadfinder_refresh_token');
    if (!refreshToken) return null;

    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;

      const data = await res.json();
      const newAccess = data?.data?.tokens?.accessToken;
      const newRefresh = data?.data?.tokens?.refreshToken;
      if (!newAccess) return null;

      localStorage.setItem('leadfinder_token', newAccess);
      if (newRefresh) {
        localStorage.setItem('leadfinder_refresh_token', newRefresh);
      }
      return newAccess;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; message?: string; error?: any }> {
  const token = localStorage.getItem('leadfinder_token');
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const url = endpoint.startsWith('http') ? endpoint : `/api/v1${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  try {
    let res = await fetch(url, {
      ...options,
      headers,
    });

    const isAuthEndpoint =
      endpoint.includes('/auth/login') ||
      endpoint.includes('/auth/register') ||
      endpoint.includes('/auth/refresh');

    if (res.status === 401 && !isAuthEndpoint) {
      const newAccessToken = await tryRefreshAccessToken();
      if (newAccessToken) {
        headers.set('Authorization', `Bearer ${newAccessToken}`);
        res = await fetch(url, {
          ...options,
          headers,
        });
      } else {
        localStorage.removeItem('leadfinder_token');
        localStorage.removeItem('leadfinder_refresh_token');
        if (window.location.pathname !== '/login') {
          window.location.href = '/';
        }
      }
    }

    const data = await res.json();
    return data;
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Network request failed',
      error: { code: 'NETWORK_ERROR' },
    };
  }
}
