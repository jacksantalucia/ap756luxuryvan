import { vehicleThumb } from './fleet';
import { safeHref, type CmsEntry } from './siteContent';
import type { Vehicle } from './types';

/** A promotion from the CMS, taken apart so its price can be set large. Nothing is added to what staff wrote. */
export interface Promo {
  id: number;
  /** The whole title, for screen readers. */
  title: string;
  /** The title without its price. */
  lead: string;
  /** The words that belong to the price, e.g. "เริ่ม". */
  priceLabel: string;
  /** "฿3,100" or "20%"; empty when the title has none. */
  price: string;
  body: string | null;
  href: string;
  /** The vehicle named in the promotion, or the promotion's own picture. */
  car: string | null;
  carName: string;
  photo: string | null;
}

const PRICE = /\s*(ราคาเริ่มต้น|เริ่มต้นที่|เริ่มต้น|เริ่มที่|เริ่ม|เพียง|ส่วนลด|ลดทันที|ลด)?\s*(฿\s?[\d,]+|[\d,]+\s?บาท|\d+\s?%)\s*/;
const plain = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '');

export function readPromo(p: CmsEntry, fleet: Vehicle[]): Promo {
  const m = p.title.match(PRICE);
  const text = plain(`${p.title} ${p.body ?? ''}`);
  const v = fleet.find((f) => text.includes(plain(f.model)) || text.includes(plain(f.model.replace(/\s*VIP$/i, ''))));
  // A promotion for any vehicle shows the first one of the fleet that has a photo.
  const shown = v ?? fleet.find((f) => vehicleThumb(f.slug));
  return {
    id: p.id,
    title: p.title,
    lead: (m ? p.title.replace(PRICE, ' ').trim() : p.title) || p.title,
    priceLabel: m?.[1] ?? '',
    price: m ? m[2].replace(/฿\s/, '฿').replace(/^([\d,]+)\s?บาท$/, '฿$1').replace(/\s/g, '') : '',
    body: p.body,
    href: safeHref(p.link_url) ?? '/booking',
    car: vehicleThumb(shown?.slug),
    carName: v?.name ?? '',
    photo: safeHref(p.image_url) ?? null,
  };
}
