import type { Lang } from './i18n/config';
import type { ClientText } from './i18n/server';
import { dt, fill, hhmm } from './i18n/text';
import type { Booking } from './types';

/** Where a booking stands, in the customer's words. The booking page and "การจองของฉัน" both read it from here. */
export interface TripStage {
  title: string;
  sub: string;
  /** For lists. */
  short: string;
  /** live = the driver is on the job right now. */
  tone: 'ok' | 'warn' | 'bad' | 'live';
  /** The stop the trip has reached, or is on the way to (0 to 4). Null: nothing to follow yet. */
  at: number | null;
  /** The car is driving to that stop right now. */
  moving: boolean;
  /** Booked, checked by staff, driver at the pickup, on board, arrived. */
  steps: { label: string; state: 'done' | 'now' | 'todo' }[];
}

export const isPaid = (b: Booking) => b.paid_amount > 0 && ['deposit_paid', 'paid', 'confirmed', 'completed'].includes(b.status);
export const isOver = (b: Booking) => b.status === 'completed' || b.trip_status === 'dropped_off' || b.trip_status === 'closed';
const isOff = (b: Booking) => b.status === 'cancelled' || b.status === 'expired';

/** A ticket is there once something is paid, until the trip has arrived. */
export const hasTicket = (b: Booking) => isPaid(b) && !isOver(b);

/** The driver may set off soon or is on the way: worth asking again while the customer looks at the page. */
export const isNear = (b: Booking) => !isOff(b) && !isOver(b) && b.status !== 'pending_payment' && new Date(b.pickup_at).getTime() - Date.now() < 86400000;

export function tripStage(b: Booking, { lang, t: { stage: t, common } }: { lang: Lang; t: Pick<ClientText, 'stage' | 'common'> }): TripStage {
  const time = (s: string) => fill(common.time, { t: hhmm(lang, s) });
  const day = (s: string) => dt(lang, s, { weekday: 'short', day: 'numeric', month: 'short' });
  const over = isOver(b);
  const trip = over ? 'over' : b.trip_status;
  const boarded = over || trip === 'picked_up';
  // Never "confirmed" before staff really checked the booking.
  const checked = !!trip || !!b.driver || b.price_confirmed || b.status === 'confirmed';
  const steps: TripStage['steps'] = [
    { label: t.booked, state: 'done' },
    checked ? { label: t.confirmed, state: 'done' } : { label: t.waiting, state: 'now' },
    boarded ? { label: t.cameToPickup, state: 'done' }
      : trip === 'arrived' ? { label: t.atPickup, state: 'now' }
      : trip === 'started' ? { label: t.coming, state: 'now' }
      : { label: t.willCome, state: 'todo' },
    boarded ? { label: t.onBoard, state: 'done' } : { label: t.willBoard, state: 'todo' },
    over ? { label: t.arrived, state: 'done' } : boarded ? { label: t.driving, state: 'now' } : { label: t.willArrive, state: 'todo' },
  ];
  const stage = (title: string, sub: string, short: string, tone: TripStage['tone'], at: number | null, moving = false): TripStage => ({ title, sub, short, tone, at, moving, steps });

  if (b.status === 'cancelled') return stage(t.cancelled, t.cancelledText, t.cancelled, 'bad', null);
  if (b.status === 'expired') return stage(t.expired, t.expiredText, t.expired, 'bad', null);
  if (over) return stage(b.trip_status ? t.arrived : t.finished, t.thanks, b.trip_status ? t.arrived : t.finished, 'ok', 4);
  if (trip === 'picked_up') return stage(t.riding, fill(t.ridingText, { place: b.dropoff_address }), t.riding, 'live', 4, true);
  if (trip === 'arrived') return stage(t.driverHere, fill(t.driverHereText, { place: b.pickup_address }), t.driverHere, 'live', 2);
  if (trip === 'started') return stage(t.driverComing, fill(t.driverComingText, { time: time(b.pickup_at), place: b.pickup_address }), t.driverComingShort, 'live', 2, true);
  if (b.status === 'pending_payment') return stage(t.unpaid, b.pay_by ? fill(t.payBy, { day: day(b.pay_by), time: time(b.pay_by) }) : t.payFirst, t.unpaid, 'warn', null);

  const pickup = fill(t.pickup, { day: day(b.pickup_at), time: time(b.pickup_at) });
  if (b.driver) return stage(t.hasDriver, pickup, t.hasDriver, 'ok', 1);
  if (b.status === 'confirmed') return stage(t.bookingConfirmed, fill(t.findingText, { pickup }), t.confirmed, 'ok', 1);
  const paid = b.status === 'paid' ? t.paid : t.depositPaid;
  return checked
    ? stage(paid, fill(t.findingText, { pickup }), t.finding, 'ok', 1)
    : stage(paid, t.receivedText, t.awaitingStaff, 'ok', 1);
}
