import { NextResponse, type NextRequest } from 'next/server';

/*
 * Hides the back office behind a secret path.
 *
 *   /<NEXT_PUBLIC_ADMIN_PATH>/...      → served by app/(admin)/admin/... (rewrite, URL unchanged)
 *   /<NEXT_PUBLIC_ADMIN_PATH>/api/...  → Laravel /api/<ADMIN_API_PREFIX>/... (proxied here)
 *   /admin, /admin/..., /admin-api/... → 404, as if nothing exists there
 *
 * The secret is inlined at build time, so changing it needs a rebuild.
 * This only makes the login page hard to find — access is still protected
 * by login, RBAC and the server-side checks on every API call.
 */
const SLUG = (process.env.NEXT_PUBLIC_ADMIN_PATH || 'admin').replace(/^\/+|\/+$/g, '');
const BASE = `/${SLUG}`;
const HIDDEN = SLUG !== 'admin';
const API_PREFIX = (process.env.ADMIN_API_PREFIX || 'admin').replace(/^\/+|\/+$/g, '');
const API_ORIGIN = (process.env.API_URL_INTERNAL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '');

const under = (path: string, base: string) => path === base || path.startsWith(base + '/');

function notFound(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = '/404';
  return NextResponse.rewrite(url, { status: 404 });
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (HIDDEN && (under(pathname, '/admin') || under(pathname, '/admin-api'))) {
    return notFound(req);
  }

  // Driver Portal API → Laravel /api/driver/... (its cookie is scoped to /driver).
  if (under(pathname, '/driver/api')) {
    return NextResponse.rewrite(new URL(`${API_ORIGIN}/api/driver${pathname.slice('/driver/api'.length)}${req.nextUrl.search}`));
  }

  // API calls: proxy to Laravel /api/<ADMIN_API_PREFIX>/... (done here, not in
  // next.config rewrites, because those are published in _buildManifest.js).
  if (under(pathname, `${BASE}/api`)) {
    const target = new URL(`${API_ORIGIN}/api/${API_PREFIX}${pathname.slice(BASE.length + 4)}${req.nextUrl.search}`);
    return NextResponse.rewrite(target);
  }

  if (HIDDEN && under(pathname, BASE)) {
    const url = req.nextUrl.clone();
    url.pathname = '/admin' + pathname.slice(BASE.length);
    const res = NextResponse.rewrite(url);
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('X-Frame-Options', 'DENY');
    res.headers.set('Referrer-Policy', 'same-origin');
    return res;
  }

  return NextResponse.next();
}

export const config = {
  // Skip static assets; run for pages and the admin API proxy.
  matcher: ['/((?!_next/static|_next/image|favicon\\.svg|vehicles/).*)'],
};
