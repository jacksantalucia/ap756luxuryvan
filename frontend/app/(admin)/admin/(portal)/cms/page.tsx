'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/admin/api';
import { baht, fmtDate } from '@/lib/admin/format';
import type { CmsItem, VehicleRow } from '@/lib/admin/types';
import { IChevR, IEdit, IExternal, IPlus, ITrash } from '@/components/admin/icons';
import { JourneyDefs, JourneyScenePreview } from '@/components/home/ThaiJourney';
import type { JourneyStop } from '@/lib/journey';
import { cleanTranslations, TranslationFields, translationsToSave } from '@/components/admin/TranslationFields';
import type { Translations } from '@/lib/i18n/content';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, useAction, useConfirm, useLoad } from '@/components/admin/ui';

const TABS = [
  { key: 'vehicles', label: 'รถและราคา' },
  { key: 'site', label: 'ข้อมูลติดต่อ / หน้าแรก' },
  { key: 'journey', label: 'Thai Journey (ธีมจังหวัด)' },
  { key: 'announcement', label: 'ประกาศ' },
  { key: 'promotion', label: 'โปรโมชั่น' },
  { key: 'faq', label: 'คำถามที่พบบ่อย' },
] as const;

export default function CmsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('vehicles');
  return (
    <Guard perm="cms.manage">
      <PageHeader
        title="เนื้อหาเว็บไซต์ (CMS)"
        sub="แก้ไขข้อมูลที่ลูกค้าเห็นบนเว็บไซต์ · บันทึกแล้วมีผลภายใน 1 นาที"
        actions={<a className="btn ghost" href="/" target="_blank" rel="noopener noreferrer"><IExternal size={16} /> ดูหน้าเว็บไซต์</a>}
      />
      <div className="card">
        <div className="tabs" style={{ padding: '0 10px' }} role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
        {tab === 'vehicles' && <Vehicles />}
        {tab === 'site' && <SiteSettings />}
        {tab === 'journey' && <JourneySettings />}
        {(tab === 'announcement' || tab === 'promotion' || tab === 'faq') && <Items type={tab} key={tab} />}
      </div>
    </Guard>
  );
}

/* ---------------- Vehicles ---------------- */

const COLORS = [
  { hex: '#0f0f13', label: 'ดำ' },
  { hex: '#f2f2f5', label: 'ขาวมุก' },
  { hex: '#8a8d93', label: 'เทา' },
  { hex: '#1b1b22', label: 'ดำเงา' },
  { hex: '#d91f33', label: 'แดง' },
  { hex: '#1f3a5f', label: 'น้ำเงิน' },
];

const BODY: Record<string, string> = { mpv: 'MPV (ทรงแบบ Alphard)', van: 'รถตู้หลังคาสูง (ทรงแบบ Sprinter)', sedan: 'รถเก๋ง (ทรงแบบ E-Class)' };

const blankVehicle: VehicleRow = {
  id: 0, slug: '', brand: '', model: '', tagline: '', description: '', seats: 7, luggage: 4, color: '#0f0f13', body_style: 'mpv', badge: '',
  base_fare: 2500, included_km: 20, price_per_km: 20, hourly_rate: 950, min_hours: 4, daily_rate: 6900, amenities: ['Wi-Fi', 'น้ำดื่ม', 'ผ้าเย็น', 'ช่องชาร์จ'],
  rating: 5, is_active: true, sort: 0, bookings_count: 0,
};

function Vehicles() {
  const { data, error, loading, reload } = useLoad((s) => api.get<VehicleRow[]>('/cms/vehicles', s), []);
  const [edit, setEdit] = useState<VehicleRow | 'new' | null>(null);
  const { run } = useAction();
  const { confirm, dialog } = useConfirm();

  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading && !data) return <Loading />;

  const remove = async (v: VehicleRow) => {
    if (!(await confirm(<>ลบ <b>{v.brand} {v.model}</b> ออกจากระบบ? ลบแล้วกู้คืนไม่ได้</>, 'ลบรถ', true))) return;
    run(async () => { await api.del(`/cms/vehicles/${v.id}`); reload(); }, 'ลบรถแล้ว').catch(() => {});
  };

  return (
    <>
      <div className="card-b row between wrap">
        <span className="sm mut">รถที่ “แสดง” จะขึ้นบนหน้าเว็บ หน้าจอง และใช้คำนวณราคา · รถที่มีประวัติการจองลบไม่ได้ ให้ใช้ “ซ่อน”</span>
        <button className="btn sm" onClick={() => setEdit('new')}><IPlus size={14} /> เพิ่มรถ</button>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>รถ</th><th className="num">ที่นั่ง</th><th className="num">เที่ยวเดียว</th><th className="num">/กม.</th><th className="num">ชั่วโมง</th><th className="num">รายวัน</th><th>แสดงบนเว็บ</th><th /></tr></thead>
          <tbody>
            {data?.map((v) => (
              <tr key={v.id}>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <span title={`สี ${v.color}`} style={{ width: 14, height: 14, borderRadius: 4, background: v.color, border: '1px solid var(--line-2)', flex: 'none' }} />
                    <b>{v.brand} {v.model}</b> {v.badge && <Badge tone="red">{v.badge}</Badge>}
                  </div>
                  <div className="xs mut">{v.body_style === 'van' ? 'รถตู้หลังคาสูง' : v.body_style === 'sedan' ? 'รถเก๋ง' : 'MPV'} · {v.tagline}</div>
                </td>
                <td className="num">{v.seats} / {v.luggage} ใบ</td>
                <td className="num">{baht(v.base_fare)}<div className="xs mut">รวม {v.included_km} กม.</div></td>
                <td className="num">{baht(v.price_per_km)}</td>
                <td className="num">{baht(v.hourly_rate)}<div className="xs mut">ขั้นต่ำ {v.min_hours} ชม.</div></td>
                <td className="num">{baht(v.daily_rate)}</td>
                <td>
                  <label className="check">
                    <input type="checkbox" checked={v.is_active} onChange={(e) => run(async () => { await api.put(`/cms/vehicles/${v.id}`, { is_active: e.target.checked }); reload(); }, e.target.checked ? 'แสดงรถบนเว็บแล้ว' : 'ซ่อนรถแล้ว').catch(() => {})} />
                    {v.is_active ? 'แสดง' : 'ซ่อน'}
                  </label>
                </td>
                <td className="right nowrap">
                  <button className="ibtn" onClick={() => setEdit(v)} aria-label={`แก้ไข ${v.model}`}><IEdit size={16} /></button>{' '}
                  <button className="ibtn" disabled={v.bookings_count > 0} title={v.bookings_count > 0 ? `มีการจอง ${v.bookings_count} รายการ ใช้ “ซ่อน” แทน` : 'ลบรถ'} onClick={() => remove(v)} aria-label={`ลบ ${v.model}`}><ITrash size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-b xs mut">การเปลี่ยนราคามีผลกับการจองใหม่เท่านั้น การจองเดิมใช้ราคาเดิมหรือราคาที่ยืนยันแล้ว</div>
      {edit && (
        <VehicleForm
          v={edit === 'new' ? null : edit}
          fleet={data ?? []}
          onClose={() => setEdit(null)}
          onSaved={() => { setEdit(null); reload(); }}
        />
      )}
      {dialog}
    </>
  );
}

function VehicleForm({ v, fleet, onClose, onSaved }: { v: VehicleRow | null; fleet: VehicleRow[]; onClose: () => void; onSaved: () => void }) {
  const isNew = !v;
  // New vehicles go to the end of the list by default.
  const src = v ?? { ...blankVehicle, sort: Math.max(0, ...fleet.map((x) => x.sort)) + 1 };
  const [f, setF] = useState({ ...src, amenities: src.amenities.join('\n') });
  // Seat layout: keep (edit only), "auto" from seat count, or copy another vehicle's layout.
  const [layout, setLayout] = useState<string>(isNew ? 'auto' : 'keep');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const set = (k: string, val: unknown) => setF((s) => ({ ...s, [k]: val }));
  const num = (k: keyof VehicleRow, label: string, hint?: string) => (
    <Field label={label} error={errs[k]} hint={hint}><input className="inp num" type="number" min={0} value={String(f[k] ?? '')} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))} /></Field>
  );
  const copied = fleet.find((x) => x.slug === layout);
  const seatsShown = layout === 'auto' ? Number(f.seats) || 0 : copied ? copied.seats : src.seats;

  const save = () =>
    run(async () => {
      const { id, slug, bookings_count, seats, translations, ...rest } = f;
      void id; void slug; void bookings_count;
      const body = {
        ...rest,
        amenities: f.amenities.split('\n').map((a) => a.trim()).filter(Boolean),
        badge: f.badge || null,
        tagline: f.tagline || null,
        ...translationsToSave(translations, src.translations),
        ...(layout !== 'keep' ? { layout_source: layout, seats } : {}),
      };
      try {
        if (isNew) await api.post('/cms/vehicles', body);
        else await api.put(`/cms/vehicles/${src.id}`, body);
        onSaved();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, isNew ? 'เพิ่มรถแล้ว · แสดงบนเว็บภายใน 1 นาที' : 'บันทึกข้อมูลรถแล้ว').catch(() => {});

  return (
    <Modal
      size="lg"
      title={isNew ? 'เพิ่มรถใหม่' : `แก้ไข ${src.brand} ${src.model}`}
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !f.brand.trim() || !f.model.trim() || seatsShown < 1} onClick={save}>{busy ? <span className="spinner" /> : isNew ? 'เพิ่มรถ' : 'บันทึก'}</button></>}
    >
      <div className="grid3">
        <Field label="ยี่ห้อ *" error={errs.brand}><input className="inp" value={f.brand} onChange={(e) => set('brand', e.target.value)} placeholder="เช่น Hyundai" /></Field>
        <Field label="รุ่น *" error={errs.model}><input className="inp" value={f.model} onChange={(e) => set('model', e.target.value)} placeholder="เช่น Staria Lounge" /></Field>
        <Field label="ป้าย (Badge)" hint="เช่น ใหม่ล่าสุด, ยอดนิยม"><input className="inp" value={f.badge ?? ''} onChange={(e) => set('badge', e.target.value)} /></Field>
        <Field label="คำโปรย" className="span2"><input className="inp" value={f.tagline ?? ''} onChange={(e) => set('tagline', e.target.value)} /></Field>
        {num('rating', 'คะแนน (1-5)')}
        <Field label="รายละเอียด" className="span2" error={errs.description}><textarea className="inp" value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="สิ่งอำนวยความสะดวก" hint="บรรทัดละ 1 รายการ"><textarea className="inp" value={f.amenities} onChange={(e) => set('amenities', e.target.value)} /></Field>
        {num('luggage', 'กระเป๋า (ใบ)')}
        {num('sort', 'ลำดับการแสดง')}
      </div>
      <div style={{ marginTop: 14 }}>
        <TranslationFields
          value={f.translations}
          onChange={(t) => set('translations', t)}
          error={(k) => errs[`translations.${k}`]}
          fields={[
            { key: 'badge', label: 'ป้าย', thai: f.badge },
            { key: 'tagline', label: 'คำโปรย', thai: f.tagline },
            { key: 'description', label: 'รายละเอียด', thai: f.description, area: true },
            { key: 'amenities', label: 'สิ่งอำนวยความสะดวก', thai: f.amenities.split('\n') },
          ]}
        />
      </div>

      <div className="divider" />
      <h4 style={{ marginBottom: 10 }}>หน้าตาโมเดล 3D</h4>
      <div className="grid2">
        <Field label="รูปทรงรถ" error={errs.body_style}>
          <select className="inp" value={f.body_style} onChange={(e) => set('body_style', e.target.value)}>
            {Object.entries(BODY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="สีตัวรถ" error={errs.color}>
          <div className="row wrap" style={{ gap: 6 }}>
            {COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                aria-label={`สี${c.label}`}
                aria-pressed={f.color.toLowerCase() === c.hex}
                onClick={() => set('color', c.hex)}
                style={{ width: 30, height: 30, borderRadius: 8, background: c.hex, cursor: 'pointer', border: f.color.toLowerCase() === c.hex ? '2px solid var(--red)' : '1px solid var(--line-2)', boxShadow: f.color.toLowerCase() === c.hex ? '0 0 0 2px #fff inset' : undefined }}
              />
            ))}
            <input type="color" value={f.color} onChange={(e) => set('color', e.target.value)} aria-label="เลือกสีเอง" style={{ width: 36, height: 30, border: 0, background: 'none', padding: 0, cursor: 'pointer' }} />
          </div>
        </Field>
      </div>

      <div className="divider" />
      <h4 style={{ marginBottom: 10 }}>ผังที่นั่ง</h4>
      <div className="grid2">
        <Field label="ที่มาของผังที่นั่ง" error={errs.layout_source}>
          <select className="inp" value={layout} onChange={(e) => setLayout(e.target.value)}>
            {!isNew && <option value="keep">ใช้ผังเดิม ({src.seats} ที่นั่ง)</option>}
            <option value="auto">สร้างอัตโนมัติจากจำนวนที่นั่ง</option>
            {fleet.filter((x) => x.id !== src.id).map((x) => <option key={x.slug} value={x.slug}>คัดลอกผังจาก {x.brand} {x.model} ({x.seats} ที่นั่ง)</option>)}
          </select>
        </Field>
        {layout === 'auto' ? (
          <Field label="จำนวนที่นั่งผู้โดยสาร" error={errs.seats} hint="รวมเบาะหน้าข้างคนขับ ไม่รวมคนขับ (1-16)">
            <input className="inp num" type="number" min={1} max={16} value={String(f.seats ?? '')} onChange={(e) => set('seats', e.target.value === '' ? '' : Number(e.target.value))} />
          </Field>
        ) : (
          <div className="fld"><label>จำนวนที่นั่ง</label><div className="inp" style={{ display: 'flex', alignItems: 'center', background: 'var(--surface-2)' }}>{seatsShown} ที่นั่ง</div></div>
        )}
      </div>

      <div className="divider" />
      <h4 style={{ marginBottom: 10 }}>ราคา (บาท)</h4>
      <div className="grid3">
        {num('base_fare', 'เที่ยวเดียว เริ่มต้น')}
        {num('included_km', 'รวมระยะทาง (กม.)')}
        {num('price_per_km', 'กม. ต่อไป (บาท/กม.)')}
        {num('hourly_rate', 'เหมาชั่วโมง (บาท/ชม.)')}
        {num('min_hours', 'ขั้นต่ำ (ชม.)')}
        {num('daily_rate', 'เหมารายวัน (บาท/วัน)')}
      </div>
    </Modal>
  );
}
/* ---------------- Site settings ---------------- */

type Settings = {
  contact: { phones: { label: string; tel: string }[]; facebook: string | null; line_id: string | null; line_url: string | null; whatsapp: string | null; wechat_id: string | null; email: string | null; address: string | null };
  hero: { eyebrow: string | null; title: string | null; subtitle: string | null; translations?: Translations<{ eyebrow: string; title: string; subtitle: string }> };
  company: { legal_name: string | null; tax_id: string | null; address: string | null; vat_registered: boolean; vat_rate: number };
};

function SiteSettings() {
  const { data, error, loading, reload } = useLoad((s) => api.get<Settings>('/cms/settings', s), []);
  const [f, setF] = useState<Settings | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => { if (data) setF(structuredClone(data)); }, [data]);

  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !f) return <Loading />;

  const c = f.contact;
  const setC = (k: keyof Settings['contact'], v: unknown) => setF({ ...f, contact: { ...c, [k]: v } });
  const setH = (k: keyof Settings['hero'], v: unknown) => setF({ ...f, hero: { ...f.hero, [k]: v } });
  const setCo = (k: keyof Settings['company'], v: unknown) => setF({ ...f, company: { ...f.company, [k]: v } });
  const nul = (v: string | null) => (v && v.trim() ? v.trim() : null);

  const save = () =>
    run(async () => {
      try {
        const body: Settings = {
          contact: { ...c, facebook: nul(c.facebook), line_id: nul(c.line_id), line_url: nul(c.line_url), whatsapp: nul(c.whatsapp), wechat_id: nul(c.wechat_id), email: nul(c.email), address: nul(c.address), phones: c.phones.map((p) => ({ label: p.label.trim(), tel: p.tel.replace(/[^\d+]/g, '') })) },
          hero: { eyebrow: f.hero.eyebrow, title: f.hero.title, subtitle: f.hero.subtitle, ...translationsToSave(f.hero.translations, data?.hero.translations ?? f.hero.translations) },
          company: { ...f.company, tax_id: nul(f.company.tax_id), address: nul(f.company.address), legal_name: nul(f.company.legal_name) },
        };
        setF(await api.put<Settings>('/cms/settings', body));
        setErrs({});
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกข้อมูลเว็บไซต์แล้ว').catch(() => {});

  return (
    <div className="card-b stack">
      <h3>ช่องทางติดต่อ</h3>
      <div className="grid2">
        {c.phones.map((p, i) => (
          <Field key={i} label={`เบอร์โทร ${i + 1}`} error={errs[`contact.phones.${i}.tel`] ?? errs[`contact.phones.${i}.label`]}>
            <div className="row">
              <input className="inp" value={p.label} placeholder="ที่แสดง เช่น 089-448-4888" onChange={(e) => setC('phones', c.phones.map((x, j) => (j === i ? { label: e.target.value, tel: e.target.value.replace(/[^\d+]/g, '') } : x)))} />
              {c.phones.length > 1 && <button className="ibtn" onClick={() => setC('phones', c.phones.filter((_, j) => j !== i))} aria-label="ลบเบอร์"><ITrash size={15} /></button>}
            </div>
          </Field>
        ))}
        {c.phones.length < 5 && <div className="fld" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={() => setC('phones', [...c.phones, { label: '', tel: '' }])}><IPlus size={15} /> เพิ่มเบอร์โทร</button></div>}
        <Field label="Facebook (URL)" error={errs['contact.facebook']}><input className="inp" value={c.facebook ?? ''} onChange={(e) => setC('facebook', e.target.value)} placeholder="https://www.facebook.com/..." /></Field>
        <Field label="LINE ID" error={errs['contact.line_id']}><input className="inp" value={c.line_id ?? ''} onChange={(e) => setC('line_id', e.target.value)} placeholder="@ap756" /></Field>
        <Field label="ลิงก์ LINE (เพิ่มเพื่อน)" error={errs['contact.line_url']}><input className="inp" value={c.line_url ?? ''} onChange={(e) => setC('line_url', e.target.value)} placeholder="https://line.me/R/ti/p/@..." /></Field>
        <Field label="WhatsApp (URL)" error={errs['contact.whatsapp']}><input className="inp" value={c.whatsapp ?? ''} onChange={(e) => setC('whatsapp', e.target.value)} placeholder="https://wa.me/66..." /></Field>
        <Field label="WeChat ID" error={errs['contact.wechat_id']}><input className="inp" value={c.wechat_id ?? ''} onChange={(e) => setC('wechat_id', e.target.value)} /></Field>
        <Field label="อีเมล" error={errs['contact.email']}><input className="inp" type="email" value={c.email ?? ''} onChange={(e) => setC('email', e.target.value)} /></Field>
      </div>

      <div className="divider" />
      <h3>ข้อความหน้าแรก</h3>
      <div className="grid2">
        <Field label="หัวข้อเล็ก"><input className="inp" value={f.hero.eyebrow ?? ''} onChange={(e) => setH('eyebrow', e.target.value)} /></Field>
        <Field label="หัวข้อหลัก"><input className="inp" value={f.hero.title ?? ''} onChange={(e) => setH('title', e.target.value)} /></Field>
        <Field label="คำอธิบาย" className="span2"><textarea className="inp" value={f.hero.subtitle ?? ''} onChange={(e) => setH('subtitle', e.target.value)} /></Field>
      </div>
      <TranslationFields
        value={f.hero.translations}
        onChange={(t) => setH('translations', t)}
        error={(k) => errs[`hero.translations.${k}`]}
        fields={[
          { key: 'eyebrow', label: 'หัวข้อเล็ก', thai: f.hero.eyebrow },
          { key: 'title', label: 'หัวข้อหลัก', thai: f.hero.title },
          { key: 'subtitle', label: 'คำอธิบาย', thai: f.hero.subtitle, area: true },
        ]}
      />

      <div className="divider" />
      <h3>ข้อมูลบริษัท (สำหรับรายงานภาษี)</h3>
      <div className="grid2">
        <Field label="ชื่อนิติบุคคล"><input className="inp" value={f.company.legal_name ?? ''} onChange={(e) => setCo('legal_name', e.target.value)} /></Field>
        <Field label="เลขประจำตัวผู้เสียภาษี" error={errs['company.tax_id']}><input className="inp" inputMode="numeric" maxLength={13} value={f.company.tax_id ?? ''} onChange={(e) => setCo('tax_id', e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="ที่อยู่" className="span2"><textarea className="inp" value={f.company.address ?? ''} onChange={(e) => setCo('address', e.target.value)} /></Field>
        <label className="check"><input type="checkbox" checked={f.company.vat_registered} onChange={(e) => setCo('vat_registered', e.target.checked)} /> จดทะเบียนภาษีมูลค่าเพิ่ม (ราคาบริการรวม VAT)</label>
        <Field label="อัตรา VAT (%)"><input className="inp num" type="number" min={0} max={20} step={0.5} value={f.company.vat_rate} onChange={(e) => setCo('vat_rate', Number(e.target.value))} /></Field>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={() => data && setF(structuredClone(data))}>ยกเลิกการแก้ไข</button>
        <button className="btn" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
      </div>
    </div>
  );
}

/* ---------------- Thai Journey: province scenes on the homepage ---------------- */

type JourneyScene = JourneyStop & { enabled: boolean };
type Journey = { enabled: boolean; scenes: JourneyScene[] };

function JourneySettings() {
  const { data, error, loading, reload } = useLoad((s) => api.get<{ thai_journey: Journey }>('/cms/settings', s), []);
  const [f, setF] = useState<Journey | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => { if (data) setF(structuredClone(data.thai_journey)); }, [data]);

  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !f) return <Loading />;

  const shown = f.scenes.filter((x) => x.enabled).length;
  const setScene = (i: number, patch: Partial<JourneyScene>) => setF({ ...f, scenes: f.scenes.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, d: -1 | 1) => {
    const list = [...f.scenes];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    setF({ ...f, scenes: list });
  };
  const err = (i: number, k: string) => errs[`thai_journey.scenes.${i}.${k}`];

  const save = () =>
    run(async () => {
      try {
        const body = {
          thai_journey: {
            enabled: f.enabled,
            scenes: f.scenes.map((x) => ({
              ...x,
              city: x.city.trim(),
              title: x.title.trim(),
              km: x.km?.trim() || null,
              eyebrow: x.eyebrow?.trim() || null,
              desc: x.desc?.trim() || null,
              perks: x.perks.map((p) => p.trim()).filter(Boolean),
              translations: cleanTranslations(x.translations),
            })),
          },
        };
        const res = await api.put<{ thai_journey: Journey }>('/cms/settings', body);
        setF(structuredClone(res.thai_journey));
        setErrs({});
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึก Thai Journey แล้ว · หน้าแรกเปลี่ยนภายใน 1 นาที').catch(() => {});

  return (
    <div className="card-b stack">
      <JourneyDefs />
      <div className="row between wrap">
        <div>
          <h3>Thai Journey บนหน้าแรก</h3>
          <div className="sm mut">แถบเลื่อนชมทริปทั่วไทย รถวิ่งผ่านฉากของแต่ละจังหวัดตามลำดับด้านล่าง เลือกจังหวัดที่จะแสดง เรียงลำดับ และแก้ข้อความได้ ภาพฉากวาดไว้แล้วในระบบ</div>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
          {f.enabled ? 'แสดงบนหน้าแรก' : 'ซ่อนทั้งแถบ'}
        </label>
      </div>
      {f.enabled && shown === 0 && <div className="sm" style={{ color: 'var(--red)' }}>ไม่ได้เลือกจังหวัดไว้เลย แถบนี้จะไม่แสดงบนหน้าแรก</div>}

      <div className="stack" style={{ opacity: f.enabled ? 1 : 0.55 }}>
        {f.scenes.map((x, i) => (
          <div key={x.key} className="card" style={{ padding: 14, display: 'grid', gridTemplateColumns: 'minmax(220px, 300px) 1fr', gap: 16, alignItems: 'start', opacity: x.enabled ? 1 : 0.6 }}>
            <div className="stack" style={{ gap: 8 }}>
              <JourneyScenePreview sceneKey={x.key} />
              <div className="row between">
                <label className="check">
                  <input type="checkbox" checked={x.enabled} onChange={(e) => setScene(i, { enabled: e.target.checked })} />
                  {x.enabled ? 'แสดง' : 'ซ่อน'}
                </label>
                <div className="row" style={{ gap: 4 }}>
                  <span className="xs mut">ลำดับ {i + 1}</span>
                  <button className="ibtn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`เลื่อน ${x.city} ขึ้น`} title="เลื่อนขึ้น"><IChevR size={15} style={{ transform: 'rotate(-90deg)' }} /></button>
                  <button className="ibtn" disabled={i === f.scenes.length - 1} onClick={() => move(i, 1)} aria-label={`เลื่อน ${x.city} ลง`} title="เลื่อนลง"><IChevR size={15} style={{ transform: 'rotate(90deg)' }} /></button>
                </div>
              </div>
            </div>
            <div className="grid2">
              <Field label="ชื่อจังหวัด (แถบเส้นทาง) *" error={err(i, 'city')}><input className="inp" maxLength={30} value={x.city} onChange={(e) => setScene(i, { city: e.target.value })} /></Field>
              <Field label="ระยะทาง" error={err(i, 'km')} hint="เช่น ~147 กม."><input className="inp" maxLength={20} value={x.km ?? ''} onChange={(e) => setScene(i, { km: e.target.value })} /></Field>
              <Field label="หัวข้อเล็ก" error={err(i, 'eyebrow')}><input className="inp" maxLength={40} value={x.eyebrow ?? ''} onChange={(e) => setScene(i, { eyebrow: e.target.value })} /></Field>
              <Field label="หัวข้อ *" error={err(i, 'title')}><input className="inp" maxLength={80} value={x.title} onChange={(e) => setScene(i, { title: e.target.value })} /></Field>
              <Field label="คำอธิบาย" className="span2" error={err(i, 'desc')}><textarea className="inp" maxLength={300} value={x.desc ?? ''} onChange={(e) => setScene(i, { desc: e.target.value })} /></Field>
              <Field label="จุดเด่น" className="span2" hint="บรรทัดละ 1 ข้อ ไม่เกิน 4 ข้อ" error={err(i, 'perks') ?? Object.entries(errs).find(([k]) => k.startsWith(`thai_journey.scenes.${i}.perks.`))?.[1]}>
                <textarea className="inp" rows={3} value={x.perks.join('\n')} onChange={(e) => setScene(i, { perks: e.target.value.split('\n').slice(0, 4) })} />
              </Field>
              <div className="span2">
                <TranslationFields
                  value={x.translations}
                  onChange={(t) => setScene(i, { translations: t })}
                  error={(k) => err(i, `translations.${k}`)}
                  fields={[
                    { key: 'city', label: 'ชื่อจังหวัด', thai: x.city },
                    { key: 'km', label: 'ระยะทาง', thai: x.km },
                    { key: 'eyebrow', label: 'หัวข้อเล็ก', thai: x.eyebrow },
                    { key: 'title', label: 'หัวข้อ', thai: x.title },
                    { key: 'desc', label: 'คำอธิบาย', thai: x.desc, area: true },
                    { key: 'perks', label: 'จุดเด่น', thai: x.perks },
                  ]}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={() => data && setF(structuredClone(data.thai_journey))}>ยกเลิกการแก้ไข</button>
        <button className="btn" disabled={busy || f.scenes.some((x) => !x.city.trim() || !x.title.trim())} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
      </div>
    </div>
  );
}

/* ---------------- Announcements / promotions / FAQ ---------------- */

function Items({ type }: { type: 'announcement' | 'promotion' | 'faq' }) {
  const { data, error, loading, reload } = useLoad((s) => api.get<CmsItem[]>(`/cms/items?type=${type}`, s), [type]);
  const [edit, setEdit] = useState<CmsItem | 'new' | null>(null);
  const label = { announcement: 'ประกาศ', promotion: 'โปรโมชั่น', faq: 'คำถาม' }[type];

  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading && !data) return <Loading />;
  const now = Date.now();

  return (
    <>
      <div className="card-b row between">
        <span className="sm mut">{type === 'faq' ? 'แสดงในส่วนคำถามที่พบบ่อยบนหน้าแรก เรียงตามลำดับ' : 'แสดงบนหน้าแรกตามช่วงเวลาที่กำหนด'}</span>
        <button className="btn sm" onClick={() => setEdit('new')}><IPlus size={14} /> เพิ่ม{label}</button>
      </div>
      <div className="list">
        {data?.map((it) => {
          const live = it.is_published && (!it.starts_at || new Date(it.starts_at).getTime() <= now) && (!it.ends_at || new Date(it.ends_at).getTime() >= now);
          return (
            <div className="li" key={it.id}>
              <span className="num mut xs" style={{ width: 24 }}>#{it.sort}</span>
              <div className="grow">
                <b>{it.title}</b>
                {it.body && <div className="sm ink2" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.body}</div>}
                {(it.starts_at || it.ends_at) && <div className="xs mut">{fmtDate(it.starts_at)} – {fmtDate(it.ends_at)}</div>}
              </div>
              <Badge tone={live ? 'good' : ''} dot>{live ? 'แสดงอยู่' : it.is_published ? 'นอกช่วงเวลา' : 'ฉบับร่าง'}</Badge>
              <button className="ibtn" onClick={() => setEdit(it)} aria-label="แก้ไข"><IEdit size={15} /></button>
            </div>
          );
        })}
        {data && !data.length && <Empty>ยังไม่มี{label}</Empty>}
      </div>
      {edit && <ItemForm type={type} item={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function ItemForm({ type, item, onClose, onSaved }: { type: CmsItem['type']; item: CmsItem | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: item?.title ?? '',
    body: item?.body ?? '',
    link_url: item?.link_url ?? '',
    image_url: item?.image_url ?? '',
    starts_at: toLocalInput(item?.starts_at ?? null),
    ends_at: toLocalInput(item?.ends_at ?? null),
    is_published: item?.is_published ?? true,
    sort: item?.sort ?? 0,
    translations: item?.translations,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const set = (k: string, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  const isFaq = type === 'faq';

  const save = () =>
    run(async () => {
      const { translations, ...texts } = f;
      const body = {
        type,
        ...texts,
        ...translationsToSave(translations, item?.translations),
        body: f.body || null,
        link_url: f.link_url || null,
        image_url: f.image_url || null,
        starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null,
        ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null,
        sort: Number(f.sort) || 0,
      };
      try {
        item ? await api.put(`/cms/items/${item.id}`, body) : await api.post('/cms/items', body);
        onSaved();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกแล้ว').catch(() => {});

  const remove = async () => {
    if (!item || !(await confirm(`ลบ “${item.title}”?`, 'ลบ', true))) return;
    run(async () => { await api.del(`/cms/items/${item.id}`); onSaved(); }, 'ลบแล้ว').catch(() => {});
  };

  return (
    <Modal
      title={item ? 'แก้ไข' : 'เพิ่มใหม่'}
      onClose={onClose}
      footer={
        <>
          {item && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={remove}>ลบ</button>}
          <button className="btn ghost" onClick={onClose}>ยกเลิก</button>
          <button className="btn" disabled={busy || !f.title.trim()} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </>
      }
    >
      <div className="stack">
        <Field label={isFaq ? 'คำถาม *' : 'หัวข้อ *'} error={errs.title} hint={type === 'promotion' ? 'ใส่ราคาหรือส่วนลดในหัวข้อ เช่น “เริ่ม ฿3,100” จะขึ้นตัวใหญ่บนหางตั๋ว และพิมพ์ชื่อรุ่นรถเพื่อให้ขึ้นรูปรุ่นนั้น' : undefined}><input className="inp" value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>
        <Field label={isFaq ? 'คำตอบ' : 'รายละเอียด'} error={errs.body}><textarea className="inp" value={f.body} onChange={(e) => set('body', e.target.value)} /></Field>
        <TranslationFields
          value={f.translations}
          onChange={(t) => set('translations', t)}
          error={(k) => errs[`translations.${k}`]}
          fields={[
            { key: 'title', label: isFaq ? 'คำถาม' : 'หัวข้อ', thai: f.title, example: type === 'promotion' ? { en: 'from ฿3,100', zh: '฿3,100 起' } : undefined },
            { key: 'body', label: isFaq ? 'คำตอบ' : 'รายละเอียด', thai: f.body, area: true },
          ]}
        />
        {!isFaq && (
          <div className="grid2">
            <Field label="ลิงก์เมื่อกด" error={errs.link_url} hint="เช่น /booking หรือ https://..."><input className="inp" value={f.link_url} onChange={(e) => set('link_url', e.target.value)} /></Field>
            <Field label="ลิงก์รูปภาพ" error={errs.image_url}><input className="inp" value={f.image_url} onChange={(e) => set('image_url', e.target.value)} /></Field>
            <Field label="เริ่มแสดง" error={errs.starts_at}><input className="inp" type="datetime-local" value={f.starts_at} onChange={(e) => set('starts_at', e.target.value)} /></Field>
            <Field label="สิ้นสุด" error={errs.ends_at}><input className="inp" type="datetime-local" value={f.ends_at} onChange={(e) => set('ends_at', e.target.value)} /></Field>
          </div>
        )}
        <div className="row between">
          <label className="check"><input type="checkbox" checked={f.is_published} onChange={(e) => set('is_published', e.target.checked)} /> เผยแพร่</label>
          <label className="row sm">ลำดับ <input className="inp num" style={{ width: 80 }} type="number" min={0} value={f.sort} onChange={(e) => set('sort', e.target.value)} /></label>
        </div>
      </div>
      {dialog}
    </Modal>
  );
}
