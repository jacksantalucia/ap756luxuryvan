import type { SiteContent } from '../siteContent';
import type { Vehicle } from '../types';
import type { Lang } from './config';
import { fill } from './text';

/**
 * Content staff write in the back office (vehicles, headline, Thai Journey, promotions, announcements, FAQ) in the
 * visitor's language: the translation staff entered, else the one built in here for this exact Thai text, else the Thai.
 * A text staff change in Thai therefore never keeps an old translation from this list.
 */
export type Translations<T> = Partial<Record<Exclude<Lang, 'th'>, Partial<T> | null>> | null;

/** Thai, English, Simplified Chinese. "{n}" stands for a number. */
const PHRASES: [th: string, en: string, zh: string][] = [
  // Vehicles (VehicleSeeder.php and the ones added in the back office)
  ['First Class on the road สำหรับกรุ๊ปผู้บริหาร', 'First class on the road for executive groups', '为高管团队准备的陆上头等舱'],
  [
    'ห้องโดยสารสูงโปร่ง ยืนได้สบาย เบาะ Captain Seat หนังแท้ ไฟ Ambient Light ทีวีและระบบเสียงคุณภาพ เหมาะกับคณะผู้บริหาร งานสัมมนา และทริปครอบครัวใหญ่',
    'A tall, airy cabin you can stand up in, genuine leather captain seats, ambient lighting, TV and a quality sound system. Ideal for executive groups, seminars and big family trips.',
    '车厢高大宽敞，可舒适站立；真皮 Captain Seat 航空座椅、氛围灯、电视和优质音响。适合高管团队、研讨会和大家庭出游。',
  ],
  ['Executive Lounge รุ่นล่าสุด หรูระดับเฟิร์สคลาส', 'The latest Executive Lounge, first-class luxury', '最新款 Executive Lounge，头等舱级豪华'],
  [
    'Alphard โฉมใหม่ล่าสุด เบาะ Executive Lounge ปรับไฟฟ้าพร้อมระบบนวด ห้องโดยสารเงียบพิเศษ หลังคาซันรูฟคู่ เหมาะกับ VIP รับส่งสนามบินและงานธุรกิจระดับสูง',
    'The newest Alphard, with powered Executive Lounge seats and massage, an extra-quiet cabin and a twin sunroof. Ideal for VIPs, airport transfers and high-level business.',
    '最新一代 Alphard，电动调节 Executive Lounge 座椅带按摩功能，车厢格外安静，配双天窗。适合 VIP 机场接送和高端商务。',
  ],
  ['หรูหรา นุ่มนวล คุ้มค่าที่สุดในระดับ VIP', 'Luxurious and smooth, the best value in VIP class', '豪华平稳，VIP 级别中最超值'],
  [
    'เบาะ Pilot Seat ปรับไฟฟ้าพร้อมที่พักขา ห้องโดยสารกว้าง ช่วงล่างนุ่มนวล เหมาะกับรับส่งสนามบิน ทริปครอบครัว และลูกค้าองค์กร',
    'Powered pilot seats with leg rests, a wide cabin and a smooth ride. Ideal for airport transfers, family trips and corporate customers.',
    '电动调节 Pilot Seat 座椅配腿托，车厢宽敞，行驶平稳。适合机场接送、家庭出游和企业客户。',
  ],
  ['ความสะดวกสบายเฉพาะบุคคลที่ออกแบบมาอย่างสมบูรณ์แบบ: E-Class', 'Personal comfort, perfectly designed: the E-Class', '完美设计的个人舒适体验：E-Class'],
  ['บันทึกความบันเทิงและความสะดวกสบายตามความต้องการของคุณโดยเฉพาะ', 'Entertainment and comfort set just the way you like them', '按您的喜好专属设定的娱乐与舒适'],
  ['Flagship', 'Flagship', '旗舰'],
  ['ใหม่ล่าสุด', 'Latest', '最新款'],
  ['ยอดนิยม', 'Popular', '人气之选'],
  ['คุ้มค่า', 'Great value', '超值'],
  ['ทีวี + ระบบเสียง', 'TV + sound system', '电视 + 音响'],
  ['Ambient Light', 'Ambient light', '氛围灯'],
  ['ตู้เย็นมินิบาร์', 'Minibar fridge', '迷你冰箱'],
  ['น้ำดื่ม', 'Drinking water', '饮用水'],
  ['ผ้าเย็น', 'Cold towels', '冰毛巾'],
  ['ช่องชาร์จทุกที่นั่ง', 'Charging port at every seat', '每座均有充电口'],
  ['ห้องโดยสารสูงยืนได้', 'Stand-up cabin', '可站立的高顶车厢'],
  ['เบาะนวด', 'Massage seats', '按摩座椅'],
  ['ซันรูฟคู่', 'Twin sunroof', '双天窗'],
  ['ม่านไฟฟ้า', 'Powered curtains', '电动窗帘'],
  ['จอควบคุมส่วนตัว', 'Personal control screen', '个人控制屏'],
  ['ช่องชาร์จ', 'Charging ports', '充电口'],
  ['ประตูสไลด์ไฟฟ้า', 'Powered sliding doors', '电动侧滑门'],
  ['ม่านบังแดด', 'Sunshades', '遮阳帘'],
  // Seats (SeatLayout.php)
  ['คนขับมืออาชีพ', 'Professional driver', '专业司机'],
  ['เบาะหน้าข้างคนขับ', 'Front passenger seat', '副驾驶座'],
  ['เบาะแถวหลัง', 'Rear row seat', '后排座椅'],
  ['VIP Captain Seat', 'VIP Captain Seat', 'VIP 航空座椅 (Captain Seat)'],
  ['Executive Lounge Seat', 'Executive Lounge Seat', 'Executive Lounge 座椅'],
  ['Pilot Seat', 'Pilot Seat', '航空座椅 (Pilot Seat)'],
  ['ใบขับขี่สาธารณะ', 'Public transport driving licence', '持公共运输驾照'],
  ['แต่งกายสุภาพ', 'Neatly dressed', '着装得体'],
  ['เข็มขัดนิรภัย 3 จุด', '3-point seat belt', '三点式安全带'],
  ['ช่องชาร์จ USB', 'USB charging port', 'USB 充电口'],
  ['เบาะหนังแท้', 'Genuine leather', '真皮座椅'],
  ['ปรับเอนได้', 'Reclines', '可调节靠背'],
  ['ที่วางแขน', 'Armrests', '扶手'],
  ['ปรับเอนไฟฟ้า + ที่พักขา', 'Powered recline + leg rest', '电动靠背 + 腿托'],
  ['ระบบนวด', 'Massage', '按摩功能'],
  ['เบาะทำความร้อน/เย็น', 'Heated / cooled seat', '座椅加热/通风'],
  ['โต๊ะพับในตัว', 'Built-in folding table', '内置折叠桌'],
  ['ปรับเอนไฟฟ้า', 'Powered recline', '电动靠背'],
  ['ที่พักขาไฟฟ้า', 'Powered leg rest', '电动腿托'],
  ['เบาะหนัง', 'Leather seat', '皮质座椅'],
  ['ที่วางแขนพับได้', 'Folding armrests', '可折叠扶手'],
  ['ช่องแอร์ส่วนตัว', 'Personal air vent', '独立空调出风口'],
  // Headline
  ['เช่ารถตู้ VIP พร้อมคนขับ', 'VIP van hire with driver', 'VIP 商务包车 含司机'], // = home.heroTitle on one line
  [
    'รับส่งสนามบิน งานธุรกิจ และทริปส่วนตัว รถสะอาด คนขับมืออาชีพ',
    'Airport transfers, business travel and private trips. Clean vehicles, professional drivers.',
    '机场接送、商务出行、私人行程。车辆整洁，司机专业。',
  ],
  // Thai Journey (lib/journey.ts)
  ['กรุงเทพฯ', 'Bangkok', '曼谷'],
  ['พัทยา', 'Pattaya', '芭提雅'],
  ['เขาใหญ่', 'Khao Yai', '考艾'],
  ['หัวหิน', 'Hua Hin', '华欣'],
  ['เชียงใหม่', 'Chiang Mai', '清迈'],
  ['จุดเริ่มต้น', 'Starting point', '起点'],
  ['~{n} กม.', '~{n} km', '约 {n} 公里'],
  ['รับส่งสนามบิน', 'Airport transfer', '机场接送'],
  ['เริ่มต้นทริปจากหน้าประตูบ้าน', 'Your trip starts at your door', '从家门口开始您的旅程'],
  [
    'รับตรงเวลาที่สุวรรณภูมิ ดอนเมือง อู่ตะเภา หรือหน้าโรงแรม คนขับรอรับพร้อมป้ายชื่อ',
    'On-time pickup at Suvarnabhumi, Don Mueang, U-Tapao or your hotel. Your driver waits with a name sign.',
    '素万那普、廊曼、乌塔堡机场或酒店门口准时接车，司机举牌等候。',
  ],
  ['รอรับพร้อมป้ายชื่อ', 'Met with a name sign', '举牌接机'],
  ['คนขับแต่งกายสุภาพ', 'Neatly dressed driver', '司机着装得体'],
  ['ทะเลตะวันออก', 'The eastern seaboard', '东部海岸'],
  ['ถึงพัทยาใน 2 ชั่วโมง', 'Pattaya in 2 hours', '2 小时到芭提雅'],
  [
    'นั่งสบายในห้องโดยสาร Alphard กับคนขับที่ชำนาญเส้นทาง พาถึงทะเลตะวันออกทันชมพระอาทิตย์ตก',
    'Sit back in an Alphard with a driver who knows the way, and reach the eastern seaside in time for sunset.',
    '舒适地坐在 Alphard 车厢里，由熟悉路线的司机带您抵达东部海边，赶上看日落。',
  ],
  ['ประกันภัยชั้น 1', 'First-class insurance', '一级车险'],
  ['ติดตาม GPS ตลอดทาง', 'GPS tracking all the way', '全程 GPS 定位'],
  ['ชำนาญเส้นทาง', 'Knows the route', '熟悉路线'],
  ['ขุนเขาและผืนป่า', 'Mountains and forest', '群山与森林'],
  ['สูดอากาศดีที่เขาใหญ่', 'Fresh air in Khao Yai', '到考艾呼吸清新空气'],
  [
    'เหมารถรายวันเที่ยวเขาใหญ่ ผืนป่ามรดกโลก ปล่อยเรื่องทางขึ้นเขาให้คนขับ แล้วนั่งชมวิวได้เต็มที่',
    'Hire by the day to explore Khao Yai, a World Heritage forest. Leave the mountain road to the driver and enjoy the view.',
    '按日包车游览世界遗产森林考艾。山路交给司机，您尽情欣赏风景。',
  ],
  ['เหมารายวัน', 'Daily hire', '按日包车'],
  ['ทริปส่วนตัว', 'Private trip', '私人行程'],
  ['ราคารวมคนขับและน้ำมัน', 'Driver and fuel included', '价格含司机和油费'],
  ['ทริปครอบครัว', 'Family trip', '家庭出游'],
  ['วันพักผ่อนริมทะเลหัวหิน', 'A day by the sea in Hua Hin', '华欣海边度假日'],
  [
    'เหมารถรายวัน แวะเที่ยวได้ตามใจ ทั้งครอบครัวพร้อมกระเป๋าเต็มคันก็ยังนั่งสบาย',
    'Hire by the day and stop wherever you like. Room for the whole family and all the luggage.',
    '按日包车，想停就停。全家人加上满车行李，依然坐得舒适。',
  ],
  ['รถสะอาด ฆ่าเชื้อทุกเที่ยว', 'Clean van, disinfected for every trip', '车辆整洁，每趟消毒'],
  ['ทริปครอบครัว · กอล์ฟ', 'Family trips · golf', '家庭出游 · 高尔夫'],
  ['ขึ้นเหนือ', 'Heading north', '一路向北'],
  ['ทางไกลแค่ไหนก็นั่งสบาย', 'Comfortable, however far', '路途再远也舒适'],
  [
    'ไปได้ทั่วไทย ถึงดอยใต้ฟ้าเต็มดาว ประเมินราคาอัตโนมัติ รู้ราคาก่อนจอง',
    'Anywhere in Thailand, up to the mountains under a sky full of stars. Automatic estimate, so you know the price before you book.',
    '走遍泰国，直到繁星满天的山间。自动估价，预订前就知道价格。',
  ],
  ['ไปได้ทั่วไทย', 'Anywhere in Thailand', '走遍泰国'],
  ['ราคาโปร่งใส', 'Clear prices', '价格透明'],
  ['ไม่มีค่าใช้จ่ายแอบแฝง', 'No hidden charges', '没有隐藏费用'],
  // Promotions
  ['รับส่งสุวรรณภูมิ เริ่ม ฿{n}', 'Suvarnabhumi transfer from ฿{n}', '素万那普机场接送 ฿{n} 起'],
  ['Toyota ALPHARD 30 พร้อมคนขับ ค่าทางด่วนตามจริง', 'Toyota ALPHARD 30 with driver, expressway tolls charged as actual', 'Toyota ALPHARD 30 含司机，高速费按实际收取'],
];

const exact = new Map(PHRASES.map((p) => [p[0], p]));
const withNumber = PHRASES.filter((p) => p[0].includes('{n}')).map((p) => ({
  re: new RegExp(`^${p[0].replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{n}', '(?<n>[\\d,.]+)')}$`),
  p,
}));

/** The built-in translation of a Thai text; undefined when there is none. */
export function phrase(text: string | null | undefined, lang: Exclude<Lang, 'th'>): string | undefined {
  const s = text?.trim().replace(/\s+/g, ' ');
  if (!s) return undefined;
  const i = lang === 'en' ? 1 : 2;
  const hit = exact.get(s);
  if (hit) return hit[i];
  for (const { re, p } of withNumber) {
    const m = s.match(re);
    if (m) return fill(p[i], m.groups);
  }
  return undefined;
}

/**
 * `keys` of `item` in the language. What is empty in Thai stays empty: staff took it away. A list from staff counts only
 * while it has as many entries as the Thai one, else each entry is looked up in the built-in list.
 */
function localize<T extends { translations?: Translations<object> }>(item: T, keys: (keyof T)[], lang: Lang): T {
  const { translations, ...rest } = item;
  const out = rest as T; // the page gets one language only
  if (lang === 'th') return out;
  const staff = (translations?.[lang] ?? {}) as Partial<T>;
  for (const k of keys) {
    const mine = staff[k];
    const thai = out[k];
    if (!thai) continue;
    if (Array.isArray(thai)) out[k] = (Array.isArray(mine) && mine.length === thai.length ? mine : thai.map((x: string) => phrase(x, lang) ?? x)) as T[keyof T];
    else out[k] = (mine || phrase(thai as string | null, lang) || thai) as T[keyof T];
  }
  return out;
}

export function localizeVehicle(v: Vehicle, lang: Lang): Vehicle {
  const out = localize(v, ['tagline', 'description', 'badge', 'amenities'], lang);
  if (lang === 'th') return out;
  const say = (s: string) => phrase(s, lang) ?? s;
  return { ...out, seat_layout: v.seat_layout.map((row) => row.map((s) => ({ ...s, ...(s.name && { name: say(s.name) }), ...(s.f && { f: s.f.map(say) }) }))) };
}

export function localizeSite(c: SiteContent, lang: Lang): SiteContent {
  const entries = (list: SiteContent['faqs']) => list.map((x) => localize(x, ['title', 'body'], lang));
  return {
    ...c,
    hero: localize(c.hero, ['eyebrow', 'title', 'subtitle'], lang),
    announcements: entries(c.announcements),
    promotions: entries(c.promotions).map((x, i) => (lang === 'th' ? x : { ...x, thai: `${c.promotions[i].title} ${c.promotions[i].body ?? ''}` })),
    faqs: entries(c.faqs),
    thai_journey: { scenes: c.thai_journey.scenes.map((s) => localize(s, ['city', 'km', 'eyebrow', 'title', 'desc', 'perks'], lang)) },
  };
}
