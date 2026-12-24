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

const TZ = 'Asia/Bangkok';
const time = (s: string) => new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const day = (s: string) => new Date(s).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });

export const isPaid = (b: Booking) => b.paid_amount > 0 && ['deposit_paid', 'paid', 'confirmed', 'completed'].includes(b.status);
export const isOver = (b: Booking) => b.status === 'completed' || b.trip_status === 'dropped_off' || b.trip_status === 'closed';
const isOff = (b: Booking) => b.status === 'cancelled' || b.status === 'expired';

/** A ticket is there once something is paid, until the trip has arrived. */
export const hasTicket = (b: Booking) => isPaid(b) && !isOver(b);

/** The driver may set off soon or is on the way: worth asking again while the customer looks at the page. */
export const isNear = (b: Booking) => !isOff(b) && !isOver(b) && b.status !== 'pending_payment' && new Date(b.pickup_at).getTime() - Date.now() < 86400000;

export function tripStage(b: Booking): TripStage {
  const over = isOver(b);
  const trip = over ? 'over' : b.trip_status;
  const boarded = over || trip === 'picked_up';
  // Never "ยืนยันแล้ว" before staff really checked the booking.
  const checked = !!trip || !!b.driver || b.price_confirmed || b.status === 'confirmed';
  const steps: TripStage['steps'] = [
    { label: 'จองแล้ว', state: 'done' },
    checked ? { label: 'ยืนยันแล้ว', state: 'done' } : { label: 'รอยืนยัน', state: 'now' },
    boarded ? { label: 'ถึงจุดรับ', state: 'done' }
      : trip === 'arrived' ? { label: 'ถึงจุดรับ', state: 'now' }
      : trip === 'started' ? { label: 'กำลังมารับ', state: 'now' }
      : { label: 'คนขับมารับ', state: 'todo' },
    boarded ? { label: 'รับแล้ว', state: 'done' } : { label: 'รับขึ้นรถ', state: 'todo' },
    over ? { label: 'ส่งถึงแล้ว', state: 'done' } : boarded ? { label: 'กำลังไปส่ง', state: 'now' } : { label: 'ส่งถึงที่', state: 'todo' },
  ];
  const stage = (title: string, sub: string, short: string, tone: TripStage['tone'], at: number | null, moving = false): TripStage => ({ title, sub, short, tone, at, moving, steps });

  if (b.status === 'cancelled') return stage('ยกเลิกแล้ว', 'การจองนี้ถูกยกเลิกแล้ว หากมีข้อสงสัยติดต่อทีมงานได้', 'ยกเลิกแล้ว', 'bad', null);
  if (b.status === 'expired') return stage('หมดเวลาชำระเงิน', 'การจองนี้ไม่ได้ชำระภายในเวลาที่กำหนด', 'หมดเวลาชำระเงิน', 'bad', null);
  if (over) return stage(b.trip_status ? 'ส่งถึงแล้ว' : 'เดินทางเสร็จสิ้น', 'ขอบคุณที่เดินทางกับ AP756', b.trip_status ? 'ส่งถึงแล้ว' : 'เดินทางเสร็จสิ้น', 'ok', 4);
  if (trip === 'picked_up') return stage('รับแล้ว กำลังเดินทาง', `กำลังไปส่งที่ ${b.dropoff_address}`, 'รับแล้ว กำลังเดินทาง', 'live', 4, true);
  if (trip === 'arrived') return stage('คนขับถึงจุดรับแล้ว', `รอคุณอยู่ที่ ${b.pickup_address}`, 'คนขับถึงจุดรับแล้ว', 'live', 2);
  if (trip === 'started') return stage('คนขับกำลังมารับคุณ', `นัดรับ ${time(b.pickup_at)} น. ที่ ${b.pickup_address}`, 'คนขับกำลังมารับ', 'live', 2, true);
  if (b.status === 'pending_payment') return stage('รอชำระเงิน', b.pay_by ? `กรุณาชำระภายใน ${day(b.pay_by)} ${time(b.pay_by)} น.` : 'ชำระเงินเพื่อให้ทีมงานเริ่มจัดรถ', 'รอชำระเงิน', 'warn', null);

  const pickup = `นัดรับ ${day(b.pickup_at)} ${time(b.pickup_at)} น.`;
  if (b.driver) return stage('ได้คนขับแล้ว', pickup, 'ได้คนขับแล้ว', 'ok', 1);
  if (b.status === 'confirmed') return stage('ยืนยันการจองแล้ว', `${pickup} · กำลังจัดคนขับให้`, 'ยืนยันแล้ว', 'ok', 1);
  const paid = b.status === 'paid' ? 'ชำระเงินครบแล้ว' : 'ชำระมัดจำแล้ว';
  return checked
    ? stage(paid, `${pickup} · กำลังจัดคนขับให้`, 'กำลังจัดคนขับ', 'ok', 1)
    : stage(paid, 'ได้รับการจองแล้ว รอทีมงานยืนยัน', 'รอทีมงานยืนยัน', 'ok', 1);
}
