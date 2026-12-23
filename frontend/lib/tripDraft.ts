import type { LocationValue } from '@/components/LocationField';
import type { ServiceType } from './types';

/**
 * A trip planned on another page, carried to the booking form in this tab only (sessionStorage), so places and
 * pins never appear in an address bar or a server log.
 */
export interface TripDraft {
  service: ServiceType;
  pickup: LocationValue;
  dropoff: LocationValue;
  date: string;
  time: string;
  passengers: number;
  vehicle: string;
}

const KEY = 'ap756:trip-draft';
const MAX_AGE = 2 * 3_600_000;

export function saveTripDraft(d: TripDraft): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), d }));
    return true;
  } catch {
    return false; // private mode without storage: the form simply opens empty
  }
}

export function readTripDraft(): TripDraft | null {
  try {
    const { at, d } = JSON.parse(sessionStorage.getItem(KEY) ?? '') as { at: number; d: TripDraft };
    return Date.now() - at < MAX_AGE && d?.pickup && d?.dropoff ? d : null;
  } catch {
    return null;
  }
}
