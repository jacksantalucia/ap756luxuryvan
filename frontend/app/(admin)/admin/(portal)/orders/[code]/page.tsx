'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/admin/api';
import { baht, fmtDateTime, fmtTime, METHOD, RENTAL, SERVICE, statusTone } from '@/lib/admin/format';
import { ADMIN_API } from '@/lib/admin/paths';
import type { OrderDetail } from '@/lib/admin/types';
import AssignDriver from '@/components/admin/AssignDriver';
import { useAuth } from '@/components/admin/auth';
import { IChevL, IEdit, IExternal, IPhone, IPin, IPlus, ITrash, IWheel, IX } from '@/components/admin/icons';
import { Badge, ErrorBox, Field, Guard, Loading, Modal, useAction, useLoad } from '@/components/admin/ui';

type Detail = { order: OrderDetail; history: { at: string; user: string | null; action: string; description: string }[] };

export default function OrderPage({ params }: { params: { code: string } }) {
  return (
    <Guard perm={['orders.view', 'dispatch.view']}>
      <OrderView code={decodeURIComponent(params.code)} />
    </Guard>
  );
}

/** The link that opens this booking for the customer, without a login. */
function CustomerLink({ code, link, canRenew, onRenewed }: { code: string; link: string; canRenew: boolean; onRenewed: () => void }) {
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState(false);
  const { busy, run } = useAction();
  const copy = () => navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});
  const renew = () => run(async () => { await api.post(`/orders/${code}/customer-link`); setAsk(false); onRenewed(); }, 'ออกลิงก์ใหม่แล้ว อย่าลืมส่งให้ลูกค้า').catch(() => {});
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      <button className="btn sm ghost" onClick={copy}>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button>
      {canRenew && <button className="btn sm ghost" onClick={() => setAsk(true)}>ออกลิงก์ใหม่</button>}
      {ask && (
        <Modal title="ออกลิงก์ใหม่ให้ลูกค้า" onClose={() => setAsk(false)} footer={<><button className="btn ghost" onClick={() => setAsk(false)}>กลับ</button><button className="btn" disabled={busy} onClick={renew}>ออกลิงก์ใหม่</button></>}>
          <p>ใช้เมื่อลิงก์หลุดไปถึงคนอื่น ลิงก์เดิมจะเปิดไม่ได้ทันที และต้องส่งลิงก์ใหม่ให้ลูกค้าเอง</p>
        </Modal>
      )}
    </div>
  );
}

function OrderView({ code }: { code: string }) {
  const { can } = useAuth();
  const { data, setData, error, loading, reload } = useLoad((s) => api.get<Detail>(`/orders/${code}`, s), [code]);
  // Price review / status changes move the order in or out of the "รอยืนยันราคา" queue.
  const stage = data ? `${data.order.status}:${data.order.price_status}` : '';
  useEffect(() => {
    if (stage) window.dispatchEvent(new Event('orders:refresh'));
  }, [stage]);
  const [modal, setModal] = useState<null | 'status-confirmed' | 'status-completed' | 'status-cancelled' | 'payment' | 'assign'>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'ไม่พบคำสั่งจอง'} onRetry={reload} />;
  const o = data.order;
  const closed = ['cancelled', 'expired', 'completed'].includes(o.status);

  return (
    <>
      <div className="ph">
        <div>
          <Link href={ap('/orders')} className="row xs mut" style={{ gap: 4, marginBottom: 4 }}><IChevL size={14} /> คำสั่งจองทั้งหมด</Link>
          <h2 className="row wrap" style={{ gap: 10 }}>
            {o.code} <Badge tone={statusTone(o.status)} dot>{o.status_label}</Badge>
            {o.price_status === 'confirmed' ? <Badge tone="good">ยืนยันราคาแล้ว</Badge> : !closed && <Badge tone="warn">รอยืนยันราคา</Badge>}
          </h2>
          <p className="mut">สร้างเมื่อ {fmtDateTime(o.created_at)}{o.channel_label && ` · จองจาก ${o.channel_label}`}</p>
        </div>
        <div className="row wrap">
          {can('dispatch.view') && !closed && (
            <button className="btn ghost" onClick={() => setModal('assign')}><IWheel size={16} /> {o.driver ? `คนขับ: ${o.driver}` : 'มอบหมายคนขับ'}</button>
          )}
          {can('orders.manage') && !closed && o.outstanding > 0 && <button className="btn ghost" onClick={() => setModal('payment')}>บันทึกรับเงิน</button>}
          {can('orders.manage') && ['pending_payment', 'deposit_paid', 'paid'].includes(o.status) && (
            <button className="btn" disabled={o.price_status !== 'confirmed'} title={o.price_status !== 'confirmed' ? 'ยืนยันราคาก่อน' : ''} onClick={() => setModal('status-confirmed')}>ยืนยันงาน</button>
          )}
          {can('orders.manage') && ['confirmed', 'paid', 'deposit_paid'].includes(o.status) && <button className="btn soft" onClick={() => setModal('status-completed')}>ปิดงาน (เสร็จสิ้น)</button>}
          {can('orders.manage') && ['pending_payment', 'deposit_paid', 'paid', 'confirmed'].includes(o.status) && <button className="btn danger" onClick={() => setModal('status-cancelled')}>ยกเลิก</button>}
        </div>
      </div>

      {o.status === 'cancelled' && o.cancel_reason && <div className="alert" style={{ marginBottom: 14 }}>ยกเลิกเพราะ: {o.cancel_reason}</div>}
      {o.status === 'cancelled' && o.paid_amount > 0 && <div className="alert warn" style={{ marginBottom: 14 }}>ลูกค้าชำระแล้ว {baht(o.paid_amount)} แต่งานถูกยกเลิก โปรดคืนเงินตามนโยบาย</div>}
      {o.status !== 'cancelled' && o.paid_amount > o.total && <div className="alert warn" style={{ marginBottom: 14 }}>ลูกค้าชำระเกินราคา {baht(o.paid_amount - o.total)} โปรดคืนเงินส่วนเกิน</div>}
      {o.uncollected_reason && o.outstanding > 0 && o.status !== 'cancelled' && <div className="alert warn" style={{ marginBottom: 14 }}>งานจบแล้วแต่ยังเก็บเงินไม่ได้ {baht(o.outstanding)} · {o.uncollected_reason}</div>}

      <div className="grid-dash" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', alignItems: 'start' }}>
        <div className="stack">
          <section className="card">
            <div className="card-h"><h3>ข้อมูลการเดินทาง</h3></div>
            <div className="card-b">
              <dl className="kv">
                <dt>ลูกค้า</dt>
                <dd>
                  {o.customer_id && can('customers.view') ? <Link className="red b" href={ap(`/customers/${o.customer_id}`)}>{o.customer_name}</Link> : <b>{o.customer_name}</b>}
                  {o.customer_tier === 'vip' && <> <Badge tone="red">VIP</Badge></>}
                  <div><a href={`tel:${o.phone}`} className="row sm ink2" style={{ gap: 4 }}><IPhone size={13} /> {o.phone}</a></div>
                </dd>
                <dt>ลิงก์ของลูกค้า</dt>
                <dd><CustomerLink code={o.code} link={o.customer_link} canRenew={can('orders.manage')} onRenewed={reload} /></dd>
                <dt>บริการ</dt>
                <dd>{SERVICE[o.service_type]} · {RENTAL[o.rental_type]} · {o.passengers} ท่าน</dd>
                <dt>วันเวลารับ</dt>
                <dd><b>{fmtDateTime(o.pickup_at)}</b>{o.return_at ? <> ถึง {fmtDateTime(o.return_at)}</> : <span className="mut"> (คาดว่าเสร็จ {fmtTime(o.ends_at)})</span>}</dd>
                <dt>จุดรับ</dt>
                <dd>
                  {o.pickup_address}
                  {(o.pickup_map_url || o.pickup_lat) && (
                    <a className="row xs red" style={{ gap: 4 }} target="_blank" rel="noopener noreferrer" href={o.pickup_lat ? `https://www.google.com/maps/search/?api=1&query=${o.pickup_lat},${o.pickup_lng}` : o.pickup_map_url!}>
                      <IPin size={13} /> เปิดแผนที่ <IExternal size={12} />
                    </a>
                  )}
                </dd>
                <dt>จุดส่ง</dt>
                <dd>
                  {o.dropoff_address}
                  {(o.dropoff_map_url || o.dropoff_lat) && (
                    <a className="row xs red" style={{ gap: 4 }} target="_blank" rel="noopener noreferrer" href={o.dropoff_lat ? `https://www.google.com/maps/search/?api=1&query=${o.dropoff_lat},${o.dropoff_lng}` : o.dropoff_map_url!}>
                      <IPin size={13} /> เปิดแผนที่ <IExternal size={12} />
                    </a>
                  )}
                </dd>
                <dt>ระยะทาง</dt>
                <dd>{o.distance_km ? `~${o.distance_km} กม.` : <span className="mut">ไม่ได้ปักหมุด (คำนวณระยะทางไม่ได้)</span>}</dd>
                <dt>รถ</dt>
                <dd>{o.vehicle}</dd>
                <dt>คนขับ</dt>
                <dd>{o.driver ?? <span className="red">ยังไม่ได้มอบหมาย</span>}</dd>
                <dt>หมายเหตุลูกค้า</dt>
                <dd>{o.note || <span className="mut">–</span>}</dd>
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-h"><h3>การชำระเงิน</h3></div>
            <div className="card-b">
              <div className="grid3" style={{ marginBottom: 12 }}>
                <div><div className="xs mut">ราคาสุทธิ</div><b className="num">{baht(o.total)}</b></div>
                <div><div className="xs mut">ชำระแล้ว</div><b className="num money">{baht(o.paid_amount)}</b></div>
                <div><div className="xs mut">คงค้าง</div><b className={`num ${o.outstanding ? 'red' : ''}`}>{baht(o.outstanding)}</b></div>
              </div>
              {o.payments.length ? (
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>วันที่</th><th>ช่องทาง</th><th>ประเภท</th><th className="num">จำนวน</th><th>สถานะ</th></tr></thead>
                    <tbody>
                      {o.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="nowrap sm">{fmtDateTime(p.paid_at ?? p.created_at)}</td>
                          <td className="sm">{METHOD[p.method] ?? p.method}{p.provider === 'manual' && <span className="xs mut"> (บันทึกโดยพนักงาน)</span>}{p.provider === 'driver' && <span className="xs mut"> (คนขับรับหน้างาน)</span>}</td>
                          <td className="sm">{p.plan === 'deposit' ? 'มัดจำ' : 'เต็ม/ส่วนที่เหลือ'}</td>
                          <td className="num">{baht(p.amount)}</td>
                          <td><Badge tone={p.status === 'paid' ? 'good' : p.status === 'pending' ? 'warn' : 'red'}>{{ paid: 'สำเร็จ', pending: 'รอชำระ', failed: 'ไม่สำเร็จ', expired: 'หมดอายุ', void: 'ยกเลิกรายการ' }[p.status] ?? p.status}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mut sm">ยังไม่มีการชำระเงิน</p>
              )}
            </div>
          </section>
        </div>

        <div className="stack">
          <PriceReview order={o} canEdit={can('orders.review') && !closed} onSaved={(d) => setData(d)} />

          <TripProgress order={o} />

          {(o.agent || can('agents.manage')) && <AgentCard order={o} canEdit={can('agents.manage')} onSaved={(d) => setData(d)} />}

          <section className="card">
            <div className="card-h"><h3>ประวัติการดำเนินการ</h3></div>
            <div className="card-b timeline">
              {data.history.length ? (
                data.history.map((h, i) => (
                  <div className="tl" key={i}>
                    <i />
                    <div>
                      <div className="sm">{h.description}</div>
                      <div className="xs mut">{fmtDateTime(h.at)} · {h.user ?? 'ระบบ'}</div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="mut sm">ยังไม่มีการดำเนินการจากพนักงาน</p>
              )}
            </div>
          </section>
        </div>
      </div>

      {modal === 'assign' && <AssignDriver code={o.code} canAssign={can('dispatch.assign')} onClose={() => setModal(null)} onAssigned={() => reload()} />}
      {modal === 'payment' && <PaymentModal order={o} onClose={() => setModal(null)} onDone={(d) => setData(d)} />}
      {modal?.startsWith('status-') && <StatusModal order={o} status={modal.slice(7) as 'confirmed' | 'completed' | 'cancelled'} onClose={() => setModal(null)} onDone={(d) => setData(d)} />}
    </>
  );
}

/** Pricing confirmation: estimate lines (read-only) + editable adjustments → final price. */
function PriceReview({ order: o, canEdit, onSaved }: { order: OrderDetail; canEdit: boolean; onSaved: (d: Detail) => void }) {
  const [adj, setAdj] = useState(o.price_adjustments);
  const [note, setNote] = useState(o.admin_note ?? '');
  // Net price typed directly by staff (null = computed from the lines).
  const [override, setOverride] = useState<string | null>(null);
  const { busy, run } = useAction();
  useEffect(() => {
    setAdj(o.price_adjustments);
    setNote(o.admin_note ?? '');
    setOverride(null);
  }, [o]);

  const OVERRIDE_LABEL = 'ปรับราคาสุทธิโดยแอดมิน';
  const lines = override !== null ? adj.filter((a) => a.label !== OVERRIDE_LABEL) : adj;
  const computed = Math.max(0, o.estimated_price + lines.reduce((s, a) => s + (Number(a.amount) || 0), 0));
  const overrideNum = override !== null && override.trim() !== '' ? Math.round(Number(override)) : null;
  const overrideOk = override === null || (overrideNum !== null && Number.isFinite(overrideNum) && overrideNum >= 0);
  const final = overrideNum !== null && overrideOk ? overrideNum : computed;
  const diff = final - computed;
  const minPrice = Math.min(o.paid_amount, o.total); // an overpaid order can still be confirmed at its current price
  const presets = [
    { label: 'ค่ารอเพิ่ม 1 ชม.', amount: 500 },
    { label: 'แวะจุดรับ/ส่งเพิ่ม', amount: 300 },
    { label: 'ค่าทางด่วน/ที่จอด', amount: 150 },
    { label: 'ส่วนลดลูกค้าประจำ', amount: -300 },
  ];
  const valid = lines.every((a) => a.label.trim() && Number.isFinite(Number(a.amount))) && overrideOk && final >= minPrice;

  const save = () =>
    run(async () => {
      const d = await api.post<Detail>(`/orders/${o.code}/review`, {
        adjustments: lines.map((a) => ({ label: a.label.trim(), amount: Math.round(Number(a.amount)) })),
        admin_note: note || null,
        ...(overrideNum !== null ? { final_price: overrideNum } : {}),
      });
      onSaved(d);
    }, 'ยืนยันราคาเรียบร้อย').catch(() => {});

  return (
    <section className="card" style={o.price_status === 'estimated' ? { borderColor: 'var(--red-soft-2)', boxShadow: '0 0 0 3px rgba(200,16,46,.06)' } : undefined}>
      <div className="card-h">
        <h3>ยืนยันราคา (Pricing confirmation)</h3>
        {o.price_status === 'confirmed' && <span className="xs mut">โดย {o.confirmed_by ?? '–'} · {fmtDateTime(o.confirmed_at)}</span>}
      </div>
      <div className="card-b">
        <div className="xs mut" style={{ marginBottom: 4 }}>ราคาประเมินอัตโนมัติ</div>
        {o.price_breakdown.map((l, i) => (
          <div className="price-line sm" key={i}><span className="ink2">{l.label}</span><span className="num">{baht(l.amount)}</span></div>
        ))}
        <div className="price-line sm b"><span>รวมราคาประเมิน</span><span className="num">{baht(o.estimated_price)}</span></div>

        <div className="divider" />
        <div className="row between" style={{ marginBottom: 6 }}>
          <span className="xs mut">รายการปรับราคา (บวก = เพิ่ม, ลบ = ส่วนลด)</span>
        </div>
        {adj.map((a, i) => override !== null && a.label === OVERRIDE_LABEL ? null : (
          <div className="row" key={i} style={{ marginBottom: 8 }}>
            <input className="inp grow" value={a.label} disabled={!canEdit} placeholder="รายการ" aria-label="ชื่อรายการ" onChange={(e) => setAdj(adj.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input className="inp num" style={{ width: 110, textAlign: 'right' }} type="number" step={10} value={a.amount} disabled={!canEdit} aria-label="จำนวนเงิน" onChange={(e) => setAdj(adj.map((x, j) => (j === i ? { ...x, amount: e.target.value === '' ? 0 : Number(e.target.value) } : x)))} />
            {canEdit && <button className="ibtn" onClick={() => setAdj(adj.filter((_, j) => j !== i))} aria-label="ลบรายการ"><ITrash size={15} /></button>}
          </div>
        ))}
        {canEdit && (
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm ghost" onClick={() => setAdj([...adj, { label: '', amount: 0 }])}><IPlus size={14} /> เพิ่มรายการ</button>
            {presets.map((p) => (
              <button key={p.label} className="btn sm soft" onClick={() => setAdj([...adj, p])}>{p.label} {p.amount > 0 ? '+' : ''}{p.amount}</button>
            ))}
          </div>
        )}
        <div className="price-total">
          <span>ราคาสุทธิ</span>
          {override === null ? (
            <span className="row" style={{ gap: 8 }}>
              <span className="num money">{baht(final)}</span>
              {canEdit && (
                <button className="btn sm ghost" onClick={() => setOverride(String(computed))} title="พิมพ์ราคาสุทธิเอง">
                  <IEdit size={14} /> แก้ราคา
                </button>
              )}
            </span>
          ) : (
            <span className="row" style={{ gap: 6 }}>
              <span className="sm mut" style={{ fontWeight: 400 }}>฿</span>
              <input
                className={`inp num ${overrideOk ? '' : 'err'}`}
                style={{ width: 140, textAlign: 'right', fontSize: 18, fontWeight: 600, height: 40 }}
                type="number"
                min={0}
                step={10}
                value={override}
                autoFocus
                aria-label="ราคาสุทธิใหม่"
                onChange={(e) => setOverride(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setOverride(null)}
              />
              <button className="ibtn" onClick={() => setOverride(null)} aria-label="ยกเลิกการแก้ราคา" title="ใช้ราคาตามรายการ"><IX size={15} /></button>
            </span>
          )}
        </div>
        {override !== null && (
          <div className={`xs ${final < minPrice ? 'red' : 'mut'}`} style={{ marginTop: 4 }}>
            {final < minPrice
              ? `ต่ำกว่ายอดที่ลูกค้าชำระแล้ว ${baht(minPrice)}`
              : diff === 0
                ? 'เท่ากับราคาตามรายการ'
                : `ส่วนต่าง ${diff > 0 ? '+' : ''}${baht(diff)} จะบันทึกเป็นรายการ “${OVERRIDE_LABEL}”`}
          </div>
        )}
        <div className="xs mut" style={{ marginTop: 2 }}>มัดจำ 30% ≈ {baht(Math.ceil((final * 0.3) / 10) * 10)} · ลูกค้าจะเห็นราคานี้ในหน้าสถานะการจองทันที</div>

        <Field label="บันทึกภายใน (ลูกค้าไม่เห็น)" className="" >
          <textarea className="inp" value={note} disabled={!canEdit} onChange={(e) => setNote(e.target.value)} placeholder="เช่น โทรยืนยันกับลูกค้าแล้ว ขอรถเพิ่มที่นั่งเด็ก" style={{ marginTop: 4 }} />
        </Field>
        {canEdit && (
          <button className="btn block" style={{ marginTop: 12 }} disabled={busy || !valid} onClick={save}>
            {busy ? <span className="spinner" /> : o.price_status === 'confirmed' ? 'บันทึกราคาใหม่' : `ยืนยันราคา ${baht(final)}`}
          </button>
        )}
      </div>
    </section>
  );
}

function PaymentModal({ order: o, onClose, onDone }: { order: OrderDetail; onClose: () => void; onDone: (d: Detail) => void }) {
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('bank_transfer');
  const [amount, setAmount] = useState(String(o.outstanding));
  const [ref, setRef] = useState('');
  const { busy, run } = useAction();
  const n = Number(amount);
  const save = () =>
    run(async () => {
      onDone(await api.post<Detail>(`/orders/${o.code}/payments`, { method, amount: Math.round(n), reference: ref || null }));
      onClose();
    }, 'บันทึกรับเงินแล้ว').catch(() => {});

  return (
    <Modal
      title="บันทึกรับเงิน (เงินสด / โอนเข้าบัญชี)"
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !(n > 0 && n <= o.outstanding)} onClick={save}>{busy ? <span className="spinner" /> : `บันทึก ${baht(n || 0)}`}</button></>}
    >
      <div className="stack">
        <div className="seg" role="radiogroup">
          {(['bank_transfer', 'cash'] as const).map((m) => <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)} role="radio" aria-checked={method === m}>{METHOD[m]}</button>)}
        </div>
        <Field label="จำนวนเงิน (บาท)" hint={`ยอดค้าง ${baht(o.outstanding)}`}>
          <input className="inp num" type="number" min={1} max={o.outstanding} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="เลขอ้างอิง (ถ้ามี)" hint="เช่น เลขที่สลิปโอนเงิน">
          <input className="inp" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function StatusModal({ order: o, status, onClose, onDone }: { order: OrderDetail; status: 'confirmed' | 'completed' | 'cancelled'; onClose: () => void; onDone: (d: Detail) => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  const text = {
    confirmed: { title: 'ยืนยันงาน', body: `ยืนยันงาน ${o.code} ราคา ${baht(o.total)} ${o.driver ? `คนขับ ${o.driver}` : '(ยังไม่มีคนขับ)'}`, ok: 'ยืนยันงาน' },
    completed: { title: 'ปิดงาน', body: `ปิดงาน ${o.code} เป็น “เสร็จสิ้น” ${o.outstanding ? `— ยังมียอดค้าง ${baht(o.outstanding)}` : ''}`, ok: 'ปิดงาน' },
    cancelled: { title: 'ยกเลิกการจอง', body: `ยกเลิก ${o.code}${o.paid_amount ? ` — ลูกค้าชำระแล้ว ${baht(o.paid_amount)} โปรดดำเนินการคืนเงินตามนโยบาย` : ''}`, ok: 'ยกเลิกการจอง' },
  }[status];
  const save = () =>
    run(async () => {
      onDone(await api.post<Detail>(`/orders/${o.code}/status`, { status, reason: reason || null }));
      onClose();
    }, `${text.title}เรียบร้อย`).catch(() => {});

  return (
    <Modal title={text.title} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>กลับ</button><button className={status === 'cancelled' ? 'btn bad' : 'btn'} disabled={busy || (status === 'cancelled' && !reason.trim())} onClick={save}>{busy ? <span className="spinner" /> : text.ok}</button></>}>
      <div className="stack">
        <p>{text.body}</p>
        {status === 'cancelled' && (
          <Field label="เหตุผลการยกเลิก *">
            <input className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ลูกค้าเปลี่ยนแผนการเดินทาง" autoFocus />
          </Field>
        )}
      </div>
    </Modal>
  );
}

const RESPONSE: Record<string, [string, string]> = {
  pending: ['รอคนขับตอบรับ', 'warn'],
  accepted: ['คนขับรับงานแล้ว', 'good'],
  declined: ['คนขับปฏิเสธ · รอมอบหมายใหม่', 'red'],
  expired: ['ไม่ตอบรับภายในเวลา · รอมอบหมายใหม่', 'red'],
};

/** What the driver recorded in the Driver Portal: response, steps and photos (older trips may also have a signature or odometer). */
function TripProgress({ order: o }: { order: OrderDetail }) {
  const [zoom, setZoom] = useState<{ url: string; label: string } | null>(null);
  const media = o.media ?? [];
  const events = o.trip_events ?? [];
  if (!o.driver_response && !events.length && !media.length) return null;
  const url = (id: number) => `${ADMIN_API}/orders/${o.code}/media/${id}`;
  return (
    <section className="card">
      <div className="card-h">
        <h3>การเดินทาง (Driver Portal)</h3>
        {o.driver_response && <Badge tone={RESPONSE[o.driver_response]?.[1]} dot>{RESPONSE[o.driver_response]?.[0]}</Badge>}
      </div>
      <div className="card-b stack">
        {o.driver_response === 'pending' && o.offer_expires_at && <p className="xs mut">ต้องตอบรับภายใน {fmtTime(o.offer_expires_at)} มิฉะนั้นงานจะกลับไปรอมอบหมาย</p>}
        {events.length > 0 ? (
          <div className="timeline">
            {events.map((e, i) => (
              <div className="tl" key={i}>
                <i />
                <div>
                  <div className="sm b">{e.label}</div>
                  <div className="xs mut">
                    {fmtDateTime(e.at)}
                    {e.odometer ? ` · เลขไมล์ ${e.odometer.toLocaleString('th-TH')}` : ''}
                    {e.lat && e.lng ? <> · <a className="red" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}`}>พิกัด</a></> : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          o.driver_response === 'accepted' && <p className="sm mut">คนขับยังไม่ได้เริ่มงาน</p>
        )}
        {o.odometer_start && o.odometer_end ? <p className="sm">ระยะทางจริงจากเลขไมล์: <b>{(o.odometer_end - o.odometer_start).toLocaleString('th-TH')} กม.</b></p> : null}
        {media.length > 0 && (
          <div className="row wrap" style={{ gap: 8 }}>
            {media.map((m) => (
              <button key={m.id} onClick={() => setZoom({ url: url(m.id), label: m.label })} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 0, background: m.kind === 'signature' ? '#fff' : 'var(--grey-soft)', cursor: 'zoom-in', width: 96, height: 96, overflow: 'hidden' }} title={`${m.label} · ${fmtDateTime(m.taken_at)}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url(m.id)} alt={m.label} style={{ width: '100%', height: '100%', objectFit: m.kind === 'signature' ? 'contain' : 'cover' }} />
              </button>
            ))}
          </div>
        )}
      </div>
      {zoom && (
        <Modal title={zoom.label} size="lg" onClose={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom.url} alt={zoom.label} style={{ width: '100%', borderRadius: 12, background: '#fafafa' }} />
        </Modal>
      )}
    </section>
  );
}
/** Agent Program: who referred the booking and the commission status. Staff with agents.manage can attach or remove an agent. */
function AgentCard({ order: o, canEdit, onSaved }: { order: OrderDetail; canEdit: boolean; onSaved: (d: Detail) => void }) {
  const [editing, setEditing] = useState(false);
  const [options, setOptions] = useState<{ id: number; code: string; name: string; rate: number }[] | null>(null);
  const [pick, setPick] = useState<string>(o.agent ? String(o.agent.id) : '');
  const { busy, run } = useAction();
  const c = o.agent?.commission ?? null;
  const locked = c?.status === 'paid';

  const open = () => {
    setEditing(true);
    if (!options) api.get<{ agents: { id: number; code: string; name: string; rate: number }[] }>('/agents/options').then((r) => setOptions(r.agents)).catch(() => setOptions([]));
  };
  const save = () =>
    run(async () => {
      onSaved(await api.put<Detail>(`/orders/${o.code}/agent`, { agent_id: pick ? Number(pick) : null }));
      setEditing(false);
      window.dispatchEvent(new Event('agents:refresh'));
    }, pick ? 'ผูก agent แล้ว' : 'นำ agent ออกแล้ว').catch(() => {});

  return (
    <section className="card">
      <div className="card-h">
        <h3>Agent</h3>
        {canEdit && !locked && !editing && <button className="btn sm ghost" onClick={open}>{o.agent ? 'เปลี่ยน / เอาออก' : 'ผูก agent'}</button>}
      </div>
      <div className="card-b">
        {editing ? (
          <div className="col" style={{ gap: 10 }}>
            <select className="inp" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="เลือก agent">
              <option value="">— ไม่มี agent —</option>
              {options?.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name} ({a.rate}%)</option>)}
            </select>
            <p className="xs mut">ใช้อัตราปัจจุบันของ agent · ถ้าลูกค้าจ่ายแล้วจะสร้างหรือปรับค่าคอมให้อัตโนมัติ</p>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn sm ghost" onClick={() => setEditing(false)}>ยกเลิก</button>
              <button className="btn sm" disabled={busy || pick === (o.agent ? String(o.agent.id) : '')} onClick={save}>บันทึก</button>
            </div>
          </div>
        ) : o.agent ? (
          <dl className="ag-dl">
            <dt>แนะนำโดย</dt>
            <dd><Link className="red b" href={ap('/agents')}>{o.agent.name}</Link> {o.agent.code && <code className="ag-code">{o.agent.code}</code>}</dd>
            <dt>อัตรา ณ ตอนจอง</dt><dd>{o.agent.rate ?? '–'}%</dd>
            <dt>ค่าคอม</dt>
            <dd>
              {c ? (
                <>
                  <b className="num">{baht(c.amount)}</b> <Badge tone={c.status === 'paid' ? 'good' : c.status === 'void' ? '' : c.status === 'ready' ? 'info' : 'red'} dot>{c.status_label}</Badge>
                  <div className="xs mut">จากยอดที่ลูกค้าจ่าย {baht(c.base_amount)}{c.void_reason ? ` · ${c.void_reason}` : ''}</div>
                </>
              ) : (
                <span className="mut">ยังไม่มี · สร้างเมื่อลูกค้าชำระเงิน</span>
              )}
            </dd>
          </dl>
        ) : (
          <p className="mut sm">การจองนี้ไม่ได้มาจาก agent</p>
        )}
        {locked && <p className="xs mut" style={{ marginTop: 8 }}>ค่าคอมจ่ายแล้ว เปลี่ยน agent ไม่ได้</p>}
        {!locked && o.agent && !editing && <p className="xs mut" style={{ marginTop: 8 }}>ถ้ายกเลิกการจองนี้ ค่าคอมจะถูกยกเลิกอัตโนมัติ</p>}
      </div>
    </section>
  );
}
