'use client';

import { useEffect, useState } from 'react';
import { dfetch, DriverApiError } from '@/lib/driver/api';
import { IEye } from '@/components/driver/icons';

function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next') ?? '';
  return /^\/driver(\/[\w\-/]*)?$/.test(n) && !n.startsWith('/driver/login') ? n : '/driver';
}

export default function DriverLogin() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/driver/api/auth/me', { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
      .then((r) => r.ok && window.location.replace(safeNext()))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await dfetch<{ must_change_password: boolean }>('/auth/login', { method: 'POST', body: { phone, password } });
      window.location.replace(r.must_change_password ? '/driver/account?force=1' : safeNext());
    } catch (err) {
      setError(err instanceof DriverApiError ? err.message : 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่');
      setBusy(false);
    }
  };

  return (
    <div className="app no-tab">
      <div className="login-top">
        <div className="logo">AP</div>
        <h1 style={{ fontSize: 28 }}>Driver Portal</h1>
        <p style={{ opacity: 0.85, marginTop: 4 }}>สำหรับคนขับ AP756 Luxury Van</p>
      </div>
      <form className="card login-card stack" onSubmit={submit} noValidate>
        {error && <div className="notice red" role="alert">{error}</div>}
        <div className="fld">
          <label htmlFor="phone">เบอร์โทรศัพท์</label>
          <input id="phone" className="inp" type="tel" inputMode="tel" autoComplete="username" placeholder="08x-xxx-xxxx" value={phone} onChange={(e) => setPhone(e.target.value)} required autoFocus />
        </div>
        <div className="fld">
          <label htmlFor="pw">รหัสผ่าน</label>
          <div className="pw">
            <input id="pw" className="inp" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}><IEye size={20} /></button>
          </div>
        </div>
        <button className="btn block lg" disabled={busy || !phone || !password}>{busy ? <span className="spinner" /> : 'เข้าสู่ระบบ'}</button>
        <p className="xs mut" style={{ textAlign: 'center' }}>ลืมรหัสผ่าน? ติดต่อฝ่ายจัดคิวเพื่อรีเซ็ต</p>
      </form>
    </div>
  );
}
