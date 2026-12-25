import { unstable_cache } from 'next/cache';
import { API_URL } from './api';
import { fallbackFleet } from './fleet';
import type { Lang } from './i18n/config';
import { localizeSite, localizeVehicle } from './i18n/content';
import { fallbackContent, type SiteContent } from './siteContent';
import type { Vehicle } from './types';

/**
 * Data the site's server pages read from the API. Server components only.
 *
 * Each answer is kept for 60 s. While the API cannot be reached, pages use the last answer that arrived or, failing
 * that, the built-in copy, so they always render and finish loading.
 *
 * This uses unstable_cache rather than fetch's own cache on purpose. In Next 14, fetch refreshes a stale entry in the
 * background, and if the API is down that failed refresh leaves the page's response unfinished: the browser keeps
 * loading forever. unstable_cache drops a failed refresh. A loader must throw when the API fails, never return the
 * fallback, so a fallback is never kept as if it were the API's answer.
 *
 * What is kept holds every language; the page's language is picked after it, so visitors never get each other's.
 */
const SERVER_API_URL = process.env.API_URL_INTERNAL || API_URL;
const KEEP_SECONDS = 60;
/** A page waits at most this long for the API before it uses what it already has. */
const TIMEOUT_MS = 5000;

async function read<T>(path: string): Promise<T> {
  const res = await fetch(`${SERVER_API_URL}${path}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`API ${path} answered ${res.status}`);
  return (await res.json()) as T;
}

const loadFleet = unstable_cache(() => read<Vehicle[]>('/vehicles'), ['api', '/vehicles'], { revalidate: KEEP_SECONDS });
const loadVehicle = unstable_cache((slug: string) => read<Vehicle>(`/vehicles/${encodeURIComponent(slug)}`), ['api', '/vehicles/[slug]'], {
  revalidate: KEEP_SECONDS,
});
const loadSite = unstable_cache(() => read<SiteContent>('/site'), ['api', '/site'], { revalidate: KEEP_SECONDS });

/** The fleet, or the offline copy in fleet.ts. */
export async function getFleet(lang: Lang = 'th'): Promise<Vehicle[]> {
  const fleet = await loadFleet().catch(() => fallbackFleet);
  return fleet.map((v) => localizeVehicle(v, lang));
}

/** One vehicle, or its offline copy (null when there is none). */
export async function getVehicle(slug: string, lang: Lang = 'th'): Promise<Vehicle | null> {
  const v = await loadVehicle(slug).catch(() => fallbackFleet.find((f) => f.slug === slug));
  return v ? localizeVehicle(v, lang) : null;
}

/** Content managed in the back-office CMS, over the built-in defaults. */
export async function getSiteContent(lang: Lang = 'th'): Promise<SiteContent> {
  try {
    const data = await loadSite();
    return localizeSite({
      ...fallbackContent,
      ...data,
      contact: { ...fallbackContent.contact, ...data.contact, phones: data.contact?.phones?.length ? data.contact.phones : fallbackContent.contact.phones },
    }, lang);
  } catch {
    return localizeSite(fallbackContent, lang);
  }
}
