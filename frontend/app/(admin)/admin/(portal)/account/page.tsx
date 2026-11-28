'use client';

import { ap } from '@/lib/admin/paths';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/admin/api';
import type { Session } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import { Field, fieldErrors, PageHeader, useAction } from '@/components/admin/ui';

export default function AccountPage() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}

function Account() {
  const { session, refresh } = useAuth();
  const force = useSearchParams().get('force') === '1' || session?.user.must_change_password;
  const [f, setF] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const strong = f.password.length >= 10 && /[A-Za-z]/.test(f.password) && /\d/.test(f.password);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      try {
        await api.post<Session>('/auth/password', f);
        await refresh();
        setF({ current_password: '', password: '', password_confirmation: '' });
        setErrs({});
        if (force) window.location.replace(ap());
      } catch (err) {
        setErrs(fieldErrors(err));
        throw err;
      }
    }, 'เปลี่ยนรหัสผ่านแล้ว · ออกจากระบบบนอุปกรณ์อื่นทั้งหมด').catch(() => {});
  };

  return (
    <>
      <PageHeader title="บัญชีของฉัน" sub={`${session?.user.name} · ${session?.user.email} · ${session?.user.role?.name}`} />
      <form className="card card-b stack" style={{ maxWidth: 480 }} onSubmit={save}>
        {force && <div className="alert warn">กรุณาตั้งรหัสผ่านใหม่ก่อนเริ่มใช้งาน (รหัสผ่านชั่วคราวใช้ได้ครั้งเดียว)</div>}
        <h3>เปลี่ยนรหัสผ่าน</h3>
        <Field label="รหัสผ่านปัจจุบัน" error={errs.current_password}>
          <input className="inp" type="password" autoComplete="current-password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} required />
        </Field>
        <Field label="รหัสผ่านใหม่" error={errs.password} hint="อย่างน้อย 10 ตัวอักษร มีทั้งตัวอักษรและตัวเลข">
          <input className="inp" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        </Field>
        <Field label="ยืนยันรหัสผ่านใหม่" error={f.password_confirmation && f.password !== f.password_confirmation ? 'รหัสผ่านไม่ตรงกัน' : undefined}>
          <input className="inp" type="password" autoComplete="new-password" value={f.password_confirmation} onChange={(e) => setF({ ...f, password_confirmation: e.target.value })} required />
        </Field>
        <button className="btn" disabled={busy || !f.current_password || !strong || f.password !== f.password_confirmation}>
          {busy ? <span className="spinner" /> : 'บันทึกรหัสผ่านใหม่'}
        </button>
      </form>
    </>
  );
}
