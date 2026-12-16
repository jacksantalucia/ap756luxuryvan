import { DEFAULT_STOPS, type JourneyStop } from './journey';
import { site } from './site';

/** Content managed in the back-office CMS (contacts, hero text, announcements, FAQ). */
export interface SiteContact {
  phones: { label: string; tel: string }[];
  facebook: string | null;
  line_id: string | null;
  line_url: string | null;
  whatsapp: string | null;
  wechat_id: string | null;
  email: string | null;
}
export interface CmsEntry {
  id: number;
  title: string;
  body: string | null;
  link_url: string | null;
  image_url: string | null;
}
export interface SiteContent {
  contact: SiteContact;
  hero: { eyebrow: string | null; title: string | null; subtitle: string | null };
  announcements: CmsEntry[];
  promotions: CmsEntry[];
  faqs: CmsEntry[];
  /** Homepage Thai Journey band: the province scenes to show, in order (empty = band hidden). */
  thai_journey: { scenes: JourneyStop[] };
}

export const fallbackContent: SiteContent = {
  contact: {
    phones: site.phones,
    facebook: site.contacts.facebook,
    line_id: site.contacts.lineId,
    line_url: site.contacts.line,
    whatsapp: site.contacts.whatsapp,
    wechat_id: site.contacts.wechatId,
    email: null,
  },
  hero: { eyebrow: null, title: null, subtitle: null },
  announcements: [],
  promotions: [],
  faqs: [],
  thai_journey: { scenes: DEFAULT_STOPS },
};

/** Only allow site-relative or http(s) links from CMS content. */
export const safeHref = (u: string | null | undefined) => (u && /^(\/(?!\/)|https?:\/\/)/.test(u) ? u : undefined);
