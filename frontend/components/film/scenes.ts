import { vanPhotos } from '@/lib/fleet';
import type { Vehicle } from '@/lib/types';

/**
 * The film's script. Scroll position is one number, s: 0–1 is the first scene, 1–2 the second and so on.
 * KEYS says where the car, the camera and every light are at a given s; everything in between is eased.
 */
export interface Pose {
  /** angle of the car: 0 front, 90 left side, 180 rear */
  yaw: number;
  /** car centre (share of the width), floor line (share of the height), size (car frame width as a share of the stage) */
  x: number; y: number; z: number;
  /** light left on everywhere */
  amb: number;
  /** key light: place on the car, size, power */
  kx: number; ky: number; ks: number; kp: number;
  /** softbox: place, power */
  sx: number; sp: number;
  /** rim lights: red, white; glow behind the car */
  rr: number; rw: number; back: number;
  tail: number; floor: number; bar: number; word: number; lamp: number;
}
type Key = Partial<Pose> & { s: number };

const BASE: Pose = {
  yaw: 45, x: 0.5, y: 0.8, z: 1, amb: 0.1, kx: 0, ky: -0.2, ks: 0.5, kp: 0, sx: -1.2, sp: 0,
  rr: 0, rw: 0, back: 0, tail: 0, floor: 0, bar: 0, word: 0, lamp: 0,
};

/** Wide screens. A key only names what changes; the rest carries over from the key before. */
const WIDE: Key[] = [
  { s: 0, yaw: 180, x: 0.69, y: 0.82, z: 0.98, amb: 0.055, rr: 1.1, rw: 0.75, back: 0.75, tail: 1.25, floor: 0.12, kx: 0, ky: -0.3, ks: 0.3, kp: 0.05 },
  { s: 0.45, yaw: 180, z: 1.06, tail: 1.5 },
  { s: 1.0, yaw: 146.25, x: 0.6, y: 0.8, z: 1.04, tail: 1.1, rr: 0.8, sx: -0.95, sp: 0.2, bar: 0.3, floor: 0.4 },
  { s: 1.42, yaw: 67.5, x: 0.52, y: 0.79, z: 1, amb: 0.14, tail: 0.25, rr: 0.45, rw: 0.9, back: 0.6, sx: 0.05, sp: 1, bar: 1, kp: 0.35, word: 0.6, floor: 1 },
  { s: 1.6, yaw: 45, x: 0.5, sx: 0.75, sp: 0.75, kx: -0.12, ky: -0.2, ks: 0.5, kp: 0.8, word: 1, lamp: 0 },
  { s: 1.68, lamp: 1 },
  { s: 1.8, yaw: 45, sx: 1.1, sp: 0.2, lamp: 0.12, amb: 0.17 },
  { s: 1.92, yaw: 45, lamp: 0, word: 0.85, x: 0.5, z: 1 },
  { s: 2.22, yaw: 90, x: 0.94, y: 1.12, z: 1.62, amb: 0.1, kx: -0.3, ks: 0.3, kp: 0.75, sx: -0.35, sp: 0.95, word: 0, bar: 0, back: 0.25, rr: 0.35, rw: 1, floor: 0.6 },
  { s: 2.82, yaw: 90, x: 0.1, kx: 0.32, sx: 0.32, tail: 0.6 },
  { s: 3.16, yaw: 135, x: 0.765, y: 0.77, z: 0.84, amb: 0.12, kx: 0.05, ky: -0.22, ks: 0.42, kp: 0.6, sx: 0.5, sp: 0.35, tail: 1, rr: 0.7, back: 0.5, bar: 0.35, floor: 0.8 },
  { s: 3.74, yaw: 146.25, z: 0.87 },
  { s: 4.16, yaw: 45, x: 0.5, y: 0.735, z: 0.94, amb: 0.19, kx: -0.1, ky: -0.2, ks: 0.55, kp: 0.95, sx: 0.32, sp: 0.35, rr: 0.4, rw: 0.9, back: 0.5, tail: 0.3, bar: 0.9, word: 1, floor: 1.1 },
  { s: 4.8, yaw: 45, z: 0.94 },
  { s: 5.0, kp: 0.7, bar: 0.4, word: 0.5 },
  { s: 6.0, yaw: 45, x: 0.745, y: 0.385, z: 0.56, amb: 0.17, kp: 0.85, sx: 0.4, sp: 0.4, bar: 0, word: 0, back: 0.45, floor: 0.9 },
];

/** Phones: the same film, framed upright. */
const TALL: Key[] = [
  { s: 0, yaw: 180, x: 0.5, y: 0.6, z: 1.95, amb: 0.055, rr: 1.1, rw: 0.75, back: 0.7, tail: 1.25, floor: 0.12, ky: -0.3, ks: 0.3, kp: 0.05 },
  { s: 0.45, yaw: 180, z: 2.05, tail: 1.5 },
  { s: 1.0, yaw: 146.25, y: 0.66, z: 1.5, tail: 1.1, rr: 0.8, sx: -0.95, sp: 0.2, bar: 0.3, floor: 0.4 },
  { s: 1.42, yaw: 67.5, y: 0.62, z: 1.16, amb: 0.14, tail: 0.25, rr: 0.45, rw: 0.9, back: 0.6, sx: 0.05, sp: 1, bar: 1, kp: 0.35, word: 0.7, floor: 1 },
  { s: 1.6, yaw: 45, sx: 0.75, sp: 0.75, kx: -0.12, ky: -0.2, ks: 0.5, kp: 0.8, word: 1, lamp: 0 },
  { s: 1.68, lamp: 1 },
  { s: 1.8, yaw: 45, sx: 1.1, sp: 0.2, lamp: 0.12, amb: 0.17 },
  { s: 1.92, yaw: 45, lamp: 0, word: 0.85 },
  { s: 2.22, yaw: 90, x: 1.24, y: 0.72, z: 2.7, amb: 0.1, kx: -0.3, ks: 0.26, kp: 0.75, sx: -0.32, sp: 0.95, word: 0, bar: 0, back: 0.25, rr: 0.35, rw: 1, floor: 0.6 },
  { s: 2.82, yaw: 90, x: -0.28, kx: 0.32, sx: 0.3, tail: 0.6 },
  { s: 3.16, yaw: 135, x: 0.5, y: 0.36, z: 1.12, amb: 0.12, kx: 0.05, ky: -0.22, ks: 0.42, kp: 0.6, sx: 0.5, sp: 0.35, tail: 1, rr: 0.7, back: 0.5, bar: 0, floor: 0.8 },
  { s: 3.74, yaw: 146.25 },
  { s: 4.16, yaw: 45, y: 0.5, z: 1.14, amb: 0.19, kx: -0.1, ky: -0.2, ks: 0.55, kp: 0.95, sx: 0.32, sp: 0.35, rr: 0.4, rw: 0.9, back: 0.5, tail: 0.3, bar: 0.9, word: 1, floor: 1.1 },
  { s: 4.8, yaw: 45 },
  { s: 5.0, kp: 0.7, bar: 0.4, word: 0.5 },
  { s: 6.0, yaw: 45, x: 0.5, y: 0.36, z: 0.98, amb: 0.17, kp: 0.85, sx: 0.4, sp: 0.4, bar: 0, word: 0, back: 0.45, floor: 0.9 },
];

const fill = (keys: Key[]) => {
  let last = BASE;
  return keys.map((k) => ({ ...(last = { ...last, ...k }), s: k.s }));
};
const wide = fill(WIDE);
const tall = fill(TALL);
const FIELDS = Object.keys(BASE) as (keyof Pose)[];

export function poseAt(s: number, portrait: boolean): Pose {
  const keys = portrait ? tall : wide;
  let i = keys.findIndex((k) => k.s > s);
  if (i === 0) return keys[0];
  if (i < 0) return keys[keys.length - 1];
  const a = keys[i - 1];
  const b = keys[i];
  const t = (s - a.s) / (b.s - a.s);
  const e = t * t * (3 - 2 * t);
  const out = {} as Pose;
  for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * e;
  return out;
}

/** What the studio needs to know about each car. */
export interface FilmCar {
  slug: string;
  name: string;
  /** the lettering behind the car */
  word: string;
  views: { small: string; sharp?: string }[];
  /** photo frame, in the same units for every car */
  w: number; h: number;
  /** floor line inside the frame */
  base: number;
  /** folder with the motion between photos and the tyre contact lines */
  film: string;
  /** head lamps in the 45° photo */
  lamps?: [number, number, number, number];
  /** drawn without the close-ups, which the photo is too small for */
  small?: boolean;
}

/** Width of the largest photo frame: size 1 on the stage. */
export const REF_W = 889;

interface CarSet {
  sharp?: boolean;
  base: number;
  lamps: [number, number, number, number];
  /** a photo prepared for the film instead of the site's own (the E-Class one is cut without margins) */
  own?: { file: string; w: number; h: number };
}

const SETS: Record<string, CarSet> = {
  'toyota-alphard-40': { sharp: true, base: 0.93, lamps: [0.128, 0.42, 0.372, 0.455] },
  'toyota-alphard-30': { sharp: true, base: 0.94, lamps: [0.088, 0.44, 0.35, 0.462] },
  'mercedes-benz-sprinter': { sharp: true, base: 0.92, lamps: [0.06, 0.6, 0.29, 0.59] },
  'mercedes-benz-e-class-saloon': { base: 0.9, lamps: [0.1, 0.513, 0.258, 0.521], own: { file: 'v04.webp', w: 838, h: 334 } },
};

export function filmCar(v: Vehicle): FilmCar | null {
  const photos = vanPhotos[v.slug];
  const set = SETS[v.slug];
  if (!photos || !set) return null;
  const film = `/vehicles/${v.slug}/film`;
  return {
    slug: v.slug,
    name: v.name,
    word: v.model.split(' ')[0].toUpperCase(),
    views: set.own ? [{ small: `${film}/${set.own.file}` }] : photos.map((p, i) => ({ small: p.src, sharp: set.sharp ? `${film}/h${String(i).padStart(2, '0')}.webp` : undefined })),
    w: set.own?.w ?? photos[0].w,
    h: set.own?.h ?? photos[0].h,
    base: set.base,
    film,
    lamps: set.lamps,
    small: !set.sharp,
  };
}

/**
 * Where on the car each amenity is, in the side photo (yaw 90; the single photo for a car without a turn).
 * The labels themselves come from the back office; an amenity without a place here is simply not pointed at.
 */
type Spot = [number, number];
const PLACES: { match: RegExp; at: Record<string, Spot>; up?: boolean }[] = [
  { match: /Wi-?Fi/i, at: { 'toyota-alphard-40': [0.85, 0.055], 'toyota-alphard-30': [0.86, 0.065], 'mercedes-benz-sprinter': [0.33, 0.14], 'mercedes-benz-e-class-saloon': [0.6, 0.15] }, up: true },
  { match: /ซันรูฟ/, at: { 'toyota-alphard-40': [0.56, 0.075], 'mercedes-benz-e-class-saloon': [0.54, 0.16] }, up: true },
  { match: /ประตูสไลด์/, at: { 'toyota-alphard-30': [0.52, 0.43], 'toyota-alphard-40': [0.535, 0.405] } },
  { match: /ม่าน/, at: { 'toyota-alphard-40': [0.62, 0.2], 'toyota-alphard-30': [0.65, 0.22] }, up: true },
  { match: /เบาะนวด/, at: { 'toyota-alphard-40': [0.5, 0.52] } },
  { match: /ห้องโดยสารสูง/, at: { 'mercedes-benz-sprinter': [0.56, 0.13] }, up: true },
  { match: /ทีวี/, at: { 'mercedes-benz-sprinter': [0.5, 0.4] } },
  { match: /Ambient/i, at: { 'mercedes-benz-sprinter': [0.72, 0.33] } },
  { match: /จอควบคุม/, at: { 'toyota-alphard-40': [0.44, 0.3] } },
];

export interface Callout { label: string; u: number; v: number; up: boolean }

export function calloutsFor(v: Vehicle): Callout[] {
  return v.amenities.flatMap((label) => {
    const p = PLACES.find((x) => x.match.test(label));
    const at = p?.at[v.slug];
    return p && at ? [{ label, u: at[0], v: at[1], up: !!p.up }] : [];
  }).sort((a, b) => a.u - b.u);
}
