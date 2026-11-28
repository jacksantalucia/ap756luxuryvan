'use client';

import { useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { relTime } from '@/lib/admin/format';
import type { AdminUser } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import { IEdit, IKey, ILogout, IPlus, ISearch } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, SecretBox, useAction, useConfirm, useDebounced, useLoad } from '@/components/admin/ui';

type Role = { id: number; key: string; name: string };

export default function UsersPage() {
  return (
    <Guard perm="users.manage">
      <Users />
    </Guard>
  );
}

function Users() {
  const { session } = useAuth();
  const [q, setQ] = useState('');
  const [roleId, setRoleId] = useState('');
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useLoad((s) => api.get<{ data: AdminUser[]; roles: Role[] }>(`/users${qs({ q: dq, role_id: roleId })}`, s), [dq, roleId]);
  const [edit, setEdit] = useState<AdminUser | 'new' | null>(null);
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const { run } = useAction();
  const { confirm, dialog } = useConfirm();

  const reset = async (u: AdminUser) => {
    if (!(await confirm(<>รีเซ็ตรหัสผ่านของ <b>{u.email}</b>? ระบบจะสร้างรหัสชั่วคราว และบังคับออกจากระบบทุกอุปกรณ์</>, 'รีเซ็ตรหัสผ่าน'))) return;
    const r = await run(() => api.post<{ temporary_password: string }>(`/users/${u.id}/reset-password`)).catch(() => undefined);
    if (r) setSecret({ email: u.email, password: r.temporary_password });
  };
  const revoke = async (u: AdminUser) => {
    if (!(await confirm(`บังคับให้ ${u.name} ออกจากระบบทุกอุปกรณ์?`, 'บังคับออก'))) return;
    run(async () => { await api.post(`/users/${u.id}/revoke-sessions`); reload(); }, 'บังคับออกจากระบบแล้ว').catch(() => {});
  };

  return (
    <>
      <PageHeader
        title="ผู้ใช้งาน"
        sub="บัญชีพนักงานที่เข้าระบบหลังบ้าน กำหนดบทบาทเพื่อควบคุมสิทธิ์ (RBAC)"
        actions={<button className="btn" onClick={() => setEdit('new')}><IPlus size={16} /> เพิ่มผู้ใช้งาน</button>}
      />
      <div className="card">
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="search"><ISearch size={16} /><input className="inp" placeholder="ค้นหาชื่อหรืออีเมล" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" /></div>
            <select className="inp" value={roleId} onChange={(e) => setRoleId(e.target.value)} aria-label="บทบาท">
              <option value="">ทุกบทบาท</option>
              {data?.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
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
              <thead><tr><th>ผู้ใช้</th><th>บทบาท</th><th>สถานะ</th><th>เข้าระบบล่าสุด</th><th className="num">เซสชัน</th><th /></tr></thead>
              <tbody>
                {data?.data.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="row">
                        <span className="avatar">{u.name.slice(0, 1)}</span>
                        <div><b>{u.name}</b> {u.id === session?.user.id && <Badge>คุณ</Badge>}<div className="xs mut">{u.email}</div></div>
                      </div>
                    </td>
                    <td><Badge tone={u.role?.key === 'it_admin' ? 'red' : 'info'}>{u.role?.name}</Badge></td>
                    <td>
                      <Badge tone={u.is_active ? 'good' : ''} dot>{u.is_active ? 'ใช้งานได้' : 'ระงับ'}</Badge>
                      {u.must_change_password && <div className="xs" style={{ color: 'var(--warn)' }}>รอเปลี่ยนรหัสผ่าน</div>}
                    </td>
                    <td className="sm">{relTime(u.last_login_at)}<div className="xs mut">{u.last_login_ip}</div></td>
                    <td className="num">{u.active_sessions}</td>
                    <td className="right nowrap">
                      <button className="ibtn" title="แก้ไข" onClick={() => setEdit(u)} aria-label={`แก้ไข ${u.name}`}><IEdit size={15} /></button>{' '}
                      <button className="ibtn" title="รีเซ็ตรหัสผ่าน" onClick={() => reset(u)} aria-label={`รีเซ็ตรหัสผ่าน ${u.name}`}><IKey size={15} /></button>{' '}
                      <button className="ibtn" title="บังคับออกจากระบบ" disabled={!u.active_sessions} onClick={() => revoke(u)} aria-label={`บังคับออก ${u.name}`}><ILogout size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>ไม่พบผู้ใช้งาน</Empty>}
          </div>
        )}
      </div>

      {edit && data && (
        <UserForm
          user={edit === 'new' ? null : edit}
          roles={data.roles}
          self={edit !== 'new' && edit.id === session?.user.id}
          onClose={() => setEdit(null)}
          onSaved={(pw, email) => { setEdit(null); reload(); if (pw) setSecret({ email, password: pw }); }}
        />
      )}
      {secret && (
        <Modal title="รหัสผ่านชั่วคราว" onClose={() => setSecret(null)} footer={<button className="btn" onClick={() => setSecret(null)}>เสร็จสิ้น</button>}>
          <div className="stack">
            <p>ส่งรหัสผ่านนี้ให้ <b>{secret.email}</b> ผ่านช่องทางที่ปลอดภัย ผู้ใช้จะต้องตั้งรหัสใหม่เมื่อเข้าระบบครั้งแรก</p>
            <SecretBox value={secret.password} />
            <div className="alert warn xs">รหัสนี้แสดงเพียงครั้งเดียว ระบบไม่ได้เก็บรหัสที่อ่านได้</div>
          </div>
        </Modal>
      )}
      {dialog}
    </>
  );
}

function UserForm({ user, roles, self, onClose, onSaved }: { user: AdminUser | null; roles: Role[]; self: boolean; onClose: () => void; onSaved: (tempPassword: string | null, email: string) => void }) {
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', phone: user?.phone ?? '', role_id: String(user?.role?.id ?? roles.find((r) => r.key === 'sales')?.id ?? roles[0]?.id ?? ''), is_active: user?.is_active ?? true });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();

  const save = () =>
    run(async () => {
      const body = { name: f.name, email: f.email, phone: f.phone || null, role_id: Number(f.role_id), ...(user ? { is_active: f.is_active } : {}) };
      try {
        if (user) {
          await api.put(`/users/${user.id}`, body);
          onSaved(null, f.email);
        } else {
          const r = await api.post<{ temporary_password: string }>('/users', body);
          onSaved(r.temporary_password, f.email);
        }
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, user ? 'บันทึกผู้ใช้งานแล้ว' : 'สร้างผู้ใช้งานแล้ว').catch(() => {});

  return (
    <Modal
      title={user ? `แก้ไข ${user.name}` : 'เพิ่มผู้ใช้งาน'}
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !f.name || !f.email} onClick={save}>{busy ? <span className="spinner" /> : user ? 'บันทึก' : 'สร้างและรับรหัสชั่วคราว'}</button></>}
    >
      <div className="stack">
        <Field label="ชื่อ-นามสกุล *" error={errs.name}><input className="inp" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="อีเมล (ใช้เข้าสู่ระบบ) *" error={errs.email}><input className="inp" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="เบอร์โทร" error={errs.phone}><input className="inp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="บทบาท *" error={errs.role_id} hint={self ? 'เปลี่ยนบทบาทของตัวเองไม่ได้' : 'สิทธิ์ของแต่ละบทบาทกำหนดใน User Matrix'}>
          <select className="inp" value={f.role_id} disabled={self} onChange={(e) => setF({ ...f, role_id: e.target.value })}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        {user && !self && (
          <label className="check"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> เปิดใช้งานบัญชี (ปิด = ระงับและออกจากระบบทันที)</label>
        )}
        {!user && <div className="alert info xs">ระบบจะสร้างรหัสผ่านชั่วคราวให้ และบังคับตั้งรหัสใหม่เมื่อเข้าระบบครั้งแรก</div>}
      </div>
    </Modal>
  );
}
