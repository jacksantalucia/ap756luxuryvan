const TZ = 'Asia/Bangkok';

export const baht = (n: number | null | undefined, digits = 0) =>
  n === null || n === undefined ? '–' : '฿' + Number(n).toLocaleString('th-TH', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Compact money for tiles/axes: ฿12.9K, ฿1.2M. */
export const bahtCompact = (n: number) =>
  Math.abs(n) >= 1_000_000 ? `฿${(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 10_000 ? `฿${(n / 1000).toFixed(1)}K` : baht(n);

export const fmtDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}) =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { timeZone: TZ, day: 'numeric', month: 'short', year: '2-digit', ...opts }) : '–';

export const fmtTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString('th-TH', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '';

export const fmtDateTime = (iso: string | null | undefined) => (iso ? `${fmtDate(iso)} ${fmtTime(iso)}` : '–');

export const relTime = (iso: string | null | undefined) => {
  if (!iso) return '–';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
  return fmtDateTime(iso);
};

/** YYYY-MM-DD in Bangkok time. */
export const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

export const SERVICE: Record<string, string> = { airport: 'รับส่งสนามบิน', business: 'งานธุรกิจ', private: 'ทริปส่วนตัว' };
export const RENTAL: Record<string, string> = { transfer: 'เที่ยวเดียว', hourly: 'เหมาชั่วโมง', daily: 'เหมารายวัน' };
export const TIER: Record<string, string> = { regular: 'ทั่วไป', vip: 'VIP', corporate: 'องค์กร' };
export const DRIVER_STATUS: Record<string, string> = { active: 'พร้อมทำงาน', off: 'ลา/หยุด', inactive: 'ไม่ได้ทำงานแล้ว' };
export const METHOD: Record<string, string> = { card: 'บัตรเครดิต', qr_promptpay: 'ThaiQR', cash: 'เงินสด', bank_transfer: 'โอนเงิน' };
export const LANG: Record<string, string> = { th: 'ไทย', en: 'อังกฤษ', zh: 'จีน', ja: 'ญี่ปุ่น', ko: 'เกาหลี', ru: 'รัสเซีย' };

export const statusTone = (s: string): string =>
  ({
    pending_payment: 'warn',
    deposit_paid: 'info',
    paid: 'good',
    confirmed: 'good',
    completed: 'dark',
    cancelled: 'red',
    expired: '',
  })[s] ?? '';
