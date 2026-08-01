import type { ApiResult } from '@/types';

function baseUrl(): string {
  if (import.meta.env.DEV) return '';
  return (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
}

async function request<T>(
  path: string,
  getToken: () => Promise<string | null>,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const token = await getToken();
  if (!token) {
    return { ok: false, error: 'Not authenticated', status: 401 };
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(`${baseUrl()}${path}`, { ...init, headers, credentials: 'include' });
    if (!res.ok) {
      let error = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        error = body?.error ?? body?.message ?? error;
      } catch {
        // ignore
      }
      return { ok: false, error, status: res.status };
    }

    // 204 No Content
    if (res.status === 204) {
      return { ok: true, data: undefined as T };
    }

    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Network error';
    return { ok: false, error: msg, status: 0 };
  }
}

export function createApiClient(getToken: () => Promise<string | null>) {
  return {
    get: <T>(path: string) => request<T>(path, getToken),
    post: <T>(path: string, body: unknown) =>
      request<T>(path, getToken, { method: 'POST', body: JSON.stringify(body) }),
    patch: <T>(path: string, body: unknown) =>
      request<T>(path, getToken, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: <T>(path: string) => request<T>(path, getToken, { method: 'DELETE' }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
