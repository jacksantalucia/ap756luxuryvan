'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/api';

const BANKS = ['กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรีอยุธยา', 'ทหารไทยธนชาต', 'ออมสิน', 'ซีไอเอ็มบี ไทย', 'ยูโอบี', 'อื่น ๆ'];

const TRIP_PRICES = [
  { label: 'Alphard 40', price: 4500 },
  { label: 'Alphard 30', price: 3800 },
  { label: 'Sprinter', price: 6500 },
  { label: 'E-Class', price: 3200 },
];

const STEPS = [
  { t: 'สมัคร', d: 'กรอกฟอร์มด้านล่าง ทีมงานตรวจและอนุมัติภายใน 1–2 วันทำการ' },
  { t: 'รับลิงก์และ QR', d: 'ได้รหัส agent เช่น AG-0012 พร้อมลิงก์และ QR สำหรับแชร์ให้ลูกค้า' },
  { t: 'ลูกค้าจองและจ่ายเอง', d: 'ลูกค้าจองผ่านลิงก์ของคุณ หรือกรอกโค้ดตอนจอง ราคาเท่าเดิม' },
  { t: 'รับค่าคอมทุกเดือน', d: 'นับงานที่เดินทางเสร็จแล้ว โอนพร้อมหนังสือรับรองการหักภาษี ณ ที่จ่าย' },
];

const empty = { name: '', contact_name: '', phone: '', email: '', line_id: '', tax_id: '', address: '', bank_name: BANKS[0], bank_account_no: '', bank_account_name: '' };

export default function AgentProgram() {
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
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setErrors({});
    setFormError('');
    try {
      const res = await fetch(`${API_URL}/agents/apply`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, type, tax_id: f.tax_id.replace(/\D/g, ''), accept_terms: accept }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errs = Object.fromEntries(Object.entries((body.errors ?? {}) as Record<string, string[]>).map(([k, v]) => [k, v[0]]));
        setErrors(errs);
        // Field errors are shown under each field; the summary only says what to do next.
        setFormError(Object.keys(errs).length ? (errs.accept_terms && Object.keys(errs).length === 1 ? errs.accept_terms : 'กรุณาตรวจข้อมูลที่ไฮไลต์สีแดง') : body.message ?? 'ส่งไม่สำเร็จ กรุณาลองใหม่');
        return;
      }
      setDone(body.message);
    } catch {
      setFormError('เชื่อมต่อไม่ได้ กรุณาลองใหม่');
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
            <h1>แนะนำลูกค้า<br />รับค่าคอม {rate}% ทุกงาน</h1>
            <p className="ag-lead">สำหรับไกด์ คอนเซียร์จโรงแรม บริษัททัวร์ และฟรีแลนซ์ แชร์ลิงก์หรือโค้ดของคุณ ลูกค้าจองและชำระเงินเองบนเว็บในราคาเดิม คุณรับค่าคอมทุกเดือน</p>
            <div className="ag-facts">
              <div><b>{rate}%</b><span>ของยอดที่ลูกค้าจ่ายจริง</span></div>
              <div><b>{days} วัน</b><span>ลิงก์จำลูกค้าไว้</span></div>
              <div><b>ทุกเดือน</b><span>โอนเข้าบัญชี + 50 ทวิ</span></div>
            </div>
            <a href="#apply" className="btn btn-sm ag-cta">สมัครเลย</a>
          </div>

          <div className="ag-calc">
            <h2>ลองคำนวณรายได้</h2>
            <label className="lbl" htmlFor="ag-trips">งานที่แนะนำต่อเดือน: <b className="ag-strong">{trips} งาน</b></label>
            <input id="ag-trips" type="range" min={1} max={40} value={trips} onChange={(e) => setTrips(+e.target.value)} />
            <label className="lbl" htmlFor="ag-price">ราคาเฉลี่ยต่องาน</label>
            <div className="fld">
              <select id="ag-price" value={price} onChange={(e) => setPrice(+e.target.value)}>
                {TRIP_PRICES.map((p) => <option key={p.label} value={p.price}>{p.label} · {fmt(p.price)} บาท</option>)}
              </select>
            </div>
            <div className="ag-earn">
              <span className="mut">ค่าคอมต่อเดือน (ก่อนหัก 3%)</span>
              <b>{fmt(gross)} บาท</b>
              <span className="mut xs">รับสุทธิหลังหัก ณ ที่จ่าย 3% ประมาณ {fmt(Math.round(gross * 0.97))} บาท · ราคาเป็นตัวอย่าง</span>
            </div>
          </div>
        </div>
      </section>

      <section className="container ag-steps">
        {STEPS.map((s, i) => (
          <div key={s.t} className="card">
            <span className="ag-n">{i + 1}</span>
            <h3>{s.t}</h3>
            <p className="mut">{s.d}</p>
          </div>
        ))}
      </section>

      <section id="apply" className="container ag-apply">
        <div className="ag-side">
          <span className="eyebrow"><i />สมัครเป็น Agent</span>
          <h2>เริ่มได้ภายในวันเดียว</h2>
          <p className="mut">ข้อมูลบัญชีและเลขผู้เสียภาษีใช้สำหรับโอนค่าคอมและออกหนังสือรับรองการหักภาษี ณ ที่จ่ายเท่านั้น</p>
          <ul className="ag-checks">
            <li>ไม่มีค่าสมัคร ไม่มียอดขั้นต่ำ</li>
            <li>ค่าคอมนับจากยอดที่ลูกค้าจ่ายจริง</li>
            <li>งานที่ยกเลิกหรือคืนเงิน ไม่นับค่าคอม</li>
            <li>ห้ามใช้โค้ดของตัวเองจองให้ตัวเอง</li>
          </ul>
        </div>

        {done ? (
          <div className="card ag-done" role="status">
            <div className="ag-ok">✓</div>
            <h2>ส่งใบสมัครแล้ว</h2>
            <p className="mut">{done}</p>
          </div>
        ) : (
          <form className="card ag-form" onSubmit={submit} noValidate>
            <div className="ag-seg" role="group" aria-label="ประเภทผู้สมัคร">
              <button type="button" className={type === 'person' ? 'on' : ''} onClick={() => setType('person')}>บุคคลธรรมดา</button>
              <button type="button" className={type === 'company' ? 'on' : ''} onClick={() => setType('company')}>นิติบุคคล / บริษัท</button>
            </div>
            <div className="ag-grid">
              {field('name', type === 'company' ? 'ชื่อบริษัท' : 'ชื่อ-นามสกุล', { autoComplete: type === 'company' ? 'organization' : 'name' })}
              {type === 'company' && field('contact_name', 'ชื่อผู้ติดต่อ', { autoComplete: 'name' })}
              {field('phone', 'เบอร์โทร', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '08x-xxx-xxxx' })}
              {field('email', 'อีเมล', { type: 'email', autoComplete: 'email' }, '(ไม่บังคับ)')}
              {field('line_id', 'LINE ID', {}, '(ไม่บังคับ)')}
            </div>
            <div className="ag-sub">ข้อมูลภาษีและบัญชีรับเงิน</div>
            <div className="ag-grid">
              {field('tax_id', type === 'company' ? 'เลขประจำตัวผู้เสียภาษีบริษัท' : 'เลขประจำตัวประชาชน / ผู้เสียภาษี', { inputMode: 'numeric', placeholder: '13 หลัก' })}
              <div>
                <label className="lbl" htmlFor="ag-bank_name">ธนาคาร</label>
                <div className="fld"><select id="ag-bank_name" value={f.bank_name} onChange={set('bank_name')}>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></div>
              </div>
              {field('bank_account_no', 'เลขบัญชี', { inputMode: 'numeric' })}
              {field('bank_account_name', 'ชื่อบัญชี')}
            </div>
            {field('address', 'ที่อยู่สำหรับออกเอกสาร', { autoComplete: 'street-address' })}
            <label className={`ag-agree ${errors.accept_terms ? 'has-err' : ''}`}>
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>ยอมรับเงื่อนไข Agent Program และยินยอมให้ AP756 เก็บและใช้ข้อมูลข้างต้นเพื่อจ่ายค่าคอมและออกเอกสารภาษี ตามนโยบายความเป็นส่วนตัว (PDPA)</span>
            </label>
            {formError && <p className="err">{formError}</p>}
            <button className="btn" type="submit" disabled={sending}>{sending ? 'กำลังส่ง…' : 'ส่งใบสมัคร'}</button>
          </form>
        )}
      </section>
    </div>
  );
}
