import type { LatLng } from './types';

/** Opens Google Maps search for the typed address so the user can pin & copy the share link. */
export function googleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Bangkok')}`;
}

export function googleMapsPinUrl(p: LatLng): string {
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
}

/**
 * Best-effort client-side parse of a full Google Maps URL (short links such as
 * maps.app.goo.gl need the API's /maps/resolve to follow the redirect).
 */
/** Text shared from the Maps app is often "Place name\nhttps://maps.app.goo.gl/…": keep only the link. */
export function extractLink(input: string): string {
  const m = input.match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[.,);\]]+$/, '') : input.trim();
}

export function parseMapsLinkLocally(input: string): LatLng | null {
  let s = extractLink(input);
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep raw */
  }
  const patterns = [
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|query|ll|destination|center|daddr)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/,
    /\/search\/(-?\d+\.\d+)\s*,\s*\+?(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}
