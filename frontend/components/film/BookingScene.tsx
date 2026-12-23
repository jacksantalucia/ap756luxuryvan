'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { presetLocation, type LocationValue } from '@/components/LocationField';
import { api, ApiError } from '@/lib/api';
import { googleMapsPinUrl, parseMapsLinkLocally } from '@/lib/maps';
import { baht, estimate, roadDistanceKm } from '@/lib/pricing';
import { AIRPORTS, driveTime, type Destination } from '@/lib/routes';
import { saveTripDraft } from '@/lib/tripDraft';
import type { LatLng, Quote, ServiceType, Vehicle } from '@/lib/types';
import Magnetic from './Magnetic';
import Roll from './Roll';
import TripPinMap, { type End } from './TripPinMap';

const day = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(Date.now() + offset * 86_400_000));
const thaiDate = (d: string) => (d ? new Intl.DateTimeFormat('th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)) : 'เลือกวัน');
const PINNED = 'หมุดที่ปักบนแผนที่';
const nearAirport = (p: LatLng | null) => !!p && AIRPORTS.some((a) => roadDistanceKm(a, p) < 4);

type Open = End | 'vehicle' | null;

/** The booking as one sentence whose words can be changed, a map to pin both ends, and the price with every line shown. */
export default function BookingScene({ vehicles, vehicle, onVehicle, destinations, phone, lineUrl }: {
  vehicles: Vehicle[];
  vehicle: Vehicle;
  onVehicle: (slug: string) => void;
  destinations: Destination[];
  phone: { tel: string; label: string };
  lineUrl: string | null;
}) {
  const router = useRouter();
  const first = destinations.find((d) => d.key === 'pattaya') ?? destinations[0];
  const [pickup, setPickup] = useState<LocationValue>(() => presetLocation({ name: AIRPORTS[0].name, coords: { lat: AIRPORTS[0].lat, lng: AIRPORTS[0].lng } }, false));
  const [dropoff, setDropoff] = useState<LocationValue>(() => presetLocation(first ? { name: first.city, coords: { lat: first.lat, lng: first.lng } } : null, true));
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [people, setPeople] = useState(2);
  const [open, setOpen] = useState<Open>(null);
  const [setting, setSetting] = useState<End>('pickup');
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [state, setState] = useState<'wait' | 'ready' | 'offline'>('wait');
  const [problem, setProblem] = useState('');
  const most = Math.max(...vehicles.map((v) => v.seats));

  // The date depends on the visitor's clock, so it is filled in after the page is up.
  useEffect(() => setDate(day(1)), []);

  const pickupAt = date && time ? `${date}T${time}:00+07:00` : '';
  const service: ServiceType = nearAirport(pickup.coords) || nearAirport(dropoff.coords) ? 'airport' : 'private';
  const tooSoon = !!pickupAt && new Date(pickupAt).getTime() < Date.now() + 2 * 3_600_000;

  useEffect(() => {
    if (!pickupAt) return;
    let live = true;
    const t = setTimeout(async () => {
      setState((s) => (s === 'ready' ? s : 'wait'));
      try {
        const { quotes: list } = await api.quote({ service_type: service, rental_type: 'transfer', pickup_at: pickupAt, return_at: null, passengers: people, pickup: pickup.coords, dropoff: dropoff.coords });
        if (!live) return;
        setQuotes(Object.fromEntries(list.map((q) => [q.vehicle, q])));
        setState('ready');
      } catch (e) {
        if (!live || (e instanceof ApiError && e.status === 422)) return;
        setQuotes(Object.fromEntries(vehicles.map((v) => [v.slug, estimate(v, 'transfer', service, new Date(pickupAt), null, pickup.coords, dropoff.coords, people)])));
        setState('offline');
      }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [service, pickupAt, people, pickup.coords, dropoff.coords, vehicles]);

  useEffect(() => setProblem(''), [pickup, dropoff, date, time, people, vehicle]);

  const quote = quotes[vehicle.slug];
  const fits = vehicle.seats >= people;
  const km = quote?.distance_km ?? null;

  const pin = (end: End, at: LatLng) => {
    const set = end === 'pickup' ? setPickup : setDropoff;
    // A typed address stays; a preset's name would no longer be true for the new spot.
    set((v) => ({ address: v.preset || !v.address ? PINNED : v.address, mapUrl: googleMapsPinUrl(at), coords: at, approximate: false }));
    setSetting(end);
  };

  const go = () => {
    if (!pickup.address.trim() || !dropoff.address.trim()) { setProblem('กรุณาเลือกจุดรับและจุดส่ง'); setOpen(!pickup.address.trim() ? 'pickup' : 'dropoff'); return; }
    if (!pickupAt) { setProblem('กรุณาเลือกวันและเวลารับ'); return; }
    if (tooSoon) { setProblem('กรุณาจองล่วงหน้าอย่างน้อย 2 ชั่วโมง'); return; }
    if (!fits) { setProblem(`${vehicle.model} นั่งได้ ${vehicle.seats} คน กรุณาเลือกรุ่นอื่น`); setOpen('vehicle'); return; }
    const saved = saveTripDraft({ service, pickup, dropoff, date, time, passengers: people, vehicle: vehicle.slug });
    router.push(saved ? '/booking?draft=1' : `/booking?vehicle=${encodeURIComponent(vehicle.slug)}`);
  };

  const toggle = (k: Exclude<Open, null>) => {
    setOpen((o) => (o === k ? null : k));
    if (k !== 'vehicle') setSetting(k);
  };
  const placeName = (v: LocationValue) => v.address.trim() || 'เลือกสถานที่';

  return (
    <section className="fm-book" id="book" aria-labelledby="fm-book-h">
      <h2 id="fm-book-h" className="fm-book-h">จองการเดินทาง</h2>

      <div className="fm-say">
        <div className="fm-row">
          <span>รับที่</span>
          <button type="button" className="fm-word" aria-expanded={open === 'pickup'} aria-label={`จุดรับ ${placeName(pickup)} แตะเพื่อเปลี่ยน`} onClick={() => toggle('pickup')}>{placeName(pickup)}</button>
        </div>
        {open === 'pickup' && <PlaceEditor end="pickup" value={pickup} onChange={setPickup} destinations={destinations} onDone={() => setOpen(null)} />}

        <div className="fm-row">
          <span>ส่งที่</span>
          <button type="button" className="fm-word" aria-expanded={open === 'dropoff'} aria-label={`จุดส่ง ${placeName(dropoff)} แตะเพื่อเปลี่ยน`} onClick={() => toggle('dropoff')}>{placeName(dropoff)}</button>
        </div>
        {open === 'dropoff' && <PlaceEditor end="dropoff" value={dropoff} onChange={setDropoff} destinations={destinations} onDone={() => setOpen(null)} />}

        <div className="fm-row">
          <span className="fm-pair"><span>วันที่</span>
          <label className="fm-word fm-native"><span aria-hidden="true">{thaiDate(date)}</span><input type="date" aria-label="วันที่รับ" min={day(0)} value={date} onChange={(e) => setDate(e.target.value)} onClick={(e) => openPicker(e.currentTarget)} /></label></span>
          <span className="fm-pair"><span>เวลา</span>
          <label className="fm-word fm-native"><span aria-hidden="true">{time ? `${time} น.` : 'เลือกเวลา'}</span><input type="time" aria-label="เวลารับ" value={time} onChange={(e) => setTime(e.target.value)} onClick={(e) => openPicker(e.currentTarget)} /></label></span>
        </div>

        <div className="fm-row">
          <span>เดินทาง</span>
          <span className="fm-count">
            <button type="button" aria-label="ลดผู้โดยสาร" disabled={people <= 1} onClick={() => setPeople((n) => n - 1)}>−</button>
            <output aria-live="polite">{people}</output>
            <button type="button" aria-label="เพิ่มผู้โดยสาร" disabled={people >= most} onClick={() => setPeople((n) => n + 1)}>+</button>
          </span>
          <span>คน</span>
        </div>

        <div className="fm-row">
          <span>ด้วย</span>
          <button type="button" className="fm-word latin" aria-expanded={open === 'vehicle'} aria-label={`รุ่นรถ ${vehicle.name} แตะเพื่อเปลี่ยน`} onClick={() => toggle('vehicle')}>{vehicle.model}</button>
        </div>
        {(open === 'vehicle' || !fits) && (
          <div className="fm-edit fm-cars" role="radiogroup" aria-label="รุ่นรถ">
            {vehicles.map((v) => {
              const ok = v.seats >= people;
              return (
                <button key={v.slug} type="button" role="radio" aria-checked={v.slug === vehicle.slug} disabled={!ok} onClick={() => { onVehicle(v.slug); setOpen(null); }}>
                  <b>{v.model}</b>
                  <span>{ok ? `${v.seats} ที่นั่ง` : `นั่งได้ ${v.seats} คน`}</span>
                  <i>{quotes[v.slug] ? baht(quotes[v.slug].total) : '…'}</i>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="fm-mapbox">
        <div className="fm-setting" role="group" aria-label="หมุดที่กำลังปัก">
          <span>แตะแผนที่เพื่อปัก</span>
          <button type="button" aria-pressed={setting === 'pickup'} onClick={() => setSetting('pickup')}>จุดรับ</button>
          <button type="button" aria-pressed={setting === 'dropoff'} onClick={() => setSetting('dropoff')}>จุดส่ง</button>
        </div>
        <TripPinMap pickup={pickup.coords} dropoff={dropoff.coords} setting={setting} onPin={pin} />
        {km !== null && <p className="fm-dist">ระยะทางประมาณ {Math.round(km).toLocaleString('th-TH')} กม. ใช้เวลาราว {driveTime(km)}</p>}
      </div>

      <div className="fm-price" aria-live="polite">
        {quote ? (
          <>
            <dl className="fm-ledger">
              {quote.lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd>{baht(l.amount)}</dd></div>)}
            </dl>
            <div className="fm-total">
              <span>รวมประมาณการ</span>
              <strong><Roll value={quote.total} prefix="฿" /></strong>
            </div>
            <p className="fm-dep">จ่ายมัดจำ {quote.deposit_percent}% เป็นเงิน {baht(quote.deposit)} เพื่อจอง หรือจ่ายเต็มจำนวน</p>
            {quote.notes.map((n) => <p key={n} className="fm-dep">{n}</p>)}
            {state === 'offline' && <p className="fm-dep">เชื่อมต่อระบบราคาไม่ได้ ตัวเลขนี้คำนวณในเครื่องของคุณ</p>}
          </>
        ) : <p className="fm-dep">กำลังคำนวณราคา…</p>}
        {(problem || tooSoon) && <p className="fm-bad" role="alert">{problem || 'กรุณาจองล่วงหน้าอย่างน้อย 2 ชั่วโมง'}</p>}
        <Magnetic><button type="button" className="fm-cta solid" onClick={go}>ไปกรอกชื่อและเบอร์โทร</button></Magnetic>
      </div>

      <footer className="fm-end">
        <p>
          <a href={`tel:${phone.tel}`}>โทร {phone.label}</a>
          {lineUrl && <a href={lineUrl} target="_blank" rel="noopener noreferrer">LINE</a>}
          <Link href="/">หน้าแรก</Link>
        </p>
        <p>ต้นแบบในหน้าทดลอง ยังไม่แสดงบนเว็บจริง</p>
      </footer>
    </section>
  );
}

const openPicker = (el: HTMLInputElement) => { try { el.showPicker?.(); } catch { /* the field still works by typing */ } };

function PlaceEditor({ end, value, onChange, destinations, onDone }: {
  end: End;
  value: LocationValue;
  onChange: (v: LocationValue) => void;
  destinations: Destination[];
  onDone: () => void;
}) {
  const [status, setStatus] = useState('');
  const latest = useRef(value);
  latest.current = value;
  const places = useMemo(() => [...AIRPORTS.map((a) => ({ name: a.name, coords: { lat: a.lat, lng: a.lng }, rough: false })), ...destinations.map((d) => ({ name: d.city, coords: { lat: d.lat, lng: d.lng }, rough: true }))], [destinations]);

  const type = (text: string) => {
    if (/https?:\/\//.test(text)) { link(text); return; }
    // Once the text no longer names the preset, its pin would be wrong.
    if (value.preset && !text.includes(value.preset)) onChange({ address: text, mapUrl: '', coords: null });
    else onChange({ ...value, address: text });
  };
  const link = async (text: string) => {
    const local = parseMapsLinkLocally(text);
    const keep = latest.current.preset || latest.current.address === PINNED ? '' : latest.current.address;
    if (local) { onChange({ address: keep || PINNED, mapUrl: googleMapsPinUrl(local), coords: local }); setStatus('ปักหมุดจากลิงก์แล้ว'); return; }
    setStatus('กำลังอ่านลิงก์…');
    try {
      const r = await api.resolveMap(text);
      onChange({ address: keep || r.name || PINNED, mapUrl: r.url || text, coords: { lat: r.lat, lng: r.lng }, approximate: r.approximate });
      setStatus(r.approximate ? 'ปักหมุดโดยประมาณจากชื่อสถานที่ ลากหมุดเพื่อแก้ได้' : 'ปักหมุดจากลิงก์แล้ว');
    } catch (e) {
      setStatus(e instanceof ApiError ? e.message : 'อ่านลิงก์ไม่ได้ กรุณาปักหมุดบนแผนที่แทน');
    }
  };
  const here = () => {
    if (!navigator.geolocation) { setStatus('อุปกรณ์นี้หาตำแหน่งไม่ได้'); return; }
    setStatus('กำลังหาตำแหน่ง…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const c = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) };
        onChange({ address: 'ตำแหน่งปัจจุบันของฉัน', mapUrl: googleMapsPinUrl(c), coords: c });
        setStatus('ปักหมุดที่ตำแหน่งของคุณแล้ว');
      },
      () => setStatus('ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง กรุณาปักหมุดบนแผนที่แทน'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="fm-edit fm-place">
      <div className="fm-presets">
        {places.map((p) => <button key={p.name} type="button" aria-pressed={value.preset === p.name} onClick={() => { onChange(presetLocation(p, p.rough)); onDone(); }}>{p.name}</button>)}
        {end === 'pickup' && <button type="button" onClick={here}>ตำแหน่งปัจจุบัน</button>}
      </div>
      <input
        type="text"
        aria-label={end === 'pickup' ? 'ที่อยู่จุดรับ' : 'ที่อยู่จุดส่ง'}
        placeholder="ชื่อโรงแรม ที่อยู่ หรือวางลิงก์ Google Maps"
        value={value.address === PINNED ? '' : value.address}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') onDone(); }}
      />
      <p>{status || (value.coords ? 'ปักหมุดแล้ว ลากหมุดบนแผนที่เพื่อปรับให้ตรงจุด' : 'ยังไม่มีหมุด แตะแผนที่เพื่อปัก ราคาจะคิดตามระยะทางจริง')}</p>
    </div>
  );
}
