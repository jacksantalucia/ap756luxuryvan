'use client';

/**
 * Back-office API client. Calls go to /admin-api on this origin (rewritten to
 * Laravel /api/admin), so the httpOnly session cookie is sent automatically.
 * Every request carries X-Requested-With, which the API requires for writes
 * made with the cookie (CSRF protection).
 */

import { ADMIN_API, ap } from './paths';

export class AdminApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors: Record<string, string[]> = {},
    public code?: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

const BASE = ADMIN_API;

export async function adminFetch<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: init.signal,
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new AdminApiError(body.message ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่', res.status, body.errors ?? {}, body.code, body);
    if (typeof window !== 'undefined') {
      if (res.status === 401 && !path.startsWith('/auth/login')) {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace(ap(`/login?next=${next}`));
      } else if (res.status === 403 && body.code === 'password_change_required' && !window.location.pathname.startsWith(ap('/account'))) {
        window.location.replace(ap('/account?force=1'));
      }
    }
    throw err;
  }
  return body as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => adminFetch<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => adminFetch<T>(path, { method: 'POST', body: body ?? {} }),
  put: <T>(path: string, body: unknown) => adminFetch<T>(path, { method: 'PUT', body }),
  del: <T>(path: string) => adminFetch<T>(path, { method: 'DELETE' }),
};

/** Builds "?a=1&b=2", skipping empty values. */
export function qs(params: Record<string, string | number | undefined | null | boolean>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Direct download URL for report exports (same-origin, cookie-authenticated GET). */
export const exportUrl = (params: Record<string, string>) => `${BASE}/finance/export${qs(params)}`;
