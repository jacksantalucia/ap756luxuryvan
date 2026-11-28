'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { api } from '@/lib/admin/api';
import { fmtDateTime, relTime } from '@/lib/admin/format';
import { useAuth } from '@/components/admin/auth';
import { IAlert, ICheck, IGrid, IHistory, IRefresh, IShield } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, useAction, useLoad } from '@/components/admin/ui';

type Overview = {
  checks: { key: string; label: string; ok: boolean; warn?: boolean; detail: string }[];
  stats: Record<string, number | null>;
  env: string;
  timezone: string;
  recent_failed_logins: { email: string; ip: string; at: string }[];
};
type SessionRow = { id: number; user: string; email: string; ip: string; user_agent: string; last_used_at: string; expires_at: string };

export default function ItPage() {
  return (
    <Guard perm="system.view">
      <It />
    </Guard>
  );
}

function browser(ua: string) {
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'อื่น ๆ';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return `${b}${os ? ' · ' + os : ''}`;
}

function It() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoad((s) => api.get<Overview>('/it/overview', s), []);
  const sessions = useLoad((s) => (can('users.manage') ? api.get<SessionRow[]>('/it/sessions', s) : Promise.resolve([] as SessionRow[])), []);
  const { run } = useAction();

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'โหลดไม่สำเร็จ'} onRetry={reload} />;
  const s = data.stats;

  return (
    <>
      <PageHeader
        title="IT Dashboard"
        sub={`สภาพแวดล้อม: ${data.env} · เขตเวลา ${data.timezone}`}
        actions={
          <>
            {can('users.manage') && <Link className="btn ghost" href={ap('/it/users')}><IShield size={16} /> ผู้ใช้งาน</Link>}
            {can('roles.manage') && <Link className="btn ghost" href={ap('/it/roles')}><IGrid size={16} /> User Matrix</Link>}
            {can('audit.view') && <Link className="btn ghost" href={ap('/it/audit')}><IHistory size={16} /> Audit Log</Link>}
            <button className="ibtn" onClick={() => { reload(); sessions.reload(); }} aria-label="รีเฟรช"><IRefresh size={16} /></button>
          </>
        }
      />

      <div className="tiles">
        <div className="card tile"><span className="lbl">ผู้ใช้งาน</span><span className="val">{s.active_users}<span className="mut" style={{ fontSize: 15 }}> / {s.users}</span></span><span className="sub">ใช้งานได้ / ทั้งหมด</span></div>
        <div className="card tile"><span className="lbl">เซสชันที่เปิดอยู่</span><span className="val">{s.sessions}</span><span className="sub">เข้าสู่ระบบ 24 ชม. {s.logins_24h} ครั้ง</span></div>
        <div className="card tile"><span className="lbl">เข้าสู่ระบบไม่สำเร็จ (24 ชม.)</span><span className={`val ${Number(s.failed_logins_24h) > 10 ? 'red' : ''}`}>{s.failed_logins_24h}</span><span className="sub">ล็อก 5 ครั้ง/5 นาที ต่ออีเมล+IP</span></div>
        <div className="card tile"><span className="lbl">ฐานข้อมูล</span><span className="val">{s.db_size_mb ?? '–'} <span style={{ fontSize: 14 }}>MB</span></span><span className="sub">ดิสก์ว่าง {s.disk_free_gb ?? '–'} GB · {s.bookings} การจอง</span></div>
      </div>

      <div className="grid-dash" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="card-h"><h3>สถานะระบบ</h3></div>
          <div className="list" style={{ marginTop: 8 }}>
            {data.checks.map((c) => (
              <div className="li" key={c.key}>
                <span className="avatar" style={c.ok ? { background: 'var(--good-soft)', color: 'var(--good)' } : c.warn ? { background: 'var(--warn-soft)', color: 'var(--warn)' } : undefined}>
                  {c.ok ? <ICheck size={16} /> : <IAlert size={16} />}
                </span>
                <div className="grow"><b className="sm">{c.label}</b><div className="xs mut">{c.detail}</div></div>
                <Badge tone={c.ok ? 'good' : c.warn ? 'warn' : 'red'}>{c.ok ? 'ปกติ' : c.warn ? 'ควรตรวจสอบ' : 'ผิดปกติ'}</Badge>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="card-h"><h3>เข้าสู่ระบบไม่สำเร็จล่าสุด</h3></div>
          <div className="list" style={{ marginTop: 8 }}>
            {data.recent_failed_logins.length ? data.recent_failed_logins.map((l, i) => (
              <div className="li" key={i}><div className="grow"><div className="sm">{l.email}</div><div className="xs mut">IP {l.ip}</div></div><span className="xs mut">{relTime(l.at)}</span></div>
            )) : <Empty>ไม่มี</Empty>}
          </div>
        </section>
      </div>

      {can('users.manage') && (
        <section className="card">
          <div className="card-h"><h3>เซสชันที่เปิดอยู่</h3><span className="xs mut">หมดอายุอัตโนมัติเมื่อไม่ใช้งาน 12 ชม.</span></div>
          <div className="tbl-wrap" style={{ marginTop: 10 }}>
            <table className="tbl">
              <thead><tr><th>ผู้ใช้</th><th>อุปกรณ์</th><th>IP</th><th>ใช้งานล่าสุด</th><th>หมดอายุ</th><th /></tr></thead>
              <tbody>
                {sessions.data?.map((t) => (
                  <tr key={t.id}>
                    <td><b className="sm">{t.user}</b><div className="xs mut">{t.email}</div></td>
                    <td className="sm">{browser(t.user_agent ?? '')}</td>
                    <td className="sm num">{t.ip}</td>
                    <td className="sm">{relTime(t.last_used_at)}</td>
                    <td className="sm">{fmtDateTime(t.expires_at)}</td>
                    <td className="right"><button className="btn sm danger" onClick={() => run(async () => { await api.del(`/it/sessions/${t.id}`); sessions.reload(); }, 'ยกเลิกเซสชันแล้ว').catch(() => {})}>บังคับออก</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
