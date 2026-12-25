// Homepage Thai Journey band: one scene per province. Text, order and on/off come from the CMS
// (setting "thai_journey"); the painted art lives in components/home/ThaiJourney.tsx, keyed by `key`.
import type { Translations } from './i18n/content';

export interface JourneyStop {
  key: string;
  city: string;
  km: string | null;
  eyebrow: string | null;
  title: string;
  desc: string | null;
  perks: string[];
  translations?: Translations<Omit<JourneyStop, 'key' | 'translations'>>;
}

/** Built-in text, used when the site API is unreachable (the CMS defaults match it). */
export const DEFAULT_STOPS: JourneyStop[] = [
  {
    key: 'bangkok', city: 'กรุงเทพฯ', eyebrow: 'รับส่งสนามบิน', title: 'เริ่มต้นทริปจากหน้าประตูบ้าน', km: 'จุดเริ่มต้น',
    desc: 'รับตรงเวลาที่สุวรรณภูมิ ดอนเมือง อู่ตะเภา หรือหน้าโรงแรม คนขับรอรับพร้อมป้ายชื่อ',
    perks: ['รับส่งสนามบิน', 'รอรับพร้อมป้ายชื่อ', 'คนขับแต่งกายสุภาพ'],
  },
  {
    key: 'pattaya', city: 'พัทยา', eyebrow: 'ทะเลตะวันออก', title: 'ถึงพัทยาใน 2 ชั่วโมง', km: '~147 กม.',
    desc: 'นั่งสบายในห้องโดยสาร Alphard กับคนขับที่ชำนาญเส้นทาง พาถึงทะเลตะวันออกทันชมพระอาทิตย์ตก',
    perks: ['ประกันภัยชั้น 1', 'ติดตาม GPS ตลอดทาง', 'ชำนาญเส้นทาง'],
  },
  {
    key: 'khaoyai', city: 'เขาใหญ่', eyebrow: 'ขุนเขาและผืนป่า', title: 'สูดอากาศดีที่เขาใหญ่', km: '~180 กม.',
    desc: 'เหมารถรายวันเที่ยวเขาใหญ่ ผืนป่ามรดกโลก ปล่อยเรื่องทางขึ้นเขาให้คนขับ แล้วนั่งชมวิวได้เต็มที่',
    perks: ['เหมารายวัน', 'ทริปส่วนตัว', 'ราคารวมคนขับและน้ำมัน'],
  },
  {
    key: 'huahin', city: 'หัวหิน', eyebrow: 'ทริปครอบครัว', title: 'วันพักผ่อนริมทะเลหัวหิน', km: '~200 กม.',
    desc: 'เหมารถรายวัน แวะเที่ยวได้ตามใจ ทั้งครอบครัวพร้อมกระเป๋าเต็มคันก็ยังนั่งสบาย',
    perks: ['เหมารายวัน', 'รถสะอาด ฆ่าเชื้อทุกเที่ยว', 'ทริปครอบครัว · กอล์ฟ'],
  },
  {
    key: 'chiangmai', city: 'เชียงใหม่', eyebrow: 'ขึ้นเหนือ', title: 'ทางไกลแค่ไหนก็นั่งสบาย', km: '~700 กม.',
    desc: 'ไปได้ทั่วไทย ถึงดอยใต้ฟ้าเต็มดาว ประเมินราคาอัตโนมัติ รู้ราคาก่อนจอง',
    perks: ['ไปได้ทั่วไทย', 'ราคาโปร่งใส', 'ไม่มีค่าใช้จ่ายแอบแฝง'],
  },
];
