'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { saveTrip } from '@/lib/myTrips';
import type { Booking } from '@/lib/types';
import { IconPhone, IconShield, IconTag } from './Icons';

/** Opens a booking with its number and the phone number it was made with. */
export default function BookingUnlock({ code: fixed, onOpen }: { code?: string; onOpen: (b: Booking) => void }) {
  const { t: { unlock: t }, problem } = useI18n();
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
      setError(problem(err, t.failed));
      setBusy(false);
    }
  };

  return (
    <form className="card pad col gap-12" onSubmit={submit}>
      <div>
        <b>{fixed ? t.confirm : t.find}</b>
        <p className="mut xs">{t.text}</p>
      </div>
      <label className="fld">
        <IconTag size={18} className="fld-ico" />
        <input aria-label={t.code} placeholder={t.codeHint} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} readOnly={!!fixed} required />
      </label>
      <label className="fld">
        <IconPhone size={18} className="fld-ico" />
        <input aria-label={t.phone} placeholder={t.phone} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required />
      </label>
      {error && <div className="alert" role="alert" style={{ margin: 0 }}>{error}</div>}
      <button className="btn" disabled={busy}><IconShield size={18} /> {busy ? t.searching : t.open}</button>
    </form>
  );
}
