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
  /** The words that belong to the price, e.g. "เริ่ม", "from", "起". */
  priceLabel: string;
  /** The label comes behind the price ("20% off", "฿3,100 起"). */
  labelAfter?: boolean;
  /** "฿3,100" or "20%"; empty when the title has none. */
  price: string;
  body: string | null;
  href: string;
  /** The vehicle named in the promotion, or the promotion's own picture. */
  car: string | null;
  carName: string;
  photo: string | null;
}

/** A label, a price, a label: "เริ่ม ฿3,100", "from ฿3,100", "20% off", "3,100 baht", "低至 ฿3,100", "฿3,100 起". */
const PRICE = new RegExp(
  '\\s*(ราคาเริ่มต้น|เริ่มต้นที่|เริ่มต้น|เริ่มที่|เริ่ม|เพียง|ส่วนลด|ลดทันที|ลด|\\b(?:starting from|starts at|from|only|save)|仅需|仅|低至|起价|立减|优惠)?' +
  '\\s*(฿\\s?[\\d,]+|THB\\s?[\\d,]+|[\\d,]+\\s?(?:บาท|baht|THB|泰铢|铢)|\\d+\\s?%)' +
  '\\s*(off\\b|起)?\\s*',
  'i',
);
const plain = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '');

export function readPromo(p: CmsEntry, fleet: Vehicle[]): Promo {
  const m = p.title.match(PRICE);
  const text = plain(`${p.title} ${p.body ?? ''} ${p.thai ?? ''}`);
  const v = fleet.find((f) => text.includes(plain(f.model)) || text.includes(plain(f.model.replace(/\s*VIP$/i, ''))));
  // A promotion for any vehicle shows the first one of the fleet that has a photo.
  const shown = v ?? fleet.find((f) => vehicleThumb(f.slug));
  return {
    id: p.id,
    title: p.title,
    lead: (m ? p.title.replace(PRICE, ' ').trim() : p.title) || p.title,
    priceLabel: m?.[1] ?? m?.[3] ?? '',
    labelAfter: !!m && !m[1] && !!m[3],
    price: m ? m[2].replace(/^THB\s?/i, '฿').replace(/^([\d,]+)\s?(บาท|baht|THB|泰铢|铢)$/i, '฿$1').replace(/\s/g, '') : '',
    body: p.body,
    href: safeHref(p.link_url) ?? '/booking',
    car: vehicleThumb(shown?.slug),
    carName: v?.name ?? '',
    photo: safeHref(p.image_url) ?? null,
  };
}
