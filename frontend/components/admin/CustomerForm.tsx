'use client';

import { useState } from 'react';
import { api } from '@/lib/admin/api';
import { TIER } from '@/lib/admin/format';
import type { Customer } from '@/lib/admin/types';
import { Field, fieldErrors, Modal, useAction } from './ui';

export default function CustomerForm({ customer, onClose, onSaved }: { customer: Customer | null; onClose: () => void; onSaved: (c: Customer) => void }) {
  const [f, setF] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    email: customer?.email ?? '',
    line_id: customer?.line_id ?? '',
    company: customer?.company ?? '',
    tax_id: customer?.tax_id ?? '',
    address: customer?.address ?? '',
    tier: customer?.tier ?? 'regular',
    tags: (customer?.tags ?? []).join(', '),
    notes: customer?.notes ?? '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const save = () =>
    run(async () => {
      const body = {
        ...f,
        email: f.email || null,
        line_id: f.line_id || null,
        company: f.company || null,
        tax_id: f.tax_id || null,
        address: f.address || null,
        notes: f.notes || null,
        tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
      };
      try {
        const r = customer ? await api.put<{ customer: Customer }>(`/customers/${customer.id}`, body) : await api.post<{ customer: Customer }>('/customers', body);
        onSaved(r.customer);
        onClose();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, customer ? 'บันทึกข้อมูลลูกค้าแล้ว' : 'เพิ่มลูกค้าแล้ว').catch(() => {});

  return (
    <Modal
      size="lg"
      title={customer ? `แก้ไขข้อมูล ${customer.name}` : 'เพิ่มลูกค้า'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>ยกเลิก</button>
          <button className="btn" disabled={busy || !f.name || !f.phone} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </>
      }
    >
      <div className="grid2">
        <Field label="ชื่อ-นามสกุล / ผู้ติดต่อ *" error={errs.name}><input className="inp" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="เบอร์โทร *" error={errs.phone} hint={customer ? 'แก้แล้วจะอัปเดตในการจองทั้งหมดของลูกค้า' : undefined}><input className="inp" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="อีเมล" error={errs.email}><input className="inp" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="LINE ID"><input className="inp" value={f.line_id} onChange={(e) => set('line_id', e.target.value)} /></Field>
        <Field label="ระดับลูกค้า">
          <select className="inp" value={f.tier} onChange={(e) => set('tier', e.target.value)}>
            {Object.entries(TIER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="แท็ก" hint="คั่นด้วยจุลภาค เช่น ลูกค้าประจำ, ต้องการที่นั่งเด็ก"><input className="inp" value={f.tags} onChange={(e) => set('tags', e.target.value)} /></Field>
        <Field label="บริษัท (สำหรับใบกำกับภาษี)"><input className="inp" value={f.company} onChange={(e) => set('company', e.target.value)} /></Field>
        <Field label="เลขประจำตัวผู้เสียภาษี" error={errs.tax_id}><input className="inp" inputMode="numeric" maxLength={13} value={f.tax_id} onChange={(e) => set('tax_id', e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="ที่อยู่" className="span2"><textarea className="inp" value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="บันทึก (ภายใน)" className="span2"><textarea className="inp" value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
