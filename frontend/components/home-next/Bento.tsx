import Link from 'next/link';
import type { CSSProperties } from 'react';
import { IconBriefcase, IconNext, IconPalm, IconPlane, IconShield, IconSmile, IconSparkle, IconTag } from '@/components/Icons';

/**
 * Services + "why us" as one bento grid. Every tile carries a small moving picture of what it
 * promises, drawn with CSS/SVG only (no images, no JS): a van moving along a
 * route, a price that rolls up when the tile scrolls in (.in comes from HnMotion), light sweeps.
 * Text is the current homepage's.
 */

function Rolling({ value }: { value: number }) {
  const text = value.toLocaleString('th-TH');
  return (
    <span className="hn-roll" aria-label={`฿${text}`}>
      ฿
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="hn-digit" style={{ '--d': ch, '--i': i } as CSSProperties} aria-hidden="true">
            <i>
              {'0123456789'.split('').map((n) => (
                <b key={n}>{n}</b>
              ))}
            </i>
          </span>
        ) : (
          <span key={i} aria-hidden="true">{ch}</span>
        ),
      )}
    </span>
  );
}

export default function Bento({ fromPrice }: { fromPrice: number }) {
  return (
    <div className="hn-bento">
      {/* Airport: wide tile */}
      <Link href="/booking?service=airport" className="hn-tile hn-t-air">
        <div className="hn-tile-top">
          <span className="hn-ico"><IconPlane size={22} /></span>
          <span className="hn-tag">รับส่งสนามบิน</span>
        </div>
        <h3>รอรับพร้อมป้ายชื่อ</h3>
        <p className="mut small">สุวรรณภูมิ ดอนเมือง อู่ตะเภา ทั้งรับและส่ง</p>
        <span className="hn-go">จองรับส่งสนามบิน <IconNext size={14} /></span>
      </Link>

      {/* GPS: a van moving along a route */}
      <div className="hn-tile hn-t-gps">
        <svg className="hn-route" viewBox="0 0 320 110" aria-hidden="true">
          <defs>
            <linearGradient id="hnRouteGrad" x1="0" x2="1">
              <stop offset="0" stopColor="#e02438" stopOpacity=".15" />
              <stop offset="1" stopColor="#ff5a68" />
            </linearGradient>
          </defs>
          <path id="hnRoutePath" d="M14 88 C 70 88, 74 30, 130 34 S 196 92, 248 64 S 300 22, 306 20" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="10" strokeLinecap="round" />
          <path d="M14 88 C 70 88, 74 30, 130 34 S 196 92, 248 64 S 300 22, 306 20" fill="none" stroke="url(#hnRouteGrad)" strokeWidth="2.5" strokeDasharray="5 7" className="hn-route-dash" />
          <circle cx="14" cy="88" r="5" fill="#fff" />
          <circle cx="306" cy="20" r="6" fill="#e02438" />
          <circle cx="306" cy="20" r="6" fill="none" stroke="#e02438" className="hn-pulse" />
          <g>
            <circle r="9" fill="rgba(224,36,56,.25)" />
            <circle r="4.5" fill="#fff" />
            <animateMotion dur="7s" repeatCount="indefinite" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="linear">
              <mpath href="#hnRoutePath" />
            </animateMotion>
          </g>
        </svg>
        <div>
          <h3>ติดตาม GPS ตลอดการเดินทาง</h3>
          <p className="mut small">ทีมงานเห็นตำแหน่งรถทุกนาที ปลอดภัยทุกกิโลเมตร</p>
        </div>
      </div>

      {/* Transparent price: rolls up on scroll-in */}
      <Link href="/booking" className="hn-tile hn-t-price">
        <span className="hn-ico sm"><IconTag size={18} /></span>
        <div className="hn-price">
          <small>เริ่มต้น</small>
          <Rolling value={fromPrice} />
        </div>
        <p className="mut small">ประเมินราคาอัตโนมัติ ไม่มีค่าใช้จ่ายแอบแฝง</p>
      </Link>

      <div className="hn-tile hn-t-mini">
        <span className="hn-ico sm"><IconSmile size={18} /></span>
        <h3>คนขับสุภาพ</h3>
        <p className="mut small">แต่งกายเรียบร้อย ชำนาญเส้นทาง</p>
      </div>

      <Link href="/booking?service=business" className="hn-tile hn-t-mini hn-t-link">
        <span className="hn-ico sm"><IconBriefcase size={18} /></span>
        <h3>งานธุรกิจ</h3>
        <p className="mut small">รับรองลูกค้า VIP ประชุม สัมมนา</p>
        <span className="hn-go">จอง <IconNext size={14} /></span>
      </Link>

      <Link href="/booking?service=private" className="hn-tile hn-t-mini hn-t-link">
        <span className="hn-ico sm"><IconPalm size={18} /></span>
        <h3>ทริปส่วนตัว</h3>
        <p className="mut small">เที่ยวต่างจังหวัด เหมารายวัน ทั่วไทย</p>
        <span className="hn-go">จอง <IconNext size={14} /></span>
      </Link>

      <div className="hn-tile hn-t-mini hn-t-clean">
        <span className="hn-ico sm"><IconSparkle size={18} /></span>
        <h3>รถสะอาด</h3>
        <p className="mut small">ฆ่าเชื้อทุกเที่ยว เช็กสภาพตามระยะ</p>
      </div>

      <div className="hn-tile hn-t-mini hn-t-shield">
        <span className="hn-ico sm"><IconShield size={18} /></span>
        <h3>ประกันภัยชั้น 1</h3>
        <p className="mut small">อุ่นใจทุกการเดินทาง</p>
      </div>
    </div>
  );
}
