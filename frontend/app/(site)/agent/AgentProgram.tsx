'use client';

import { useEffect, useState } from 'react';
import { API_URL, apiUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { fill, rich } from '@/lib/i18n/text';

/** Sent to the back office in Thai whatever the page's language; t.agent.banks has the names to show, in this order. */
const BANKS = ['กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรีอยุธยา', 'ทหารไทยธนชาต', 'ออมสิน', 'ซีไอเอ็มบี ไทย', 'ยูโอบี', 'อื่น ๆ'];

const TRIP_PRICES = [
  { label: 'Alphard 40', price: 4500 },
  { label: 'Alphard 30', price: 3800 },
  { label: 'Sprinter', price: 6500 },
  { label: 'E-Class', price: 3200 },
];

const empty = { name: '', contact_name: '', phone: '', email: '', line_id: '', tax_id: '', address: '', bank_name: BANKS[0], bank_account_no: '', bank_account_name: '' };

export default function AgentProgram() {
  const { t: { agent: t } } = useI18n();
  const [rate, setRate] = useState(10);
  const [days, setDays] = useState(30);
  const [trips, setTrips] = useState(8);
  const [price, setPrice] = useState(TRIP_PRICES[0].price);
  const [type, setType] = useState<'person' | 'company'>('person');
  const [f, setF] = useState(empty);
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/agents/program`, { headers: { Accept: 'application/json' } })
      .then((r) => r.json())
      .then((p) => {
        if (p.default_rate) setRate(p.default_rate);
        if (p.cookie_days) setDays(p.cookie_days);
      })
      .catch(() => {});
  }, []);

  const gross = Math.round(trips * price * (rate / 100));
  const fmt = (n: number) => n.toLocaleString('th-TH');
  const money = (n: number) => fill(t.baht, { n: fmt(n) });
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setErrors({});
    setFormError('');
    try {
      const res = await fetch(apiUrl('/agents/apply'), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, type, tax_id: f.tax_id.replace(/\D/g, ''), accept_terms: accept }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errs = Object.fromEntries(Object.entries((body.errors ?? {}) as Record<string, string[]>).map(([k, v]) => [k, v[0]]));
        setErrors(errs);
        // Field errors are shown under each field; the summary only says what to do next.
        setFormError(Object.keys(errs).length ? (errs.accept_terms && Object.keys(errs).length === 1 ? errs.accept_terms : t.checkFields) : body.message ?? t.sendFailed);
        return;
      }
      setDone(body.message);
    } catch {
      setFormError(t.offline);
    } finally {
      setSending(false);
    }
  };

  const field = (k: keyof typeof empty, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div>
      <label className="lbl" htmlFor={`ag-${k}`}>{label}{hint && <span className="mut"> {hint}</span>}</label>
      <div className={`fld ${errors[k] ? 'has-err' : ''}`}>
        <input id={`ag-${k}`} value={f[k]} onChange={set(k)} {...props} />
      </div>
      {errors[k] && <p className="err">{errors[k]}</p>}
    </div>
  );

  return (
    <div className="agent-page">
      <section className="ag-hero">
        <div className="container ag-hero-grid">
          <div>
            <span className="eyebrow"><i />AP756 Agent Program</span>
            <h1>{rich(fill(t.title, { rate }))}</h1>
            <p className="ag-lead">{t.lead}</p>
            <div className="ag-facts">
              <div><b>{rate}%</b><span>{t.factRate}</span></div>
              <div><b>{fill(t.factDays, { n: days })}</b><span>{t.factDaysText}</span></div>
              <div><b>{t.factMonthly}</b><span>{t.factMonthlyText}</span></div>
            </div>
            <a href="#apply" className="btn btn-sm ag-cta">{t.applyNow}</a>
          </div>

          <div className="ag-calc">
            <h2>{t.calc}</h2>
            <label className="lbl" htmlFor="ag-trips">{t.calcTrips} <b className="ag-strong">{fill(t.calcTripsValue, { n: trips })}</b></label>
            <input id="ag-trips" type="range" min={1} max={40} value={trips} onChange={(e) => setTrips(+e.target.value)} />
            <label className="lbl" htmlFor="ag-price">{t.calcPrice}</label>
            <div className="fld">
              <select id="ag-price" value={price} onChange={(e) => setPrice(+e.target.value)}>
                {TRIP_PRICES.map((p) => <option key={p.label} value={p.price}>{p.label} · {money(p.price)}</option>)}
              </select>
            </div>
            <div className="ag-earn">
              <span className="mut">{t.calcEarn}</span>
              <b>{money(gross)}</b>
              <span className="mut xs">{fill(t.calcNet, { amount: money(Math.round(gross * 0.97)) })}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="container ag-steps">
        {t.steps.map((s, i) => (
          <div key={i} className="card">
            <span className="ag-n">{i + 1}</span>
            <h3>{s.t}</h3>
            <p className="mut">{s.d}</p>
          </div>
        ))}
      </section>

      <section id="apply" className="container ag-apply">
        <div className="ag-side">
          <span className="eyebrow"><i />{t.apply}</span>
          <h2>{t.applyTitle}</h2>
          <p className="mut">{t.applyText}</p>
          <ul className="ag-checks">
            {t.checks.map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>

        {done ? (
          <div className="card ag-done" role="status">
            <div className="ag-ok">✓</div>
            <h2>{t.sent}</h2>
            <p className="mut">{done}</p>
          </div>
        ) : (
          <form className="card ag-form" onSubmit={submit} noValidate>
            <div className="ag-seg" role="group" aria-label={t.type}>
              <button type="button" className={type === 'person' ? 'on' : ''} onClick={() => setType('person')}>{t.person}</button>
              <button type="button" className={type === 'company' ? 'on' : ''} onClick={() => setType('company')}>{t.company}</button>
            </div>
            <div className="ag-grid">
              {field('name', type === 'company' ? t.companyName : t.name, { autoComplete: type === 'company' ? 'organization' : 'name' })}
              {type === 'company' && field('contact_name', t.contactName, { autoComplete: 'name' })}
              {field('phone', t.phone, { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '08x-xxx-xxxx' })}
              {field('email', t.email, { type: 'email', autoComplete: 'email' }, t.optional)}
              {field('line_id', 'LINE ID', {}, t.optional)}
            </div>
            <div className="ag-sub">{t.taxAndBank}</div>
            <div className="ag-grid">
              {field('tax_id', type === 'company' ? t.companyTaxId : t.taxId, { inputMode: 'numeric', placeholder: t.digits13 })}
              <div>
                <label className="lbl" htmlFor="ag-bank_name">{t.bank}</label>
                <div className="fld"><select id="ag-bank_name" value={f.bank_name} onChange={set('bank_name')}>{BANKS.map((b, i) => <option key={b} value={b}>{t.banks[i]}</option>)}</select></div>
              </div>
              {field('bank_account_no', t.accountNo, { inputMode: 'numeric' })}
              {field('bank_account_name', t.accountName)}
            </div>
            {field('address', t.address, { autoComplete: 'street-address' })}
            <label className={`ag-agree ${errors.accept_terms ? 'has-err' : ''}`}>
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>{t.accept}</span>
            </label>
            {formError && <p className="err">{formError}</p>}
            <button className="btn" type="submit" disabled={sending}>{sending ? t.sending : t.send}</button>
          </form>
        )}
      </section>
    </div>
  );
}
