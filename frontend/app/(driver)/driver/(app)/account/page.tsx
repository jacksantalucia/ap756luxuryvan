'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { dapi } from '@/lib/driver/api';
import { IBack } from '@/components/driver/icons';

type Me = { driver: { name: string; phone: string }; must_change_password: boolean };

export default function AccountPage() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}

function Account() {
  const force = useSearchParams().get('force') === '1';
  const [me, setMe] = useState<Me | null>(null);
  const [f, setF] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dapi.get<Me>('/auth/me').then(setMe).catch(() => {});
  }, []);
  const strong = f.password.length >= 8 && /[A-Za-z]/.test(f.password) && /\d/.test(f.password);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrs({});
    setMsg('');
    try {
      await dapi.post('/auth/password', f);
      if (force || me?.must_change_password) {
        window.location.replace('/driver');
        return;
      }
      setF({ current_password: '', password: '', password_confirmation: '' });
      setMsg('เปลี่ยนรหัสผ่านแล้ว');
    } catch (err) {
      const ae = err as { errors?: Record<string, string[]>; message?: string };
      setErrs(Object.fromEntries(Object.entries(ae.errors ?? {}).map(([k, v]) => [k, v[0]])));
      setMsg(ae.message ?? 'บันทึกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await dapi.post('/auth/logout').catch(() => {});
    window.location.replace('/driver/login');
  };

  return (
    <>
      <div className="page-head">
        {!force && <Link href="/driver" className="back" aria-label="กลับ"><IBack /></Link>}
        <h1>บัญชีของฉัน</h1>
      </div>
      <form className="pad stack" onSubmit={save}>
        {(force || me?.must_change_password) && <div className="notice amber">กรุณาตั้งรหัสผ่านใหม่ก่อนเริ่มใช้งาน (รหัสชั่วคราวใช้ได้ครั้งเดียว)</div>}
        {me && <div className="card card-pad"><b>{me.driver.name}</b><div className="mut">{me.driver.phone}</div></div>}
        {!force && <Link href="/driver/cash" className="card card-pad row between"><b>เงินสดที่ต้องส่ง / ประวัติส่งเงิน</b><span className="red">เปิดดู</span></Link>}
        <section className="card card-pad stack">
          <h2 style={{ fontSize: 19 }}>เปลี่ยนรหัสผ่าน</h2>
          <div className="fld"><label>รหัสผ่านปัจจุบัน / รหัสชั่วคราว</label><input className="inp" type="password" autoComplete="current-password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} />{errs.current_password && <span className="err">{errs.current_password}</span>}</div>
          <div className="fld"><label>รหัสผ่านใหม่</label><input className="inp" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><span className="xs mut">อย่างน้อย 8 ตัว มีทั้งตัวอักษรและตัวเลข</span>{errs.password && <span className="err">{errs.password}</span>}</div>
          <div className="fld"><label>ยืนยันรหัสผ่านใหม่</label><input className="inp" type="password" autoComplete="new-password" value={f.password_confirmation} onChange={(e) => setF({ ...f, password_confirmation: e.target.value })} />{f.password_confirmation && f.password !== f.password_confirmation && <span className="err">รหัสผ่านไม่ตรงกัน</span>}</div>
          {msg && <div className={`notice ${Object.keys(errs).length ? 'red' : 'green'}`}>{msg}</div>}
          <button className="btn block" disabled={busy || !f.current_password || !strong || f.password !== f.password_confirmation}>{busy ? <span className="spinner" /> : 'บันทึกรหัสผ่านใหม่'}</button>
        </section>
        {!force && <button type="button" className="btn ghost block" onClick={logout}>ออกจากระบบ</button>}
      </form>
    </>
  );
}
