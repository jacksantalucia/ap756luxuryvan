/**
 * Public URL of the back office. The pages live in app/(admin)/admin internally,
 * but visitors only reach them through the secret path in NEXT_PUBLIC_ADMIN_PATH
 * (middleware.ts rewrites it and answers 404 for /admin). This module is only
 * imported by back-office code, so the value never ships in the public site's JS.
 */
export const ADMIN_SLUG = (process.env.NEXT_PUBLIC_ADMIN_PATH || 'admin').replace(/^\/+|\/+$/g, '');
export const ADMIN_BASE = `/${ADMIN_SLUG}`;
/** Same-origin proxy to the Laravel admin API. */
export const ADMIN_API = `${ADMIN_BASE}/api`;

/** Back-office URL for a page path such as "/orders/AP123". */
export const ap = (p = '') => ADMIN_BASE + p;
