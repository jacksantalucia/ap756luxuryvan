'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/admin/api';
import { useAuth } from '@/components/admin/auth';
import { IPlus, ITrash } from '@/components/admin/icons';
import { Badge, ErrorBox, Field, Guard, Loading, Modal, PageHeader, useAction, useConfirm, useLoad } from '@/components/admin/ui';

type Matrix = {
  groups: { key: string; label: string; permissions: { key: string; label: string }[] }[];
  roles: { id: number; key: string; name: string; description: string | null; is_system: boolean; is_super: boolean; permissions: string[]; users_count: number }[];
};

export default function RolesPage() {
  return (
    <Guard perm="roles.manage">
      <Roles />
    </Guard>
  );
}

function Roles() {
  const { session, refresh } = useAuth();
  const { data, error, loading, reload } = useLoad((s) => api.get<Matrix>('/roles', s), []);
  const [draft, setDraft] = useState<Record<number, string[]>>({});
  const [creating, setCreating] = useState(false);
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.roles.map((r) => [r.id, r.permissions])));
  }, [data]);

  const dirty = useMemo(
    () => (data ? data.roles.filter((r) => !r.is_super && [...(draft[r.id] ?? [])].sort().join() !== [...r.permissions].sort().join()) : []),
    [data, draft],
  );

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data) return null;

  const toggle = (roleId: number, perm: string) =>
    setDraft((d) => ({ ...d, [roleId]: d[roleId]?.includes(perm) ? d[roleId].filter((p) => p !== perm) : [...(d[roleId] ?? []), perm] }));
  const toggleGroup = (roleId: number, perms: string[]) =>
    setDraft((d) => {
      const all = perms.every((p) => d[roleId]?.includes(p));
      return { ...d, [roleId]: all ? (d[roleId] ?? []).filter((p) => !perms.includes(p)) : Array.from(new Set([...(d[roleId] ?? []), ...perms])) };
    });

  const save = () =>
    run(async () => {
      for (const r of dirty) await api.put(`/roles/${r.id}`, { permissions: draft[r.id] });
      reload();
      await refresh();
    }, `บันทึกสิทธิ์ ${dirty.length} บทบาทแล้ว · มีผลทันที`).catch(() => {});

  const remove = async (r: Matrix['roles'][number]) => {
    if (!(await confirm(`ลบบทบาท “${r.name}”?`, 'ลบ', true))) return;
    run(async () => { await api.del(`/roles/${r.id}`); reload(); }, 'ลบบทบาทแล้ว').catch(() => {});
  };

  return (
    <>
      <PageHeader
        title="User Matrix"
        sub="กำหนดสิทธิ์การใช้งานของแต่ละบทบาท (Role-Based Access Control) · ทุกการเปลี่ยนแปลงบันทึกใน Audit Log"
        actions={
          <>
            <button className="btn ghost" onClick={() => setCreating(true)}><IPlus size={16} /> เพิ่มบทบาท</button>
            <button className="btn ghost" disabled={!dirty.length} onClick={() => setDraft(Object.fromEntries(data.roles.map((r) => [r.id, r.permissions])))}>ยกเลิก</button>
            <button className="btn" disabled={busy || !dirty.length} onClick={save}>{busy ? <span className="spinner" /> : `บันทึก${dirty.length ? ` (${dirty.length})` : ''}`}</button>
          </>
        }
      />
      <div className="card">
        <div className="tbl-wrap">
          <table className="tbl matrix">
            <thead>
              <tr>
                <th style={{ minWidth: 230 }}>สิทธิ์</th>
                {data.roles.map((r) => (
                  <th key={r.id} style={{ minWidth: 112 }}>
                    <div className="b" style={{ color: 'var(--ink)', fontSize: 13 }}>{r.name}</div>
                    <div className="xs">{r.users_count} คน</div>
                    {r.id === session?.user.role?.id && <Badge>บทบาทคุณ</Badge>}
                    {!r.is_system && r.users_count === 0 && <button className="ibtn" style={{ width: 26, height: 26, marginTop: 4 }} onClick={() => remove(r)} aria-label={`ลบ ${r.name}`}><ITrash size={13} /></button>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.groups.map((g) => (
                <Fragment key={g.key}>
                  <tr className="grp">
                    <td>{g.label}</td>
                    {data.roles.map((r) => (
                      <td key={r.id}>
                        {!r.is_super && (
                          <button className="btn sm ghost" style={{ height: 22, fontSize: 11, padding: '0 8px' }} onClick={() => toggleGroup(r.id, g.permissions.map((p) => p.key))}>
                            {g.permissions.every((p) => draft[r.id]?.includes(p.key)) ? 'เอาออกทั้งหมด' : 'ให้ทั้งหมด'}
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                  {g.permissions.map((p) => (
                    <tr key={p.key}>
                      <td>
                        <div className="sm">{p.label}</div>
                        <div className="xs mut">{p.key}</div>
                      </td>
                      {data.roles.map((r) => {
                        const on = draft[r.id]?.includes(p.key) ?? false;
                        const changed = on !== r.permissions.includes(p.key);
                        return (
                          <td key={r.id} className={changed ? 'dirty' : ''}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={r.is_super}
                              title={r.is_super ? 'IT Admin มีสิทธิ์ทั้งหมดเสมอ' : undefined}
                              aria-label={`${r.name}: ${p.label}`}
                              onChange={() => toggle(r.id, p.key)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-b xs mut">IT Admin มีสิทธิ์ทุกอย่างเสมอและแก้ไขไม่ได้ · ถอดสิทธิ์ “แก้ไข User Matrix” ออกจากบทบาทของตัวเองไม่ได้ · ช่องสีเหลือง = ยังไม่ได้บันทึก</div>
      </div>
      {creating && <RoleForm groups={data.groups} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload(); }} />}
      {dialog}
    </>
  );
}

function RoleForm({ groups, onClose, onSaved }: { groups: Matrix['groups']; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [perms, setPerms] = useState<string[]>(['dashboard.view']);
  const { busy, run } = useAction();
  const save = () => run(async () => { await api.post('/roles', { name, description: description || null, permissions: perms }); onSaved(); }, 'สร้างบทบาทแล้ว').catch(() => {});

  return (
    <Modal title="เพิ่มบทบาท" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !name.trim()} onClick={save}>สร้างบทบาท</button></>}>
      <div className="stack">
        <Field label="ชื่อบทบาท *"><input className="inp" value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น หัวหน้าคนขับ" /></Field>
        <Field label="คำอธิบาย"><input className="inp" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {groups.map((g) => (
          <div key={g.key}>
            <div className="xs mut b" style={{ marginBottom: 4 }}>{g.label}</div>
            <div className="row wrap">
              {g.permissions.map((p) => (
                <label key={p.key} className="check sm"><input type="checkbox" checked={perms.includes(p.key)} onChange={(e) => setPerms(e.target.checked ? [...perms, p.key] : perms.filter((x) => x !== p.key))} /> {p.label}</label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
