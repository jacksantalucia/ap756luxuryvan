'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { saveTrip } from '@/lib/myTrips';
import type { Booking } from '@/lib/types';
import { IconPhone, IconShield, IconTag } from './Icons';

/** Opens a booking with its number and the phone number it was made with. */
export default function BookingUnlock({ code: fixed, onOpen }: { code?: string; onOpen: (b: Booking) => void }) {
  const [code, setCode] = useState(fixed ?? '');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const b = await api.lookup(code.trim(), phone);
      saveTrip(b);
      onOpen(b);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ค้นหาไม่สำเร็จ กรุณาลองใหม่');
      setBusy(false);
    }
  };

  return (
    <form className="card pad col gap-12" onSubmit={submit}>
      <div>
        <b>{fixed ? 'ยืนยันว่าเป็นการจองของคุณ' : 'ค้นหาการจอง'}</b>
        <p className="mut xs">ใช้รหัสการจองคู่กับเบอร์โทรที่ใช้จอง</p>
      </div>
      <label className="fld">
        <IconTag size={18} className="fld-ico" />
        <input aria-label="รหัสการจอง" placeholder="รหัสการจอง เช่น APWB12AB34" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} readOnly={!!fixed} required />
      </label>
      <label className="fld">
        <IconPhone size={18} className="fld-ico" />
        <input aria-label="เบอร์โทรที่ใช้จอง" placeholder="เบอร์โทรที่ใช้จอง" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required />
      </label>
      {error && <div className="alert" role="alert" style={{ margin: 0 }}>{error}</div>}
      <button className="btn" disabled={busy}><IconShield size={18} /> {busy ? 'กำลังค้นหา…' : 'ดูการจอง'}</button>
    </form>
  );
}
