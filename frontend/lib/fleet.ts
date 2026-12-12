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
export interface VanPhoto { src: string; yaw: number; w: number; h: number; mirror?: boolean }

/**
 * Every vehicle is scaled against this one frame (the size of the ALPHARD 40 photo set),
 * so all cars appear the same size in cards, pages and charts. A photo's w/h is its drawn
 * size inside this frame, not its pixel size.
 */
export const PHOTO_BOX = { w: 939, h: 409 };

/** Drawn size for a single front three-quarter photo: as wide as the ALPHARD 40 one. */
const front34 = (src: string, pxW: number, pxH: number): VanPhoto => ({ src, yaw: 45, w: 698, h: Math.round((698 * pxH) / pxW) });

/**
 * ALPHARD 30 full turn: a view every 4 degrees, as [angle, drawn width]. Made from 30 real photos; the angles
 * that were not photographed are blended from the two nearest photos, so the turn has no jumps.
 */
const ALPHARD_30_TURN: [yaw: number, w: number][] = [
  [0, 410], [4, 423], [8, 437], [12, 454], [16, 478], [20, 514], [24, 558], [28, 597], [32, 633], [36, 667],
  [40, 698], [45, 738], [48, 763], [52, 788], [56, 808], [60, 827], [64, 847], [68, 864], [72, 878], [76, 892],
  [80, 902], [84, 909], [88, 913], [92, 913], [96, 905], [100, 892], [104, 875], [108, 855], [112, 835], [116, 816],
  [120, 799], [124, 780], [128, 759], [132, 737], [136, 713], [140, 687], [144, 658], [148, 622], [152, 583], [156, 541],
  [160, 502], [164, 468], [168, 440], [172, 414], [176, 392], [180, 369], [184, 394], [188, 418], [192, 445], [196, 476],
  [200, 511], [204, 546], [208, 583], [212, 620], [216, 658], [220, 695], [224, 723], [228, 746], [232, 766], [236, 784],
  [240, 800], [244, 816], [248, 834], [252, 853], [256, 872], [260, 889], [264, 903], [268, 910], [272, 911], [276, 907],
  [280, 900], [284, 889], [288, 877], [292, 862], [296, 845], [300, 827], [304, 808], [308, 788], [312, 763], [315, 738],
  [320, 698], [324, 667], [328, 633], [332, 597], [336, 558], [340, 514], [344, 478], [348, 454], [352, 437], [356, 423],
];

export const vanPhotos: Record<string, VanPhoto[]> = {
  // Full turn: 32 views, one every 4-24 degrees, all drawn at the same height. The right side is mostly
  // real photos; a few left-side views are mirrored (mirror: true) to fill angles that weren't photographed.
  'toyota-alphard-40': [
    { src: '/vehicles/toyota-alphard-40/360/a00.webp', yaw: 0, w: 425, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a01.webp', yaw: 22, w: 544, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a29.webp', yaw: 27, w: 580, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a02.webp', yaw: 31, w: 607, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a27.webp', yaw: 35, w: 631, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a26.webp', yaw: 39, w: 662, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a04.webp', yaw: 45, w: 704, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a05.webp', yaw: 52, w: 719, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a06.webp', yaw: 62, w: 870, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a07.webp', yaw: 74, w: 920, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a08.webp', yaw: 86, w: 937, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a22.webp', yaw: 100, w: 867, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a09.webp', yaw: 108, w: 818, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a21.webp', yaw: 116, w: 775, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a19.webp', yaw: 124, w: 686, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a10.webp', yaw: 132, w: 677, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a18.webp', yaw: 142, w: 617, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a17.webp', yaw: 156, w: 494, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a15.webp', yaw: 180, w: 339, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a14.webp', yaw: 194, w: 439, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a13.webp', yaw: 206, w: 499, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a12.webp', yaw: 222, w: 636, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a11.webp', yaw: 227, w: 657, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a20.webp', yaw: 233, w: 693, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a09.webp', yaw: 252, w: 818, h: 354, mirror: true },
    { src: '/vehicles/toyota-alphard-40/360/a22.webp', yaw: 260, w: 867, h: 354, mirror: true },
    { src: '/vehicles/toyota-alphard-40/360/a24.webp', yaw: 268, w: 906, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a25.webp', yaw: 288, w: 815, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a03.webp', yaw: 310, w: 715, h: 354 },
    { src: '/vehicles/toyota-alphard-40/360/a26.webp', yaw: 321, w: 662, h: 354, mirror: true },
    { src: '/vehicles/toyota-alphard-40/360/a02.webp', yaw: 329, w: 607, h: 354, mirror: true },
    { src: '/vehicles/toyota-alphard-40/360/a01.webp', yaw: 338, w: 544, h: 354, mirror: true },
  ],
  'toyota-alphard-30': ALPHARD_30_TURN.map(([yaw, w]) => ({
    src: `/vehicles/toyota-alphard-30/360/y${String(yaw).padStart(3, '0')}.webp`, yaw, w, h: 354,
  })),
  // One front three-quarter photo each; the other side is the same photo mirrored.
  'mercedes-benz-sprinter': [front34('/vehicles/mercedes-benz-sprinter/front34.png', 1000, 552)],
  'mercedes-benz-e-class-saloon': [front34('/vehicles/mercedes-benz-e-class-saloon/front34.png', 1000, 379)],
};

/** One still photo of the vehicle (front three-quarter), for lists and charts. */
export function vehicleThumb(slug: string | null | undefined): string | null {
  const photos = slug ? vanPhotos[slug] : undefined;
  return photos ? (photos.find((p) => p.yaw === 45) ?? photos[0]).src : null;
}
