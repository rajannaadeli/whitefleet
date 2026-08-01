export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number };

function baseUrl(): string {
  return ''; // Vite proxy handles /api → localhost:5001
}

export function createApiClient(getToken: () => Promise<string | null>) {
  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ApiResult<T>> {
    const token = await getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const res = await fetch(`${baseUrl()}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (res.status === 204) return { ok: true, data: undefined as T, status: 204 };

      const json = await res.json().catch(() => ({ error: res.statusText }));

      if (!res.ok) {
        return {
          ok: false,
          error: typeof json?.error === 'string' ? json.error : `HTTP ${res.status}`,
          status: res.status,
        };
      }

      return { ok: true, data: (json?.success === true && 'data' in json ? json.data : json) as T, status: res.status };
    } catch {
      return { ok: false, error: 'Network error', status: 0 };
    }
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
    delete: <T>(path: string) => request<T>('DELETE', path),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
