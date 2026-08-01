import { env } from '@/src/lib/env';
import { supabase } from '@/src/lib/supabase';

/**
 * Typed error thrown for any non-2xx response or envelope `{ success: false }`.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * ── Active company selector (THE ONE PLACE) ───────────────────────────────
 * VERIFIED against the live server (server/src/lib/resolve-company-scope.ts,
 * client/, and the old mobile app): the server scopes a request to a company
 * via the `?companyId=<uuid>` QUERY PARAM — NOT an X-Company-Id header.
 * The active-company provider pushes the selected id here; the client appends
 * it to every scoped request. To change the mechanism, change ONLY this block.
 */
let activeCompanyId: string | null = null;
export function setActiveCompanyId(id: string | null) {
  activeCompanyId = id;
}

function applyCompanyScope(url: URL, scoped: boolean) {
  if (scoped && activeCompanyId) url.searchParams.set('companyId', activeCompanyId);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** parsed JSON body */
  body?: unknown;
  /** extra query params (companyId is added automatically when scoped) */
  query?: Record<string, string | number | boolean | undefined>;
  /** attach the active company id as ?companyId= (default true) */
  scoped?: boolean;
  signal?: AbortSignal;
}

/**
 * Base request. Attaches the Supabase bearer token + active company scope,
 * unwraps the server's `{ success, data }` envelope, and returns the BARE
 * payload. Never read `.data` again on the result.
 */
export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, scoped = true, signal } = opts;

  const url = new URL(`${env.apiBaseUrl}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }
  applyCompanyScope(url, scoped);

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  // Some endpoints (204) return no content.
  const text = await res.text();
  const json = text ? safeParse(text) : null;

  if (!res.ok) {
    const message =
      (json && typeof json === 'object' && 'error' in json && typeof json.error === 'string'
        ? json.error
        : null) ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, message, json);
  }

  // Unwrap the { success, data } envelope; tolerate already-bare payloads.
  if (json && typeof json === 'object' && 'success' in json) {
    const env = json as { success: boolean; data?: unknown; error?: string };
    if (env.success === false) {
      throw new ApiError(res.status, env.error ?? 'Request was not successful', json);
    }
    return ('data' in env ? env.data : undefined) as T;
  }

  return json as T;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
