'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import BackButton from '@/components/BackButton';
import { IconBag, IconBriefcase, IconCalendar, IconClock, IconNext, IconPalm, IconPlane, IconUser, IconPhone, IconUsers } from '@/components/Icons';
import LocationField, { presetLocation, type LocationValue } from '@/components/LocationField';
import Van3D from '@/components/Van3D';
import { checkAgentRef, clearAgentRef, readAgentRef, saveAgentRef } from '@/lib/agentRef';
import { api, ApiError } from '@/lib/api';
import { readChannel } from '@/lib/channel';
import { fallbackFleet } from '@/lib/fleet';
import { saveTrip, tripHref } from '@/lib/myTrips';
import { baht, estimate } from '@/lib/pricing';
import { routeFromParams } from '@/lib/routes';
import { readTripDraft } from '@/lib/tripDraft';
import type { Quote, RentalType, ServiceType, Vehicle } from '@/lib/types';

const TZ = '+07:00';

function bangkokDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d); // YYYY-MM-DD
}

const SERVICES: { key: ServiceType; label: string; icon: JSX.Element }[] = [
  { key: 'airport', label: 'รับส่งสนามบิน', icon: <IconPlane size={16} /> },
  { key: 'business', label: 'งานธุรกิจ', icon: <IconBriefcase size={16} /> },
  { key: 'private', label: 'ทริปส่วนตัว', icon: <IconPalm size={16} /> },
];

const RENTALS: { key: RentalType; label: string; hint: string }[] = [
  { key: 'transfer', label: 'เที่ยวเดียว', hint: 'คิดตามระยะทาง' },
  { key: 'hourly', label: 'เหมาชั่วโมง', hint: 'ขั้นต่ำ 4 ชม.' },
  { key: 'daily', label: 'เหมารายวัน', hint: '10 ชม./วัน' },
];

const MAX_RENTAL_DAYS = 60; // same limit as the API

const STEP_TITLES = ['เส้นทางและเวลา', 'เลือกรถ', 'ข้อมูลผู้จอง'];

export default function BookingForm() {
  const router = useRouter();
  const params = useSearchParams();

  const route = routeFromParams(params.get('from'), params.get('to'));
  const [step, setStep] = useState(1);
  const [fleet, setFleet] = useState<Vehicle[]>(fallbackFleet);
  const [service, setService] = useState<ServiceType>(() => SERVICES.find((s) => s.key === params.get('service'))?.key ?? 'airport');
  const [rental, setRental] = useState<RentalType>('transfer');
  const [pickup, setPickup] = useState<LocationValue>(() => presetLocation(route.pickup, false));
  const [dropoff, setDropoff] = useState<LocationValue>(() => presetLocation(route.dropoff, true));
  const [date, setDate] = useState(() => bangkokDate(1));
  const [time, setTime] = useState('09:00');
  const [endDate, setEndDate] = useState(() => bangkokDate(1));
  const [endTime, setEndTime] = useState('17:00');
  const [passengers, setPassengers] = useState(2);
  const [vehicle, setVehicle] = useState<string>(params.get('vehicle') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');

  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [quoting, setQuoting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);
  const [formError, setFormError] = useState('');
  // Agent Program: a remembered referral link, or a code typed by the customer.
  const [agent, setAgent] = useState<{ code: string; name: string } | null>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeMsg, setCodeMsg] = useState('');

  useEffect(() => {
    api.vehicles().then(setFleet).catch(() => {});
    const r = readAgentRef();
    if (r) setAgent({ code: r.code, name: r.name });
  }, []);

  // A trip already planned on another page (/booking?draft=1) fills the form; everything stays editable.
  useEffect(() => {
    const d = params.get('draft') ? readTripDraft() : null;
    if (!d) return;
    setService(d.service);
    setPickup(d.pickup);
    setDropoff(d.dropoff);
    setDate(d.date);
    setTime(d.time);
    setEndDate((e) => (e < d.date ? d.date : e));
    setPassengers(d.passengers);
    setVehicle(d.vehicle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyCode = async () => {
    if (!codeInput.trim()) return;
    setCodeMsg('');
    const a = await checkAgentRef(codeInput);
    if (!a) {
      setCodeMsg('ไม่พบโค้ดนี้ หรือโค้ดยังไม่เปิดใช้งาน');
      return;
    }
    setAgent({ code: a.code, name: a.name });
    saveAgentRef(a.code, a.name, a.days);
    setCodeOpen(false);
    setCodeInput('');
  };

  const pickupAt = `${date}T${time}:00${TZ}`;
  const returnAt = rental === 'transfer' ? null : `${endDate}T${endTime}:00${TZ}`;

  // Live price estimate (debounced). Falls back to the local formula if the API is unreachable.
  useEffect(() => {
    if (!date || !time || (rental !== 'transfer' && (!endDate || !endTime))) {
      setQuotes({});
      setQuoting(false);
      return;
    }
    let live = true; // an answer for an older trip must not replace the current price
    const t = setTimeout(async () => {
      setQuoting(true);
      const input = {
        service_type: service,
        rental_type: rental,
        pickup_at: pickupAt,
        return_at: returnAt,
        passengers,
        pickup: pickup.coords,
        dropoff: dropoff.coords,
      };
      try {
        const { quotes: list } = await api.quote(input);
        if (!live) return;
        setQuotes(Object.fromEntries(list.map((q) => [q.vehicle, q])));
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 422) {
          setQuotes({});
        } else {
          const local = fleet.map((v) =>
            estimate(v, rental, service, new Date(pickupAt), returnAt ? new Date(returnAt) : null, pickup.coords, dropoff.coords, passengers),
          );
          setQuotes(Object.fromEntries(local.map((q) => [q.vehicle, q])));
        }
      } finally {
        if (live) setQuoting(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [service, rental, pickupAt, returnAt, passengers, pickup.coords, dropoff.coords, fleet, date, time, endDate, endTime]);

  const maxSeats = useMemo(() => Math.max(...fleet.map((v) => v.seats)), [fleet]);
  const selected = fleet.find((v) => v.slug === vehicle) ?? null;

  // Drop the chosen vehicle if it no longer fits the party size
  useEffect(() => {
    if (selected && selected.seats < passengers) setVehicle('');
  }, [passengers, selected]);

  const headlineQuote = useMemo(() => {
    if (selected && quotes[selected.slug]) return { q: quotes[selected.slug], from: false };
    const fitting = Object.values(quotes).filter((q) => q.fits);
    if (!fitting.length) return null;
    return { q: fitting.reduce((a, b) => (a.total <= b.total ? a : b)), from: true };
  }, [quotes, selected]);

  // A warning goes away as soon as the customer changes that field; "next" checks it again.
  const clearErrors = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))) : e));
  useEffect(() => clearErrors('pickup', 'pickup_address', 'pickup_map_url'), [pickup]);
  useEffect(() => clearErrors('dropoff', 'dropoff_address', 'dropoff_map_url'), [dropoff]);
  useEffect(() => clearErrors('pickup_at', 'return_at'), [pickupAt, returnAt]);
  useEffect(() => clearErrors('vehicle', 'passengers'), [vehicle, passengers]);
  useEffect(() => clearErrors('customer_name'), [name]);
  useEffect(() => clearErrors('phone'), [phone]);

  const validateStep = (s: number): boolean => {
    const e: Record<string, string> = {};
    if (s === 1) {
      if (!pickup.address.trim()) e.pickup = 'กรุณาระบุจุดรับ';
      if (!dropoff.address.trim()) e.dropoff = 'กรุณาระบุจุดส่ง';
      if (!date || !time) e.pickup_at = 'กรุณาเลือกวันเวลารับ';
      else if (new Date(pickupAt).getTime() < Date.now() + 2 * 3_600_000) e.pickup_at = 'กรุณาจองล่วงหน้าอย่างน้อย 2 ชั่วโมง';
      if (returnAt) {
        const hours = (new Date(returnAt).getTime() - new Date(pickupAt).getTime()) / 3_600_000;
        if (!endDate || !endTime) e.return_at = 'กรุณาเลือกวันและเวลาสิ้นสุด';
        else if (hours <= 0) e.return_at = 'เวลาสิ้นสุดต้องหลังเวลารับ';
        else if (hours > MAX_RENTAL_DAYS * 24) e.return_at = `จองออนไลน์ได้ไม่เกิน ${MAX_RENTAL_DAYS} วันต่อครั้ง หากต้องการนานกว่านี้กรุณาติดต่อทีมงาน`;
      }
    }
    if (s === 2 && !selected) e.vehicle = 'กรุณาเลือกรุ่นรถ';
    if (s === 3) {
      if (name.trim().length < 2) e.customer_name = 'กรุณากรอกชื่อ-นามสกุล';
      if (!/^(0\d{8,9}|\+\d{8,15})$/.test(phone.replace(/[\s-]/g, ''))) e.phone = 'กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง';
    }
    setErrors(e);
    const ok = Object.keys(e).length === 0;
    // On a phone the first wrong field is often above the screen.
    if (!ok) setTimeout(() => document.querySelector('.booking .has-err, .booking .err')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    return ok;
  };

  const next = () => {
    if (!validateStep(step)) return;
    setFormError('');
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  /** Steps 2–3 go to the previous step; step 1 leaves the page (BackButton handles it). */
  const prevStep = () => {
    if (step === 1) return false;
    setStep((s) => s - 1);
    return true;
  };

  const submit = async () => {
    if (sending.current || !validateStep(3) || !selected) return;
    sending.current = true;
    setSubmitting(true);
    setFormError('');
    try {
      const booking = await api.createBooking({
        vehicle: selected.slug,
        customer_name: name.trim(),
        phone,
        service_type: service,
        rental_type: rental,
        pickup_address: pickup.address.trim(),
        pickup_map_url: pickup.mapUrl || null,
        dropoff_address: dropoff.address.trim(),
        dropoff_map_url: dropoff.mapUrl || null,
        pickup_at: pickupAt,
        return_at: returnAt,
        passengers,
        note: note.trim() || null,
        agent_ref: agent?.code ?? null,
        channel: readChannel(),
      });
      // The button stays locked until the payment page opens: a second tap would book twice.
      saveTrip(booking);
      router.push(tripHref(booking, 'payment'));
    } catch (e) {
      sending.current = false;
      setSubmitting(false);
      if (e instanceof ApiError) {
        const fieldErrs = Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]]));
        setErrors(fieldErrs);
        setFormError(e.message);
        if (fieldErrs.pickup_at || fieldErrs.pickup_address || fieldErrs.dropoff_address || fieldErrs.pickup_map_url || fieldErrs.dropoff_map_url || fieldErrs.return_at) setStep(1);
        else if (fieldErrs.vehicle || fieldErrs.passengers) setStep(2);
      } else {
        setFormError('เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่ หรือโทร 089-448-4888');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const quote = selected ? quotes[selected.slug] : undefined;

  return (
    <div className="booking container page-pad">
      <div className="row booking-head">
        <BackButton fallback="/" onBack={prevStep} />
        <h1>จองรถตู้ VIP</h1>
        <span style={{ width: 44 }} />
      </div>

      <div className="progress" aria-hidden="true">
        {[1, 2, 3].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      <p className="mut xs">ขั้นที่ {step} จาก 3: {STEP_TITLES[step - 1]}</p>

      {formError && <div className="alert">{formError}</div>}

      {step === 1 && (
        <div className="col gap-14 fade-in">
          <div>
            <span className="lbl">ประเภทบริการ</span>
            <div className="chips scroll-x">
              {SERVICES.map((s) => (
                <button key={s.key} type="button" className={`chip ${service === s.key ? 'on' : ''}`} onClick={() => setService(s.key)}>
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
          </div>

          <LocationField kind="pickup" label="จุดรับ" placeholder="สนามบิน โรงแรม หรือที่อยู่" value={pickup} onChange={setPickup} error={errors.pickup || errors.pickup_address || errors.pickup_map_url} />
          <LocationField kind="dropoff" label="จุดส่ง" placeholder="ปลายทาง" value={dropoff} onChange={setDropoff} error={errors.dropoff || errors.dropoff_address || errors.dropoff_map_url} />

          <div>
            <span className="lbl">รูปแบบการเช่า</span>
            <div className="seg3">
              {RENTALS.map((r) => (
                <button key={r.key} type="button" className={rental === r.key ? 'on' : ''} aria-pressed={rental === r.key} onClick={() => setRental(r.key)}>
                  <b>{r.label}</b>
                  <small>{r.hint}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="grid-dt">
            <div>
              <label className="lbl" htmlFor="date">{rental === 'transfer' ? 'วันที่รับ' : 'วันที่เริ่ม'}</label>
              <div className={`fld ${errors.pickup_at ? 'has-err' : ''}`}>
                <IconCalendar size={18} className="fld-ico" />
                <input id="date" type="date" min={bangkokDate(0)} value={date} onChange={(e) => { setDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} />
              </div>
            </div>
            <div>
              <label className="lbl" htmlFor="time">เวลารับ</label>
              <div className={`fld ${errors.pickup_at ? 'has-err' : ''}`}>
                <IconClock size={18} className="fld-ico" />
                <input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
          </div>
          {errors.pickup_at && <p className="err">{errors.pickup_at}</p>}

          {rental !== 'transfer' && (
            <>
              <div className="grid-dt">
                <div>
                  <label className="lbl" htmlFor="end-date">วันที่สิ้นสุด</label>
                  <div className={`fld ${errors.return_at ? 'has-err' : ''}`}>
                    <IconCalendar size={18} className="fld-ico" />
                    <input id="end-date" type="date" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="lbl" htmlFor="end-time">เวลาส่งคืน</label>
                  <div className={`fld ${errors.return_at ? 'has-err' : ''}`}>
                    <IconClock size={18} className="fld-ico" />
                    <input id="end-time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                  </div>
                </div>
              </div>
              {errors.return_at && <p className="err">{errors.return_at}</p>}
            </>
          )}

          <div className="card row stepper-card">
            <div>
              <div>ผู้โดยสาร</div>
              <div className="mut xs">ระบบแนะนำรุ่นรถตามจำนวนคน</div>
            </div>
            <div className="stepper">
              <button type="button" className="ib" aria-label="ลด" onClick={() => setPassengers((p) => Math.max(1, p - 1))} disabled={passengers <= 1}>−</button>
              <b aria-live="polite">{passengers}</b>
              <button type="button" className="ib red" aria-label="เพิ่ม" onClick={() => setPassengers((p) => Math.min(maxSeats, p + 1))} disabled={passengers >= maxSeats}>+</button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="col gap-12 fade-in">
          {errors.vehicle && <p className="err">{errors.vehicle}</p>}
          {errors.passengers && <p className="err">{errors.passengers}</p>}
          {fleet.map((v) => {
            const q = quotes[v.slug];
            const fits = v.seats >= passengers;
            return (
              <button
                key={v.slug}
                type="button"
                disabled={!fits}
                onClick={() => setVehicle(v.slug)}
                className={`card pick ${vehicle === v.slug ? 'is-on' : ''} ${!fits ? 'is-off' : ''}`}
                aria-pressed={vehicle === v.slug}
              >
                <div className="pick-van">
                  <Van3D slug={v.slug} body={v.body_style} color={v.color} height={96} autoRotate={false} interactive={false} hint={false} initialAngle={-30} />
                </div>
                <div className="pick-body">
                  <div className="mut xs">{v.brand}</div>
                  <b>{v.model}</b>
                  <div className="mut xs pick-specs">
                    <span><IconUsers size={12} /> {v.seats}</span>
                    <span><IconBag size={12} /> {v.luggage}</span>
                  </div>
                  {!fits && <div className="err xs">ไม่พอสำหรับ {passengers} ท่าน</div>}
                </div>
                <div className="pick-price">
                  {q ? <b>{baht(q.total)}</b> : <span className="mut xs">…</span>}
                  <span className="mut xs">ประมาณการ</span>
                </div>
                <span className="radio" aria-hidden="true" />
              </button>
            );
          })}
          <Link href={selected ? `/vehicles/${selected.slug}` : '/#fleet'} className="rd small center">ดูรายละเอียดที่นั่งภายในรถ →</Link>
        </div>
      )}

      {step === 3 && (
        <div className="col gap-14 fade-in">
          <div>
            <label className="lbl" htmlFor="name">ชื่อ-นามสกุล</label>
            <div className={`fld ${errors.customer_name ? 'has-err' : ''}`}>
              <IconUser size={18} className="fld-ico" />
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อ นามสกุล" autoComplete="name" />
            </div>
            {errors.customer_name && <p className="err">{errors.customer_name}</p>}
          </div>
          <div>
            <label className="lbl" htmlFor="phone">เบอร์โทรศัพท์ติดต่อ</label>
            <div className={`fld ${errors.phone ? 'has-err' : ''}`}>
              <IconPhone size={18} className="fld-ico" />
              <input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08x-xxx-xxxx" autoComplete="tel" />
            </div>
            {errors.phone && <p className="err">{errors.phone}</p>}
          </div>
          <div>
            <label className="lbl" htmlFor="note">หมายเหตุ (ไม่บังคับ)</label>
            <textarea id="note" className="fld ta" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น เที่ยวบิน TG123, ต้องการคาร์ซีทเด็ก, จุดแวะระหว่างทาง" rows={3} />
          </div>

          <div className="agent-ref">
            {agent ? (
              <div className="ref-pill">
                <span>แนะนำโดย <b>{agent.name}</b> · {agent.code}</span>
                <button type="button" onClick={() => { setAgent(null); clearAgentRef(); }} aria-label="นำโค้ด agent ออก">×</button>
              </div>
            ) : codeOpen ? (
              <div className="ref-entry">
                <div className="fld">
                  <input id="agent-code" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyCode())} placeholder="เช่น AG-0012" aria-label="โค้ด Agent" autoCapitalize="characters" />
                </div>
                <button type="button" className="btn g btn-sm" onClick={applyCode}>ใช้โค้ด</button>
              </div>
            ) : (
              <button type="button" className="linklike" onClick={() => setCodeOpen(true)}>มีโค้ด Agent?</button>
            )}
            {codeMsg && <p className="err">{codeMsg}</p>}
          </div>

          {selected && quote && (
            <div className="card summary">
              <div className="row"><span className="mut xs">สรุปการจอง</span><span className="mut xs">{selected.name}</span></div>
              <div className="summary-route">{pickup.address} → {dropoff.address}</div>
              <div className="mut xs">
                {new Date(pickupAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}
                {returnAt && ` – ${new Date(returnAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}`}
                {' · '}{passengers} ท่าน{quote.distance_km ? ` · ~${quote.distance_km} กม.` : ''}
              </div>
              <ul className="lines">
                {quote.lines.map((l) => (
                  <li key={l.label}><span>{l.label}</span><span>{baht(l.amount)}</span></li>
                ))}
              </ul>
              <div className="row total"><b>รวมประมาณการ</b><b className="big">{baht(quote.total)}</b></div>
            </div>
          )}
        </div>
      )}

      {/* Sticky estimate + action */}
      <div className="booking-foot">
        <div className="card estimate">
          <div>
            <div className="mut xs">ราคาประมาณการ (คำนวณอัตโนมัติ){quoting ? ' …' : ''}</div>
            <div className="estimate-price">
              {headlineQuote ? (
                <>
                  {headlineQuote.from && <span className="mut small">เริ่มต้น </span>}
                  {baht(headlineQuote.q.total)}
                </>
              ) : (
                '฿—'
              )}
            </div>
            <div className="mut xs">ยังไม่รวมค่าทางด่วน (คิดตามจริง)</div>
            {headlineQuote?.q.notes?.[0] && <div className="mut xs">{headlineQuote.q.notes[0]}</div>}
          </div>
          {headlineQuote?.q.distance_km ? <span className="km">~{headlineQuote.q.distance_km} กม.</span> : null}
        </div>
        {step < 3 ? (
          <button type="button" className="btn btn-arrow" onClick={next}>
            {step === 1 ? 'ต่อไป: เลือกรถ' : 'ต่อไป: ข้อมูลผู้จอง'}
            <span className="btn-arrow-ico"><IconNext size={20} /></span>
          </button>
        ) : (
          <button type="button" className="btn" onClick={submit} disabled={submitting}>
            {submitting ? 'กำลังบันทึก…' : 'ยืนยันการจอง ไปชำระเงิน'}
          </button>
        )}
      </div>
    </div>
  );
}
