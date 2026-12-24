import QRCode from 'qrcode';
import { vanPhotos } from './fleet';
import type { Booking } from './types';

/**
 * The customer's ticket, drawn as one picture: what the page shows is exactly what gets saved to the phone.
 * It carries only what stays true after it is saved. Status, driver and price change, so the QR opens them instead.
 */
const W = 360;
const SCALE = 3; // 1080 px wide: sharp on a phone and large enough to print
const PAD = 24;
const STUB = 196;
const QR_PX = 10; // picture pixels per QR square, whole so the squares stay sharp

const INK = '#ffffff';
const SOFT = '#cfc4c7';
const RED = '#ff5a68';

export type TicketBooking = Pick<Booking, 'code' | 'customer_name' | 'pickup_address' | 'dropoff_address' | 'pickup_at' | 'return_at' | 'passengers'> & {
  vehicle: Pick<Booking['vehicle'], 'slug' | 'name'>;
};

const TZ = 'Asia/Bangkok';
const day = (s: string, o: Intl.DateTimeFormatOptions) => new Date(s).toLocaleDateString('th-TH', { timeZone: TZ, ...o });
const time = (s: string) => new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: TZ });

export const ticketAlt = (b: TicketBooking) =>
  `ตั๋วโดยสาร เลขที่จอง ${b.code} เดินทาง${day(b.pickup_at, { dateStyle: 'full' })} ${time(b.pickup_at)} น. จาก ${b.pickup_address} ถึง ${b.dropoff_address} มี QR สำหรับเปิดดูการจอง`;

/** Breaks text into at most `max` lines. Thai has no spaces between words, so the browser's word list decides. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(text), (s) => s.segment) : text.split(/(?<=\s)/);
  const lines = [''];
  for (const word of words) {
    // A single "word" wider than the line (a pasted link) is cut by letter.
    for (const part of c.measureText(word).width > width ? Array.from(word) : [word]) {
      if (lines[lines.length - 1] && c.measureText(lines[lines.length - 1] + part).width > width) lines.push('');
      lines[lines.length - 1] += part;
    }
  }
  const out = lines.map((l) => l.trim()).filter(Boolean);
  if (out.length <= max) return out;
  let last = out[max - 1];
  while (last && c.measureText(`${last}…`).width > width) last = Array.from(last).slice(0, -1).join('');
  return [...out.slice(0, max - 1), `${last}…`];
}

function photoOf(slug: string): Promise<HTMLImageElement | null> {
  const photo = vanPhotos[slug]?.find((p) => p.yaw === 45);
  if (!photo) return Promise.resolve(null);
  const src = photo.srcSet?.split(', ').find((s) => s.endsWith(' 800w'))?.split(' ')[0] ?? photo.src;
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null); // the ticket is complete without the photo
    img.src = src;
  });
}

export async function drawTicket(b: TicketBooking, url: string): Promise<HTMLCanvasElement> {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-prompt') || 'Prompt, sans-serif';
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  const sample = `${b.customer_name}${b.pickup_address}${b.dropoff_address}${b.vehicle.name}ก่AZ09`;
  const [photo] = await Promise.all([photoOf(b.vehicle.slug), ...[400, 500, 600, 700].map((w) => document.fonts.load(font(w, 20), sample).catch(() => []))]);

  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const inner = W - PAD * 2;

  // The two addresses decide how tall the ticket is.
  c.font = font(600, 17);
  const from = wrap(c, b.pickup_address, inner - 26, 2);
  const to = wrap(c, b.dropoff_address, inner - 26, 2);
  const routeTop = 186;
  const toTop = routeTop + 20 + from.length * 23 + 14;
  const fieldsTop = toTop + 20 + to.length * 23 + 14;
  const tear = fieldsTop + 66;
  const H = tear + STUB;
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  c.scale(SCALE, SCALE);
  c.textBaseline = 'alphabetic';

  const text = (s: string, x: number, y: number, f: string, color: string, align: CanvasTextAlign = 'left') => {
    c.font = f;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
  };
  const rule = (y: number, x1 = PAD, x2 = W - PAD) => {
    c.fillStyle = 'rgba(255, 255, 255, .16)';
    c.fillRect(x1, y, x2 - x1, 1);
  };

  // Paper: rounded corners, and a half-round bite on both sides where the stub tears off.
  c.beginPath();
  c.roundRect(0, 0, W, H, 14);
  c.clip();
  const body = c.createLinearGradient(0, 0, W, tear);
  body.addColorStop(0, '#231a1e');
  body.addColorStop(1, '#120d10');
  c.fillStyle = body;
  c.fillRect(0, 0, W, tear);
  const stub = c.createLinearGradient(0, tear, W, H);
  stub.addColorStop(0, '#c2132e');
  stub.addColorStop(1, '#8a0b1f');
  c.fillStyle = stub;
  c.fillRect(0, tear, W, STUB);

  // Printed frame of the main part.
  c.strokeStyle = 'rgba(224, 36, 56, .75)';
  c.lineWidth = 1;
  c.strokeRect(9.5, 9.5, W - 19, tear - 19);

  // Company and number, as on the head of a coach ticket.
  text('AP756', PAD, 45, font(700, 23), INK);
  c.font = font(700, 23);
  const logo = PAD + c.measureText('AP756').width + 9;
  c.fillStyle = '#e02438';
  c.fillRect(logo, 28, 2, 18);
  text('LUXURY VAN', logo + 10, 41.5, font(400, 11.5), SOFT);
  text('ตั๋วโดยสาร', W - PAD, 36, font(600, 13), INK, 'right');
  text(b.code, W - PAD, 52, font(500, 12), RED, 'right');
  rule(64);

  // Departure on the left, the booked vehicle on the right.
  if (photo) {
    const fit = Math.min(208 / photo.naturalWidth, 98 / photo.naturalHeight);
    const [w, h] = [photo.naturalWidth * fit, photo.naturalHeight * fit];
    c.drawImage(photo, W - w - 12, 172 - h, w, h);
  }
  text('เวลารับ', PAD, 88, font(400, 11.5), SOFT);
  text(time(b.pickup_at), PAD - 2, 129, font(700, 42), INK);
  text(day(b.pickup_at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), PAD, 151, font(500, 13.5), INK);
  if (b.return_at) text(`ถึง ${day(b.return_at, { day: 'numeric', month: 'short' })} ${time(b.return_at)} น.`, PAD, 169, font(400, 11.5), SOFT);

  // From, to.
  const stop = (label: string, lines: string[], y: number) => {
    text(label, PAD + 26, y + 10, font(400, 11.5), SOFT);
    lines.forEach((l, i) => text(l, PAD + 26, y + 32 + i * 23, font(600, 17), INK));
  };
  c.fillStyle = '#e02438';
  c.fillRect(PAD + 6, routeTop + 14, 2, toTop - routeTop);
  c.beginPath();
  c.arc(PAD + 7, routeTop + 9, 5, 0, Math.PI * 2);
  c.fill();
  c.fillRect(PAD + 2, toTop + 4, 10, 10);
  stop('จุดรับ', from, routeTop);
  stop('จุดส่ง', to, toTop);

  // Ruled fields.
  rule(fieldsTop);
  const cells: [string, string, number, number][] = [
    ['ผู้จอง', b.customer_name, PAD, 122],
    ['ผู้โดยสาร', `${b.passengers} ท่าน`, PAD + 134, 48],
    ['รถ', b.vehicle.name.replace(/^(Toyota|Mercedes-Benz) /, ''), PAD + 196, inner - 196],
  ];
  cells.forEach(([label, value, x, width], i) => {
    if (i) {
      c.fillStyle = 'rgba(255, 255, 255, .16)';
      c.fillRect(x - 9, fieldsTop + 10, 1, 34);
    }
    text(label, x, fieldsTop + 21, font(400, 11), SOFT);
    c.font = font(500, 13);
    text(wrap(c, value, width, 1)[0] ?? '', x, fieldsTop + 40, font(500, 13), INK);
  });

  // Stub: the QR and the number.
  const code = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules;
  const qr = ((code.size + 8) * QR_PX) / SCALE; // with the four empty squares scanners need around it
  const qrTop = Math.round(tear + (STUB - qr) / 2);
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(PAD, qrTop, qr, qr, 6);
  c.fill();
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#120d10';
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) if (code.data[y * code.size + x]) c.fillRect(PAD * SCALE + (x + 4) * QR_PX, qrTop * SCALE + (y + 4) * QR_PX, QR_PX, QR_PX);
  }
  c.restore();

  const sx = PAD + qr + 16;
  c.font = font(700, 24);
  const codeSize = Math.min(24, (24 * (W - PAD - sx)) / c.measureText(b.code).width);
  text('เลขที่จอง', sx, qrTop + 14, font(400, 12), 'rgba(255, 255, 255, .85)');
  text(b.code, sx, qrTop + 42, font(700, codeSize), INK);
  c.fillStyle = 'rgba(255, 255, 255, .35)';
  c.fillRect(sx, qrTop + 56, W - PAD - sx, 1);
  text('สแกนเพื่อดูการจอง', sx, qrTop + 80, font(600, 14), INK);
  text('และสถานะล่าสุด', sx, qrTop + 100, font(600, 14), INK);
  text('ผู้ที่มี QR นี้เปิดดูการจองได้', sx, qrTop + 131, font(400, 10.5), 'rgba(255, 255, 255, .85)');
  text('โปรดเก็บไว้กับตัว', sx, qrTop + 146, font(400, 10.5), 'rgba(255, 255, 255, .85)');

  // Punched holes along the tear line.
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  for (const x of [0, W]) {
    c.beginPath();
    c.arc(x, tear, 10, 0, Math.PI * 2);
    c.fill();
  }
  for (let x = 18; x <= W - 18; x += 9) {
    c.beginPath();
    c.arc(x, tear, 1.8, 0, Math.PI * 2);
    c.fill();
  }
  return canvas;
}
