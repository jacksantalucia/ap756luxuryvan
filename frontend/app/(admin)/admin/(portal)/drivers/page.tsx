'use client';

import { useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { DRIVER_STATUS, fmtDate, fmtTime, LANG, relTime } from '@/lib/admin/format';
import type { Driver } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import { IAlert, IEdit, IKey, IPhone, IPlus, ISearch, IStar } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, SecretBox, useAction, useConfirm, useDebounced, useLoad } from '@/components/admin/ui';

export default function DriversPage() {
  return (
    <Guard perm={['drivers.view', 'dispatch.view']}>
      <Drivers />
    </Guard>
  );
}

function Drivers() {
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useLoad((s) => api.get<{ data: Driver[]; vehicles: { id: number; name: string }[] }>(`/drivers${qs({ q: dq, status })}`, s), [dq, status]);
  const [edit, setEdit] = useState<Driver | 'new' | null>(null);
  const [account, setAccount] = useState<Driver | null>(null);

  return (
    <>
      <PageHeader
        title="คนขับรถ"
        sub="ข้อมูลคนขับ ใบขับขี่ รถประจำ และภาระงาน"
        actions={can('drivers.manage') && <button className="btn" onClick={() => setEdit('new')}><IPlus size={16} /> เพิ่มคนขับ</button>}
      />
      <div className="card">
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="search">
              <ISearch size={16} />
              <input className="inp" placeholder="ค้นหาชื่อ เบอร์โทร ทะเบียนรถ" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" />
            </div>
            <select className="inp" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="สถานะ">
              <option value="">ทุกสถานะ</option>
              {Object.entries(DRIVER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        {error ? (
          <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>
        ) : loading && !data ? (
          <Loading />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>คนขับ</th>
                  <th>รถประจำ</th>
                  <th>ใบขับขี่</th>
                  <th>ภาษา</th>
                  <th className="num">งานวันนี้</th>
                  <th className="num">งานที่จะถึง</th>
                  <th className="num">เสร็จ 30 วัน</th>
                  <th>สถานะ</th>
                  <th>Driver Portal</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.data.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="row">
                        <span className="avatar">{d.name.slice(0, 1)}</span>
                        <div>
                          <b>{d.name}</b> {d.nickname && <span className="mut">({d.nickname})</span>}
                          <div className="xs mut row" style={{ gap: 8 }}>
                            <a href={`tel:${d.phone}`} className="row" style={{ gap: 3 }}><IPhone size={12} />{d.phone}</a>
                            <span className="row" style={{ gap: 2 }}><IStar size={12} style={{ color: '#e9a100' }} />{d.rating.toFixed(1)}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="sm">{d.vehicle ?? '–'}<div className="xs mut">{d.plate_no}</div></td>
                    <td className="sm">
                      {d.license_no ?? '–'}
                      <div className={`xs ${d.license_expiring ? 'red' : 'mut'}`}>
                        {d.license_expiring && <IAlert size={12} style={{ verticalAlign: -2 }} />} หมดอายุ {fmtDate(d.license_expiry)}
                      </div>
                    </td>
                    <td className="xs">{d.languages.map((l) => LANG[l] ?? l).join(', ')}</td>
                    <td className="num">{d.trips_today}</td>
                    <td className="num">{d.trips_upcoming}</td>
                    <td className="num">{d.trips_done_30d}</td>
                    <td><Badge tone={d.status === 'active' ? 'good' : d.status === 'off' ? 'warn' : ''} dot>{DRIVER_STATUS[d.status]}</Badge></td>
                    <td className="sm">
                      {d.has_account ? (
                        <>
                          <Badge tone={d.account_active ? (d.account_must_change ? 'warn' : 'good') : ''} dot>{!d.account_active ? 'ปิดบัญชี' : d.account_must_change ? 'รอเข้าครั้งแรก' : 'ใช้งานอยู่'}</Badge>
                          <div className="xs mut">
                            {d.clock_in ? `เข้างาน ${fmtTime(d.clock_in)}${d.clock_out ? ` · ออก ${fmtTime(d.clock_out)}` : ''}` : 'ยังไม่ลงเวลาวันนี้'}
                            {d.account_active && !d.is_available && <span className="red"> · ปิดรับงาน</span>}
                          </div>
                        </>
                      ) : (
                        <span className="mut xs">ยังไม่มีบัญชี</span>
                      )}
                    </td>
                    <td className="right nowrap">
                      {can('drivers.manage') && d.status !== 'inactive' && (
                        <button className="btn sm ghost" onClick={() => setAccount(d)} title="บัญชีเข้าใช้ Driver Portal"><IKey size={14} /> {d.has_account ? 'บัญชี' : 'สร้างบัญชี'}</button>
                      )}{' '}
                      {can('drivers.manage') && <button className="ibtn" onClick={() => setEdit(d)} aria-label={`แก้ไข ${d.name}`}><IEdit size={16} /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>ยังไม่มีข้อมูลคนขับ</Empty>}
          </div>
        )}
      </div>
      {account && <AccountModal driver={account} onClose={() => setAccount(null)} onChanged={reload} />}
      {edit && <DriverForm vehicles={data?.vehicles ?? []} driver={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function DriverForm({ driver, vehicles, onClose, onSaved }: { driver: Driver | null; vehicles: { id: number; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: driver?.name ?? '',
    nickname: driver?.nickname ?? '',
    phone: driver?.phone ?? '',
    line_id: driver?.line_id ?? '',
    license_no: driver?.license_no ?? '',
    license_expiry: driver?.license_expiry ?? '',
    vehicle_id: driver?.vehicle_id ? String(driver.vehicle_id) : '',
    plate_no: driver?.plate_no ?? '',
    status: driver?.status ?? 'active',
    languages: driver?.languages ?? ['th'],
    rating: String(driver?.rating ?? 5),
    notes: driver?.notes ?? '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const set = (k: keyof typeof f, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  // Only models on sale are offered; a driver whose model was hidden since keeps it until someone picks another.
  const own = driver?.vehicle_id && !vehicles.some((v) => v.id === driver.vehicle_id) ? [{ id: driver.vehicle_id, name: `${driver.vehicle} (เลิกใช้แล้ว)` }] : [];

  const save = () =>
    run(async () => {
      const body = { ...f, vehicle_id: f.vehicle_id ? Number(f.vehicle_id) : null, rating: Number(f.rating), license_expiry: f.license_expiry || null };
      try {
        driver ? await api.put(`/drivers/${driver.id}`, body) : await api.post('/drivers', body);
        onSaved();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, driver ? 'บันทึกข้อมูลคนขับแล้ว' : 'เพิ่มคนขับแล้ว').catch(() => {});

  const remove = async () => {
    if (!driver || !(await confirm(`ลบ ${driver.name}? หากมีประวัติงาน ระบบจะเปลี่ยนเป็น “ไม่ได้ทำงานแล้ว” แทนการลบ`, 'ลบ', true))) return;
    run(async () => { await api.del(`/drivers/${driver.id}`); onSaved(); }, 'ดำเนินการแล้ว').catch(() => {});
  };

  return (
    <Modal
      size="lg"
      title={driver ? `แก้ไขข้อมูล ${driver.name}` : 'เพิ่มคนขับ'}
      onClose={onClose}
      footer={
        <>
          {driver && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={remove}>ลบ</button>}
          <button className="btn ghost" onClick={onClose}>ยกเลิก</button>
          <button className="btn" disabled={busy || !f.name || !f.phone} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </>
      }
    >
      <div className="grid2">
        <Field label="ชื่อ-นามสกุล *" error={errs.name}><input className="inp" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="ชื่อเล่น"><input className="inp" value={f.nickname} onChange={(e) => set('nickname', e.target.value)} /></Field>
        <Field label="เบอร์โทร *" error={errs.phone}><input className="inp" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="LINE ID"><input className="inp" value={f.line_id} onChange={(e) => set('line_id', e.target.value)} /></Field>
        <Field label="เลขที่ใบขับขี่" error={errs.license_no}><input className="inp" value={f.license_no} onChange={(e) => set('license_no', e.target.value)} /></Field>
        <Field label="วันหมดอายุใบขับขี่" error={errs.license_expiry}><input className="inp" type="date" value={f.license_expiry} onChange={(e) => set('license_expiry', e.target.value)} /></Field>
        <Field label="รถประจำ (รุ่น)">
          <select className="inp" value={f.vehicle_id} onChange={(e) => set('vehicle_id', e.target.value)}>
            <option value="">ไม่ระบุ</option>
            {[...own, ...vehicles].map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Field>
        <Field label="ทะเบียนรถ"><input className="inp" value={f.plate_no} onChange={(e) => set('plate_no', e.target.value)} /></Field>
        <Field label="สถานะ">
          <select className="inp" value={f.status} onChange={(e) => set('status', e.target.value)}>
            {Object.entries(DRIVER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="คะแนน (1-5)" error={errs.rating}><input className="inp" type="number" min={1} max={5} step={0.1} value={f.rating} onChange={(e) => set('rating', e.target.value)} /></Field>
        <Field label="ภาษาที่สื่อสารได้" className="span2">
          <div className="row wrap">
            {Object.entries(LANG).map(([k, v]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={f.languages.includes(k)} onChange={(e) => set('languages', e.target.checked ? [...f.languages, k] : f.languages.filter((x) => x !== k))} /> {v}
              </label>
            ))}
          </div>
        </Field>
        <Field label="หมายเหตุ" className="span2"><textarea className="inp" value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
      {dialog}
    </Modal>
  );
}

/** Create / reset / disable a driver's Driver Portal account. */
function AccountModal({ driver, onClose, onChanged }: { driver: Driver; onClose: () => void; onChanged: () => void }) {
  const [secret, setSecret] = useState<{ phone: string; temporary_password: string } | null>(null);
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/driver` : '/driver';

  const issue = () =>
    run(async () => {
      setSecret(await api.post<{ phone: string; temporary_password: string }>(`/drivers/${driver.id}/account`));
      onChanged();
    }, driver.has_account ? 'รีเซ็ตรหัสแล้ว' : 'สร้างบัญชีแล้ว').catch(() => {});
  const disable = async () => {
    if (!(await confirm(`ปิดบัญชี Driver Portal ของ ${driver.name}? คนขับจะออกจากระบบทันที และงานที่มอบหมายใหม่ต้องยืนยันทางโทรศัพท์`, 'ปิดบัญชี', true))) return;
    run(async () => { await api.del(`/drivers/${driver.id}/account`); onChanged(); onClose(); }, 'ปิดบัญชีแล้ว').catch(() => {});
  };

  return (
    <Modal title={`Driver Portal · ${driver.name}`} onClose={onClose} footer={<button className="btn ghost" onClick={onClose}>ปิด</button>}>
      <div className="stack">
        {secret ? (
          <>
            <p>ส่งข้อมูลนี้ให้ <b>{driver.name}</b> (เช่น ทาง LINE ส่วนตัว) คนขับต้องตั้งรหัสใหม่เมื่อเข้าครั้งแรก</p>
            <dl className="kv">
              <dt>ลิงก์เข้าใช้งาน</dt><dd><code>{portalUrl}</code></dd>
              <dt>เบอร์โทร</dt><dd className="num">{secret.phone}</dd>
              <dt>รหัสชั่วคราว</dt><dd><SecretBox value={secret.temporary_password} /></dd>
            </dl>
            <div className="alert warn xs">รหัสนี้แสดงเพียงครั้งเดียว</div>
          </>
        ) : (
          <>
            <dl className="kv">
              <dt>สถานะบัญชี</dt>
              <dd>{driver.has_account ? (driver.account_active ? (driver.account_must_change ? 'สร้างแล้ว · รอเข้าใช้ครั้งแรก' : 'ใช้งานอยู่') : 'ปิดบัญชี') : 'ยังไม่มีบัญชี'}</dd>
              <dt>เข้าระบบด้วย</dt><dd>เบอร์โทร <b className="num">{driver.phone}</b> + รหัสผ่าน</dd>
              <dt>เข้าระบบล่าสุด</dt><dd>{relTime(driver.last_login_at)}</dd>
              <dt>ลิงก์</dt><dd><code>{portalUrl}</code></dd>
            </dl>
            <div className="alert info xs">มีบัญชีแล้ว งานที่มอบหมายให้คนขับคนนี้จะเป็น “รอตอบรับ” จนกว่าคนขับกดรับงานใน Driver Portal</div>
            <div className="row wrap">
              <button className="btn" disabled={busy} onClick={issue}>{busy ? <span className="spinner" /> : driver.has_account ? (driver.account_active ? 'รีเซ็ตรหัสผ่าน' : 'เปิดบัญชีอีกครั้ง + ตั้งรหัสใหม่') : 'สร้างบัญชี + รหัสชั่วคราว'}</button>
              {driver.has_account && driver.account_active && <button className="btn danger" disabled={busy} onClick={disable}>ปิดบัญชี</button>}
            </div>
          </>
        )}
      </div>
      {dialog}
    </Modal>
  );
}