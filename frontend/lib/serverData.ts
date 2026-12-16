import { unstable_cache } from 'next/cache';
import { API_URL } from './api';
import { fallbackFleet } from './fleet';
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
export async function getFleet(): Promise<Vehicle[]> {
  try {
    return await loadFleet();
  } catch {
    return fallbackFleet;
  }
}

/** One vehicle, or its offline copy (null when there is none). */
export async function getVehicle(slug: string): Promise<Vehicle | null> {
  try {
    return await loadVehicle(slug);
  } catch {
    return fallbackFleet.find((v) => v.slug === slug) ?? null;
  }
}

/** Content managed in the back-office CMS, over the built-in defaults. */
export async function getSiteContent(): Promise<SiteContent> {
  try {
    const data = await loadSite();
    return {
      ...fallbackContent,
      ...data,
      contact: { ...fallbackContent.contact, ...data.contact, phones: data.contact?.phones?.length ? data.contact.phones : fallbackContent.contact.phones },
    };
  } catch {
    return fallbackContent;
  }
}
