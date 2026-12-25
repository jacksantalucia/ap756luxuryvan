'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import BackButton from '@/components/BackButton';
import { IconBag, IconBriefcase, IconCalendar, IconClock, IconNext, IconPalm, IconPlane, IconUser, IconPhone, IconUsers } from '@/components/Icons';
import LocationField, { presetLocation, type LocationValue } from '@/components/LocationField';
import Van3D from '@/components/Van3D';
import { checkAgentRef, clearAgentRef, onAgentRef, readAgentRef, saveAgentRef } from '@/lib/agentRef';
import { api, ApiError } from '@/lib/api';
import { readChannel } from '@/lib/channel';
import { fallbackFleet } from '@/lib/fleet';
import { useI18n } from '@/lib/i18n/client';
import { fill, rich } from '@/lib/i18n/text';
import { saveTrip, tripHref } from '@/lib/myTrips';
import { baht, estimate, priceLabel } from '@/lib/pricing';
import { routeFromParams } from '@/lib/routes';
import { readTripDraft } from '@/lib/tripDraft';
import type { Quote, RentalType, ServiceType, Vehicle } from '@/lib/types';

const TZ = '+07:00';

function bangkokDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d); // YYYY-MM-DD
}

const SERVICES: { key: ServiceType; icon: JSX.Element }[] = [
  { key: 'airport', icon: <IconPlane size={16} /> },
  { key: 'business', icon: <IconBriefcase size={16} /> },
  { key: 'private', icon: <IconPalm size={16} /> },
];

const RENTALS: RentalType[] = ['transfer', 'hourly', 'daily'];

const MAX_RENTAL_DAYS = 60; // same limit as the API

export default function BookingForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { lang, t: { form: t, common, places, price }, date: showDate, problem } = useI18n();

  const route = routeFromParams(params.get('from'), params.get('to'), places);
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
    return onAgentRef(setAgent);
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

  // A place filled in from the homepage and left as it was follows the language. Warnings go: "next" writes them again.
  const shownLang = useRef(lang);
  useEffect(() => {
    if (shownLang.current === lang) return;
    shownLang.current = lang;
    setPickup((p) => (route.pickup && p.preset && p.address === p.preset ? presetLocation(route.pickup, false) : p));
    setDropoff((d) => (route.dropoff && d.preset && d.address === d.preset ? presetLocation(route.dropoff, true) : d));
    setErrors({});
    setFormError('');
    setCodeMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const applyCode = async () => {
    if (!codeInput.trim()) return;
    setCodeMsg('');
    const a = await checkAgentRef(codeInput);
    if (!a) {
      setCodeMsg(t.badCode);
      return;
    }
    saveAgentRef(a.code, a.name, a.days); // onAgentRef above puts it on the form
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
    const timer = setTimeout(async () => {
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
      clearTimeout(timer);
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
      if (!pickup.address.trim()) e.pickup = t.needPickup;
      if (!dropoff.address.trim()) e.dropoff = t.needDropoff;
      if (!date || !time) e.pickup_at = t.needTime;
      else if (new Date(pickupAt).getTime() < Date.now() + 2 * 3_600_000) e.pickup_at = t.tooSoon;
      if (returnAt) {
        const hours = (new Date(returnAt).getTime() - new Date(pickupAt).getTime()) / 3_600_000;
        if (!endDate || !endTime) e.return_at = t.needEnd;
        else if (hours <= 0) e.return_at = t.endBefore;
        else if (hours > MAX_RENTAL_DAYS * 24) e.return_at = fill(t.tooLong, { n: MAX_RENTAL_DAYS });
      }
    }
    if (s === 2 && !selected) e.vehicle = t.needVehicle;
    if (s === 3) {
      if (name.trim().length < 2) e.customer_name = t.needName;
      if (!/^(0\d{8,9}|\+\d{8,15})$/.test(phone.replace(/[\s-]/g, ''))) e.phone = t.needPhone;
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
        setFormError(problem(e));
        if (fieldErrs.pickup_at || fieldErrs.pickup_address || fieldErrs.dropoff_address || fieldErrs.pickup_map_url || fieldErrs.dropoff_map_url || fieldErrs.return_at) setStep(1);
        else if (fieldErrs.vehicle || fieldErrs.passengers) setStep(2);
      } else {
        setFormError(t.offline);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const quote = selected ? quotes[selected.slug] : undefined;

  return (
    <div className="booking container page-pad">
      <div className="row booking-head">
        <BackButton fallback="/" onBack={prevStep} />
        <h1>{t.title}</h1>
        <span style={{ width: 44 }} />
      </div>

      <div className="progress" aria-hidden="true">
        {[1, 2, 3].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      <p className="mut xs">{fill(t.step, { n: step, title: [t.step1, t.step2, t.step3][step - 1] })}</p>

      {formError && <div className="alert">{formError}</div>}

      {step === 1 && (
        <div className="col gap-14 fade-in">
          <div>
            <span className="lbl">{t.service}</span>
            <div className="chips scroll-x">
              {SERVICES.map((s) => (
                <button key={s.key} type="button" className={`chip ${service === s.key ? 'on' : ''}`} onClick={() => setService(s.key)}>
                  {s.icon} {t[s.key]}
                </button>
              ))}
            </div>
          </div>

          <LocationField kind="pickup" label={t.pickup} placeholder={t.pickupHint} value={pickup} onChange={setPickup} error={errors.pickup || errors.pickup_address || errors.pickup_map_url} />
          <LocationField kind="dropoff" label={t.dropoff} placeholder={t.dropoffHint} value={dropoff} onChange={setDropoff} error={errors.dropoff || errors.dropoff_address || errors.dropoff_map_url} />

          <div>
            <span className="lbl">{t.rental}</span>
            <div className="seg3">
              {RENTALS.map((r) => (
                <button key={r} type="button" className={rental === r ? 'on' : ''} aria-pressed={rental === r} onClick={() => setRental(r)}>
                  <b>{t[r]}</b>
                  <small>{t[`${r}Hint`]}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="grid-dt">
            <div>
              <label className="lbl" htmlFor="date">{rental === 'transfer' ? t.pickupDate : t.startDate}</label>
              <div className={`fld ${errors.pickup_at ? 'has-err' : ''}`}>
                <IconCalendar size={18} className="fld-ico" />
                <input id="date" type="date" min={bangkokDate(0)} value={date} onChange={(e) => { setDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} />
              </div>
            </div>
            <div>
              <label className="lbl" htmlFor="time">{t.pickupTime}</label>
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
                  <label className="lbl" htmlFor="end-date">{t.endDate}</label>
                  <div className={`fld ${errors.return_at ? 'has-err' : ''}`}>
                    <IconCalendar size={18} className="fld-ico" />
                    <input id="end-date" type="date" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="lbl" htmlFor="end-time">{t.endTime}</label>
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
              <div>{t.passengers}</div>
              <div className="mut xs">{t.passengersHint}</div>
            </div>
            <div className="stepper">
              <button type="button" className="ib" aria-label={t.less} onClick={() => setPassengers((p) => Math.max(1, p - 1))} disabled={passengers <= 1}>−</button>
              <b aria-live="polite">{passengers}</b>
              <button type="button" className="ib red" aria-label={t.more} onClick={() => setPassengers((p) => Math.min(maxSeats, p + 1))} disabled={passengers >= maxSeats}>+</button>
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
                  {!fits && <div className="err xs">{fill(t.tooSmall, { n: passengers })}</div>}
                </div>
                <div className="pick-price">
                  {q ? <b>{baht(q.total)}</b> : <span className="mut xs">…</span>}
                  <span className="mut xs">{t.estimate}</span>
                </div>
                <span className="radio" aria-hidden="true" />
              </button>
            );
          })}
          <Link href={selected ? `/vehicles/${selected.slug}` : '/#fleet'} className="rd small center">{t.seeSeats}</Link>
        </div>
      )}

      {step === 3 && (
        <div className="col gap-14 fade-in">
          <div>
            <label className="lbl" htmlFor="name">{t.name}</label>
            <div className={`fld ${errors.customer_name ? 'has-err' : ''}`}>
              <IconUser size={18} className="fld-ico" />
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.nameHint} autoComplete="name" />
            </div>
            {errors.customer_name && <p className="err">{errors.customer_name}</p>}
          </div>
          <div>
            <label className="lbl" htmlFor="phone">{t.phone}</label>
            <div className={`fld ${errors.phone ? 'has-err' : ''}`}>
              <IconPhone size={18} className="fld-ico" />
              <input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phoneHint} autoComplete="tel" />
            </div>
            {errors.phone && <p className="err">{errors.phone}</p>}
          </div>
          <div>
            <label className="lbl" htmlFor="note">{t.note}</label>
            <textarea id="note" className="fld ta" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.noteHint} rows={3} />
          </div>

          <div className="agent-ref">
            {agent ? (
              <div className="ref-pill">
                <span>{rich(fill(t.referredBy, { code: agent.code }), () => <b>{agent.name}</b>)}</span>
                <button type="button" onClick={() => { setAgent(null); clearAgentRef(); }} aria-label={t.removeCode}>×</button>
              </div>
            ) : codeOpen ? (
              <div className="ref-entry">
                <div className="fld">
                  <input id="agent-code" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyCode())} placeholder={t.codeExample} aria-label={t.code} autoCapitalize="characters" />
                </div>
                <button type="button" className="btn g btn-sm" onClick={applyCode}>{t.useCode}</button>
              </div>
            ) : (
              <button type="button" className="linklike" onClick={() => setCodeOpen(true)}>{t.haveCode}</button>
            )}
            {codeMsg && <p className="err">{codeMsg}</p>}
          </div>

          {selected && quote && (
            <div className="card summary">
              <div className="row"><span className="mut xs">{t.summary}</span><span className="mut xs">{selected.name}</span></div>
              <div className="summary-route">{pickup.address} → {dropoff.address}</div>
              <div className="mut xs">
                {showDate(pickupAt, { dateStyle: 'medium', timeStyle: 'short' })}
                {returnAt && ` – ${showDate(returnAt, { dateStyle: 'medium', timeStyle: 'short' })}`}
                {' · '}{fill(common.guests, { n: passengers })}{quote.distance_km ? ` · ~${fill(common.km, { n: quote.distance_km })}` : ''}
              </div>
              <ul className="lines">
                {quote.lines.map((l) => (
                  <li key={l.label}><span>{priceLabel(l.label, price)}</span><span>{baht(l.amount)}</span></li>
                ))}
              </ul>
              <div className="row total"><b>{t.total}</b><b className="big">{baht(quote.total)}</b></div>
            </div>
          )}
        </div>
      )}

      {/* Sticky estimate + action */}
      <div className="booking-foot">
        <div className="card estimate">
          <div>
            <div className="mut xs">{t.price}{quoting ? ' …' : ''}</div>
            <div className="estimate-price">
              {headlineQuote ? (
                <>
                  {headlineQuote.from && <span className="mut small">{common.from} </span>}
                  {baht(headlineQuote.q.total)}
                </>
              ) : (
                '฿—'
              )}
            </div>
            <div className="mut xs">{t.tolls}</div>
            {headlineQuote?.q.notes?.[0] && <div className="mut xs">{priceLabel(headlineQuote.q.notes[0], price)}</div>}
          </div>
          {headlineQuote?.q.distance_km ? <span className="km">~{fill(common.km, { n: headlineQuote.q.distance_km })}</span> : null}
        </div>
        {step < 3 ? (
          <button type="button" className="btn btn-arrow" onClick={next}>
            {step === 1 ? t.toStep2 : t.toStep3}
            <span className="btn-arrow-ico"><IconNext size={20} /></span>
          </button>
        ) : (
          <button type="button" className="btn" onClick={submit} disabled={submitting}>
            {submitting ? t.saving : t.submit}
          </button>
        )}
      </div>
    </div>
  );
}
