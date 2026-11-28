'use client';

import { useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { fmtDateTime } from '@/lib/admin/format';
import type { Paged } from '@/lib/admin/types';
import { ISearch } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, Pager, useDebounced, useLoad } from '@/components/admin/ui';

type Log = { id: number; at: string; user: string | null; action: string; subject: string | null; description: string | null; meta: Record<string, unknown> | null; ip: string | null };

const GROUPS: [string, string][] = [
  ['', 'ทุกประเภท'],
  ['auth', 'เข้า/ออกระบบ'],
  ['order', 'คำสั่งจอง'],
  ['dispatch', 'จัดคิวรถ'],
  ['customer', 'ลูกค้า'],
  ['driver', 'คนขับ'],
  ['finance', 'การเงิน'],
  ['cms', 'CMS'],
  ['user', 'ผู้ใช้งาน'],
  ['role', 'สิทธิ์ (User Matrix)'],
];

const tone = (a: string) => (a.includes('failed') || a.includes('deleted') || a.includes('revoked') ? 'red' : a.startsWith('auth') ? 'info' : a.startsWith('role') || a.startsWith('user') ? 'warn' : '');

export default function AuditPage() {
  return (
    <Guard perm="audit.view">
      <Audit />
    </Guard>
  );
}

function Audit() {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useLoad((s) => api.get<Paged<Log>>(`/it/audit${qs({ q: dq, action, page })}`, s), [dq, action, page]);

  return (
    <>
      <PageHeader title="Audit Log" sub="บันทึกทุกการกระทำของผู้ใช้งานในระบบหลังบ้าน (แก้ไขหรือลบไม่ได้)" />
      <div className="card">
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="search"><ISearch size={16} /><input className="inp" placeholder="ค้นหารายละเอียดหรือ IP" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="ค้นหา" /></div>
            <select className="inp" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="ประเภท">
              {GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
        {error ? (
          <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>
        ) : loading && !data ? (
          <Loading />
        ) : (
          <>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>การกระทำ</th><th>รายละเอียด</th><th>IP</th></tr></thead>
                <tbody style={{ opacity: loading ? 0.5 : 1 }}>
                  {data?.data.map((l) => (
                    <tr key={l.id} className={l.meta ? 'click' : ''} onClick={() => l.meta && setOpen(open === l.id ? null : l.id)}>
                      <td className="sm nowrap">{fmtDateTime(l.at)}</td>
                      <td className="sm">{l.user ?? <span className="mut">–</span>}</td>
                      <td><Badge tone={tone(l.action)}>{l.action}</Badge></td>
                      <td className="sm">
                        {l.description}
                        {l.subject && <span className="xs mut"> · {l.subject}</span>}
                        {open === l.id && l.meta && <pre className="xs" style={{ background: 'var(--grey-soft)', padding: 8, borderRadius: 8, whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{JSON.stringify(l.meta, null, 2)}</pre>}
                      </td>
                      <td className="sm num">{l.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data && !data.data.length && <Empty>ไม่มีรายการ</Empty>}
            </div>
            {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
          </>
        )}
      </div>
    </>
  );
}
