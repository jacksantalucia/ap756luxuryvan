import type { Seat, Vehicle } from './types';

/**
 * Offline copy of backend/database/seeders/VehicleSeeder.php.
 * Used only when the API cannot be reached so the site still renders.
 */
const driver: Seat = { t: 'driver', name: 'คนขับมืออาชีพ', f: ['ใบขับขี่สาธารณะ', 'แต่งกายสุภาพ'] };
const front: Seat = { t: 'front', name: 'เบาะหน้าข้างคนขับ', f: ['เข็มขัดนิรภัย 3 จุด', 'ช่องชาร์จ USB'] };
const gap: Seat = { t: 'gap' };
const vipCaptain: Seat = { t: 'captain', name: 'VIP Captain Seat', f: ['เบาะหนังแท้', 'ปรับเอนได้', 'ที่วางแขน', 'ช่องชาร์จ USB'] };
const lounge40: Seat = { t: 'captain', name: 'Executive Lounge Seat', f: ['ปรับเอนไฟฟ้า + ที่พักขา', 'ระบบนวด', 'เบาะทำความร้อน/เย็น', 'โต๊ะพับในตัว', 'จอควบคุมส่วนตัว'] };
const lounge30: Seat = { t: 'captain', name: 'Pilot Seat', f: ['ปรับเอนไฟฟ้า', 'ที่พักขาไฟฟ้า', 'เบาะหนัง', 'ที่วางแขนพับได้'] };
const bench: Seat = { t: 'bench', name: 'เบาะแถวหลัง', f: ['เบาะหนัง', 'ปรับเอนได้', 'ช่องแอร์ส่วนตัว'] };

export const fallbackFleet: Vehicle[] = [
  {
    slug: 'mercedes-benz-sprinter', brand: 'Mercedes-Benz', model: 'Sprinter VIP', name: 'Mercedes-Benz Sprinter VIP',
    tagline: 'First Class on the road สำหรับกรุ๊ปผู้บริหาร',
    description: 'ห้องโดยสารสูงโปร่ง ยืนได้สบาย เบาะ Captain Seat หนังแท้ ไฟ Ambient Light ทีวีและระบบเสียงคุณภาพ เหมาะกับคณะผู้บริหาร งานสัมมนา และทริปครอบครัวใหญ่',
    seats: 10, luggage: 8, color: '#1b1b22', body_style: 'van', badge: 'Flagship', rating: 5,
    pricing: { base_fare: 3500, included_km: 20, price_per_km: 25, hourly_rate: 1300, min_hours: 4, daily_rate: 9500 },
    amenities: ['Wi-Fi', 'ทีวี + ระบบเสียง', 'Ambient Light', 'ตู้เย็นมินิบาร์', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จทุกที่นั่ง', 'ห้องโดยสารสูงยืนได้'],
    seat_layout: [[front, driver], [vipCaptain, gap, vipCaptain], [vipCaptain, gap, vipCaptain], [vipCaptain, gap, vipCaptain], [bench, bench, bench]],
  },
  {
    slug: 'toyota-alphard-40', brand: 'Toyota', model: 'ALPHARD 40', name: 'Toyota ALPHARD 40',
    tagline: 'Executive Lounge รุ่นล่าสุด หรูระดับเฟิร์สคลาส',
    description: 'Alphard โฉมใหม่ล่าสุด เบาะ Executive Lounge ปรับไฟฟ้าพร้อมระบบนวด ห้องโดยสารเงียบพิเศษ หลังคาซันรูฟคู่ เหมาะกับ VIP รับส่งสนามบินและงานธุรกิจระดับสูง',
    seats: 6, luggage: 4, color: '#f2f2f5', body_style: 'mpv', badge: 'ใหม่ล่าสุด', rating: 5,
    pricing: { base_fare: 3900, included_km: 20, price_per_km: 28, hourly_rate: 1500, min_hours: 4, daily_rate: 10900 },
    amenities: ['Wi-Fi', 'เบาะนวด', 'ซันรูฟคู่', 'ม่านไฟฟ้า', 'จอควบคุมส่วนตัว', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
    seat_layout: [[front, driver], [lounge40, gap, lounge40], [bench, bench, bench]],
  },
  {
    slug: 'toyota-alphard-30', brand: 'Toyota', model: 'ALPHARD 30', name: 'Toyota ALPHARD 30',
    tagline: 'หรูหรา นุ่มนวล คุ้มค่าที่สุดในระดับ VIP',
    description: 'เบาะ Pilot Seat ปรับไฟฟ้าพร้อมที่พักขา ห้องโดยสารกว้าง ช่วงล่างนุ่มนวล เหมาะกับรับส่งสนามบิน ทริปครอบครัว และลูกค้าองค์กร',
    seats: 6, luggage: 4, color: '#0f0f13', body_style: 'mpv', badge: 'ยอดนิยม', rating: 4.9,
    pricing: { base_fare: 2900, included_km: 20, price_per_km: 22, hourly_rate: 1100, min_hours: 4, daily_rate: 7900 },
    amenities: ['Wi-Fi', 'ประตูสไลด์ไฟฟ้า', 'ม่านบังแดด', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
    seat_layout: [[front, driver], [lounge30, gap, lounge30], [bench, bench, bench]],
  },
  {
    slug: 'toyota-majesty', brand: 'Toyota', model: 'Majesty', name: 'Toyota Majesty',
    tagline: 'VIP Van กว้างขวาง เหมาะกับกรุ๊ปและครอบครัว',
    description: 'รถตู้ VIP พรีเมียม ภายในกว้าง เบาะ Captain Seat แถวกลาง ระบบแอร์ทั่วคัน ขับขี่นุ่มนวล ราคาเป็นมิตร เหมาะกับทริปต่างจังหวัดและงานสัมมนา',
    seats: 9, luggage: 6, color: '#d91f33', body_style: 'van', badge: 'คุ้มค่า', rating: 4.9,
    pricing: { base_fare: 2200, included_km: 20, price_per_km: 18, hourly_rate: 850, min_hours: 4, daily_rate: 5900 },
    amenities: ['Wi-Fi', 'แอร์ทั่วคัน', 'ทีวี', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
    seat_layout: [[front, driver], [vipCaptain, gap, vipCaptain], [bench, bench, bench], [bench, bench, bench]],
  },
];

/** Body proportions per model for the 3D renderer. */
export const vanShape: Record<string, { length: number; height: number; hood: number; roof: number }> = {
  'mercedes-benz-sprinter': { length: 330, height: 150, hood: 50, roof: 0.96 },
  'toyota-alphard-40': { length: 290, height: 118, hood: 62, roof: 0.88 },
  'toyota-alphard-30': { length: 285, height: 115, hood: 60, roof: 0.88 },
  'toyota-majesty': { length: 310, height: 132, hood: 56, roof: 0.92 },
};

/** Generic proportions for vehicles added later in the CMS, by body style. */
const bodyShape = {
  van: { length: 318, height: 140, hood: 54, roof: 0.94 },
  mpv: { length: 290, height: 118, hood: 62, roof: 0.88 },
  sedan: { length: 300, height: 92, hood: 78, roof: 0.8 },
};

/** Shape for the 3D model: the tuned one for known models, else the body-style default. */
export function shapeFor(slug: string | undefined, body?: 'van' | 'mpv' | 'sedan' | null) {
  return (slug && vanShape[slug]) || bodyShape[body === 'van' || body === 'sedan' ? body : 'mpv'];
}

/**
 * Real photos (transparent PNG cut-outs in /public/vehicles/<slug>/) used for the
 * 360° viewer instead of the CSS model. `yaw` is the viewing angle: 0 = front,
 * 90 = left side (nose pointing left), 180 = rear. `w`/`h` are the image sizes,
 * used so every view is drawn at the same scale.
 */
export interface VanPhoto {
  src: string; yaw: number; w: number; h: number; mirror?: boolean;
  /** Generated in-between view: shown while turning, never rested on. */
  tween?: boolean;
  /** Copies in other sizes, for a viewer that shows only this view (cards). */
  srcSet?: string;
}

/**
 * Every vehicle is scaled against this one frame (the size of the first ALPHARD 40 photo set),
 * so all cars appear the same size in cards, pages and charts. A photo's w/h is its drawn
 * size inside this frame, not its pixel size.
 */
export const PHOTO_BOX = { w: 939, h: 409 };

/** Drawn size for a single front three-quarter photo: as wide as the ALPHARD 40 one. */
const front34 = (src: string, pxW: number, pxH: number): VanPhoto => ({ src, yaw: 45, w: 698, h: Math.round((698 * pxH) / pxW) });

/**
 * ALPHARD 40 full turn: the designer's 32 studio photos from one fixed camera, one every 11.25°, real photos only
 * (v00 = front, v24 = left side, v48 = rear; the files numbered in between are generated views the lab page compares).
 * Every photo is cut from the same rectangle of the camera frame and drawn the same size, so the car stays exactly
 * where the camera saw it, as on a real turntable: it looks a little larger from the front and back (they come nearer
 * the camera) than from the side. Sized so the 45° view (cards) is as large as with the earlier photo set.
 */
export const ALPHARD_40_VIEW = { w: 889, h: 385 };
export const alphard40View = (n: number) => `/vehicles/toyota-alphard-40/360/v${String(n).padStart(2, '0')}.webp`;

/**
 * ALPHARD 30 full turn: 32 studio photos from one fixed camera, one every 11.25° (v00 = front, v08 = left side,
 * v16 = rear), cut and drawn the same way as the ALPHARD 40 set. Sized so the 45° view (cards) is as large as with
 * the earlier photo set.
 */
const ALPHARD_30_VIEW = { w: 863, h: 369 };
const alphard30View = (n: number) => `/vehicles/toyota-alphard-30/360/v${String(n).padStart(2, '0')}.webp`;

/**
 * Sprinter full turn: 32 studio photos (v00 = front, v08 = left side, v16 = rear), cut the same way as the ALPHARD sets.
 * The paint's own reflections are brightened a little so the black body looks glossier than in the source photos.
 * Drawn as tall as PHOTO_BOX allows, which also keeps the 45° view (cards) as large as the single photo used before.
 */
const SPRINTER_VIEW = { w: 751, h: 409 };
const sprinterView = (n: number) => `/vehicles/mercedes-benz-sprinter/360/v${String(n).padStart(2, '0')}.webp`;

/** A full turn of 32 photos, one every 11.25° from the front, all drawn the same size. */
const turn32 = (src: (i: number) => string, view: { w: number; h: number }): VanPhoto[] =>
  Array.from({ length: 32 }, (_, i) => ({ src: src(i), yaw: i * 11.25, ...view }));

/**
 * The 45° view is also saved in card sizes (/vehicles/<slug>/card/<width>.webp), each scaled down cleanly and sharpened
 * a little: left to shrink the full photo to a quarter, browsers draw it soft. Made from the photo itself, so they
 * have to be made again when it changes.
 */
const withCards = (slug: string, photos: VanPhoto[], widths: number[], full?: number): VanPhoto[] =>
  photos.map((p) => (p.yaw !== 45 ? p : {
    ...p,
    srcSet: [...widths.map((w) => `/vehicles/${slug}/card/${w}.webp ${w}w`), ...(full ? [`${p.src} ${full}w`] : [])].join(', '),
  }));
const CARD_WIDTHS = [320, 480, 640, 800, 960];

export const vanPhotos: Record<string, VanPhoto[]> = {
  'toyota-alphard-40': withCards('toyota-alphard-40', turn32((i) => alphard40View(i * 3), ALPHARD_40_VIEW), CARD_WIDTHS, 1290),
  'toyota-alphard-30': withCards('toyota-alphard-30', turn32(alphard30View, ALPHARD_30_VIEW), CARD_WIDTHS, 1252),
  'mercedes-benz-sprinter': withCards('mercedes-benz-sprinter', turn32(sprinterView, SPRINTER_VIEW), CARD_WIDTHS, 1090),
  // One front three-quarter photo only, shown still.
  'mercedes-benz-e-class-saloon': withCards(
    'mercedes-benz-e-class-saloon',
    [front34('/vehicles/mercedes-benz-e-class-saloon/front34.png', 1000, 379)],
    [320, 480, 640, 800, 1000],
  ),
};

/**
 * Full turns shown one sharp view at a time (FlipVan360) instead of cross-fading neighbours, turning the way the
 * designer's preview of the ALPHARD 40 photos (preview_360.html) does.
 */
export const flipbookTurns = new Set(['toyota-alphard-40', 'toyota-alphard-30', 'mercedes-benz-sprinter']);

/** Stills for lists and charts where a turn's own 45° view would bring its framing's empty margins along. */
const stills: Record<string, string> = {
  'toyota-alphard-40': '/vehicles/toyota-alphard-40/360/thumb.webp',
  'toyota-alphard-30': '/vehicles/toyota-alphard-30/360/thumb.webp',
  'mercedes-benz-sprinter': '/vehicles/mercedes-benz-sprinter/360/thumb.webp',
};

/**
 * The vehicle from its right side (nose pointing right), small and cut tight around the car, for the status line on the booking
 * page (TripRoad.tsx). Made from the 270° view, with the front windows darkened to the tint of the rear ones: at that
 * size the clear glass, with the studio showing through, looked green. To be made again when that photo changes.
 * Places are shares of the picture: x of the rear and front wheel, their height, the rim's radius (of the width),
 * height of the headlight and the tail light.
 */
export interface RoadCar { src: string; w: number; h: number; wheels: [number, number]; axle: number; rim: number; head: number; tail: number }
const roadCars: Record<string, RoadCar> = {
  'toyota-alphard-40': { src: '/vehicles/toyota-alphard-40/road.webp', w: 440, h: 170, wheels: [0.2055, 0.8111], axle: 0.8119, rim: 0.0553, head: 0.47, tail: 0.35 },
  'toyota-alphard-30': { src: '/vehicles/toyota-alphard-30/road.webp', w: 440, h: 170, wheels: [0.205, 0.8168], axle: 0.8205, rim: 0.0508, head: 0.48, tail: 0.36 },
  'mercedes-benz-sprinter': { src: '/vehicles/mercedes-benz-sprinter/road.webp', w: 440, h: 188, wheels: [0.1976, 0.8509], axle: 0.8581, rim: 0.0382, head: 0.61, tail: 0.59 },
};
export const roadCar = (slug: string): RoadCar | null => roadCars[slug] ?? null;

/** One still photo of the vehicle (front three-quarter), for lists and charts. */
export function vehicleThumb(slug: string | null | undefined): string | null {
  if (!slug) return null;
  const photos = vanPhotos[slug];
  return stills[slug] ?? (photos ? (photos.find((p) => p.yaw === 45) ?? photos[0]).src : null);
}
