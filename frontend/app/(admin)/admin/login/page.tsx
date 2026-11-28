'use client';

import { useEffect, useState } from 'react';
import { adminFetch, AdminApiError } from '@/lib/admin/api';
import { ADMIN_API, ADMIN_BASE, ap } from '@/lib/admin/paths';
import type { Session } from '@/lib/admin/types';
import { IEye, IEyeOff, IShield } from '@/components/admin/icons';

/** Only same-site back-office paths are allowed after login (no open redirect). */
function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next') ?? '';
  const ok = (n === ADMIN_BASE || n.startsWith(ADMIN_BASE + '/')) && /^\/[\w\-/?=&%.]*$/.test(n) && !n.startsWith('//') && !n.startsWith(ap('/login'));
  return ok ? n : ap();
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Already signed in → go straight in.
  useEffect(() => {
    fetch(`${ADMIN_API}/auth/me`, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
      .then((r) => r.ok && window.location.replace(safeNext()))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const s = await adminFetch<Session>('/auth/login', { method: 'POST', body: { email: email.trim(), password } });
      window.location.replace(s.user.must_change_password ? ap('/account?force=1') : safeNext());
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่');
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <section className="login-art">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark" style={{ background: '#fff', color: 'var(--red)' }}>AP</span>
          <span>
            <b style={{ color: '#fff' }}>AP756 LUXURY VAN</b>
            <span style={{ color: 'rgba(255,255,255,.8)' }}>BACK OFFICE</span>
          </span>
        </div>
        <div className="hide-sm">
          <h2>ระบบหลังบ้านสำหรับทีมงาน AP756</h2>
          <p>ยืนยันราคา จัดคิวรถและคนขับ ดูแลลูกค้า จัดการเนื้อหาเว็บไซต์ และรายงานการเงิน ในที่เดียว</p>
        </div>
        <p className="xs" style={{ opacity: 0.7 }}>
          สำหรับพนักงานที่ได้รับอนุญาตเท่านั้น · ทุกการใช้งานถูกบันทึก
        </p>
      </section>

      <section className="login-pane">
        <form className="login-box stack" onSubmit={submit} noValidate>
          <div>
            <h1>เข้าสู่ระบบ</h1>
            <p className="mut">ใช้อีเมลและรหัสผ่านที่ได้รับจาก IT Admin</p>
          </div>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <div className="fld">
            <label htmlFor="email">อีเมล</label>
            <input id="email" className="inp" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div className="fld">
            <label htmlFor="pw">รหัสผ่าน</label>
            <div className="pw">
              <input id="pw" className="inp" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>
                {show ? <IEyeOff size={18} /> : <IEye size={18} />}
              </button>
            </div>
          </div>
          <button className="btn block" style={{ height: 44 }} disabled={busy || !email || !password}>
            {busy ? <span className="spinner" /> : 'เข้าสู่ระบบ'}
          </button>
          <p className="xs mut row" style={{ justifyContent: 'center' }}>
            <IShield size={14} /> ลืมรหัสผ่าน? ติดต่อ IT Admin เพื่อรีเซ็ต
          </p>
        </form>
      </section>
    </div>
  );
}
