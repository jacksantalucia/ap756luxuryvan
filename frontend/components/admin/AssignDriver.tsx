'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, AdminApiError } from '@/lib/admin/api';
import { fmtDateTime, fmtTime } from '@/lib/admin/format';
import { ap } from '@/lib/admin/paths';
import type { Order, Suggestion } from '@/lib/admin/types';
import { IAlert, ICheck, IPhone, IStar } from './icons';
import { Badge, ErrorBox, Loading, Modal, useLoad, useToast } from './ui';

/** Smart-dispatch drawer: ranked drivers for one trip, with conflict protection. */
export default function AssignDriver({ code, onClose, onAssigned, canAssign }: { code: string; onClose: () => void; onAssigned: (o: Order) => void; canAssign: boolean }) {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad((s) => api.get<{ order: Order; suggestions: Suggestion[] }>(`/dispatch/${code}/suggest`, s), [code]);
  const [busy, setBusy] = useState<number | 'none' | null>(null);
  const [conflict, setConflict] = useState<{ driver: Suggestion; message: string } | null>(null);

  const assign = async (driver: Suggestion | null, force = false) => {
    setBusy(driver ? driver.driver_id : 'none');
    try {
      const r = await api.post<{ order: Order }>(`/dispatch/${code}/assign`, { driver_id: driver?.driver_id ?? null, force });
      toast(driver ? (r.order.driver_response === 'pending' ? `ส่งงานให้ ${driver.name} แล้ว · รอตอบรับใน Driver Portal` : `มอบหมายงานให้ ${driver.name} แล้ว`) : 'ยกเลิกการมอบหมายแล้ว');
      onAssigned(r.order);
      onClose();
    } catch (e) {
      if (e instanceof AdminApiError && e.code === 'conflict' && driver) setConflict({ driver, message: e.message });
      else toast(e instanceof Error ? e.message : 'มอบหมายไม่สำเร็จ', true);
    } finally {
      setBusy(null);
    }
  };

  const o = data?.order;
  const firstAvail = data?.suggestions.find((s) => s.available);

  return (
    <Modal drawer title={`มอบหมายคนขับ · ${code}`} onClose={onClose}>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : loading || !data || !o ? (
        <Loading />
      ) : (
        <div className="stack">
          <div className="card card-b" style={{ background: 'var(--surface-2)' }}>
            <b>{o.customer_name}</b>
            <div className="sm ink2">{fmtDateTime(o.pickup_at)} – {fmtTime(o.ends_at)} · {o.vehicle}</div>
            <div className="xs mut">{o.pickup_address} → {o.dropoff_address}</div>
            <Link className="xs red" href={ap(`/orders/${code}`)} onClick={onClose}>ดูรายละเอียดงาน</Link>
          </div>

          {conflict && (
            <div className="alert warn" role="alert" ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
              <IAlert size={18} />
              <div className="grow">
                <b>{conflict.message}</b>
                <div className="xs">ยังต้องการมอบหมายหรือไม่? ระบบจะบันทึกว่ายืนยันแม้คนขับไม่ว่าง</div>
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn sm" onClick={() => assign(conflict.driver, true)}>ยืนยันมอบหมาย</button>
                  <button className="btn sm ghost" onClick={() => setConflict(null)}>ยกเลิก</button>
                </div>
              </div>
            </div>
          )}

          <p className="xs mut">
            เรียงตามความเหมาะสม: ประจำรถรุ่นเดียวกัน · จำนวนงานในวันนั้น · คะแนนคนขับ · ไม่มีงานทับซ้อน (เผื่อเวลา 1 ชม. ก่อน-หลัง)
          </p>

          {data.suggestions.map((s) => (
            <div key={s.driver_id} className={`sugg ${s === firstAvail ? 'best' : ''} ${!s.available ? 'off' : ''}`}>
              <div className="row between">
                <div className="row">
                  <span className="avatar">{s.name.slice(0, 1)}</span>
                  <div>
                    <b>{s.name}</b> {s.nickname && <span className="mut sm">({s.nickname})</span>}
                    <div className="xs mut">
                      {s.vehicle ?? 'ไม่ระบุรถประจำ'} {s.plate_no && `· ${s.plate_no}`}
                    </div>
                  </div>
                </div>
                {s.available ? (
                  <div className="right">
                    <div className="score">{s.score}</div>
                    <div className="xs mut">คะแนนจับคู่</div>
                  </div>
                ) : (
                  <Badge tone="red">ไม่ว่าง</Badge>
                )}
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                {s === firstAvail && <Badge tone="red"><IStar size={11} /> แนะนำ</Badge>}
                {s.current && <Badge tone="good"><ICheck size={11} /> คนขับปัจจุบัน</Badge>}
                {s.reasons.map((r) => <Badge key={r}>{r}</Badge>)}
                {s.blockers.map((b) => <Badge key={b} tone="warn">{b}</Badge>)}
              </div>
              {canAssign && (
                <div className="row between">
                  <a className="xs ink2 row" style={{ gap: 4 }} href={`tel:${s.phone}`}><IPhone size={13} /> {s.phone}</a>
                  <button className={`btn sm ${s === firstAvail ? '' : 'ghost'}`} disabled={busy !== null || s.current} onClick={() => assign(s)}>
                    {busy === s.driver_id ? <span className="spinner" /> : s.current ? 'มอบหมายแล้ว' : 'มอบหมาย'}
                  </button>
                </div>
              )}
            </div>
          ))}
          {!data.suggestions.length && <div className="alert info">ยังไม่มีข้อมูลคนขับ เพิ่มได้ที่เมนู “คนขับรถ”</div>}

          {canAssign && o.driver_id && (
            <button className="btn danger" disabled={busy !== null} onClick={() => assign(null)}>
              ยกเลิกการมอบหมาย {o.driver}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
