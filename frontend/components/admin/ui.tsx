'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AdminApiError } from '@/lib/admin/api';
import { useAuth } from './auth';
import { IAlert, ICheck, IChevL, IChevR, IShield, IX } from './icons';

/* ---------------- Data loading ---------------- */

/** Loads data for a page; re-runs when deps change. Errors are shown, not thrown. */
export function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    fnRef
      .current(ac.signal)
      .then((d) => !ac.signal.aborted && setData(d))
      .catch((e) => !ac.signal.aborted && e?.name !== 'AbortError' && setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'))
      .finally(() => !ac.signal.aborted && setLoading(false));
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, setData, error, loading, reload: () => setTick((t) => t + 1) };
}

/** Debounced value (search boxes). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Field errors from a 422 response, keyed by field. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (e instanceof AdminApiError) return Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]]));
  return {};
}

/* ---------------- Toasts ---------------- */

type Toast = { id: number; text: string; err?: boolean };
const ToastCtx = createContext<(text: string, err?: boolean) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, err?: boolean) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, text, err }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), err ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.err ? 'err' : ''}`}>
            {t.err ? <IAlert size={18} /> : <ICheck size={18} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/** Runs an action, shows a toast, returns whether it worked. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const r = await fn();
        if (ok) toast(ok);
        return r;
      } catch (e) {
        toast(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ', true);
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}

/* ---------------- Layout pieces ---------------- */

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ph">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

/** Shows the page only to users with one of the permissions. */
export function Guard({ perm, children }: { perm: string | string[]; children: ReactNode }) {
  const { session, can } = useAuth();
  if (!session) return <Loading />;
  const perms = Array.isArray(perm) ? perm : [perm];
  if (!can(...perms)) {
    return (
      <div className="center-page">
        <div className="card card-b" style={{ maxWidth: 420, textAlign: 'center' }}>
          <div className="tile ico" style={{ margin: '0 auto 10px', width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: 12, background: 'var(--red-soft)', color: 'var(--red)' }}>
            <IShield size={22} />
          </div>
          <h3>ไม่มีสิทธิ์เข้าถึงหน้านี้</h3>
          <p className="mut" style={{ marginTop: 6 }}>บทบาท “{session.user.role?.name}” ไม่มีสิทธิ์ใช้งานส่วนนี้ ติดต่อ IT Admin หากต้องการสิทธิ์เพิ่ม</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function Loading({ label = 'กำลังโหลด…' }: { label?: string }) {
  return (
    <div className="center-page">
      <div className="row mut">
        <span className="spinner dark" /> {label}
      </div>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert" role="alert">
      <IAlert size={18} />
      <div className="grow">{message}</div>
      {onRetry && (
        <button className="btn sm ghost" onClick={onRetry}>
          ลองใหม่
        </button>
      )}
    </div>
  );
}

export function Empty({ children = 'ไม่มีข้อมูล' }: { children?: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Pager({ page, last, total, onPage }: { page: number; last: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="pager">
      <span>ทั้งหมด {total.toLocaleString('th-TH')} รายการ</span>
      <div className="row">
        <button className="ibtn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="หน้าก่อนหน้า">
          <IChevL size={16} />
        </button>
        <span className="num">
          {page} / {last}
        </span>
        <button className="ibtn" disabled={page >= last} onClick={() => onPage(page + 1)} aria-label="หน้าถัดไป">
          <IChevR size={16} />
        </button>
      </div>
    </div>
  );
}

export function Badge({ tone = '', children, dot }: { tone?: string; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`badge ${tone}`}>
      {dot && <i />}
      {children}
    </span>
  );
}

/* ---------------- Forms ---------------- */

export function Field({ label, error, hint, children, className = '' }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`fld ${className}`}>
      <label>{label}</label>
      {children}
      {error ? <span className="msg">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/* ---------------- Overlays ---------------- */

export function Modal({
  title,
  onClose,
  children,
  footer,
  size,
  drawer,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'lg';
  drawer?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // Drawn in <body>: a card's backdrop-filter would hold a fixed overlay inside the card, off screen in a long list.
  return createPortal(
    <div className={`overlay ${drawer ? 'drawer-ov' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={drawer ? 'drawer' : `modal ${size ?? ''}`} role="dialog" aria-modal="true">
        <div className="modal-h">
          <h3>{title}</h3>
          <button className="ibtn" onClick={onClose} aria-label="ปิด">
            <IX size={16} />
          </button>
        </div>
        <div className="modal-b" style={drawer ? { flex: 1 } : undefined}>
          {children}
        </div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Promise-based confirm dialog. */
export function useConfirm() {
  const [state, setState] = useState<{ text: ReactNode; ok: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = (text: ReactNode, ok = 'ยืนยัน', danger = false) => new Promise<boolean>((resolve) => setState({ text, ok, danger, resolve }));
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const dialog = state ? (
    <Modal
      title="ยืนยันการทำรายการ"
      onClose={() => close(false)}
      footer={
        <>
          <button className="btn ghost" onClick={() => close(false)}>
            ยกเลิก
          </button>
          <button className={`btn ${state.danger ? 'bad' : ''}`} onClick={() => close(true)} autoFocus>
            {state.ok}
          </button>
        </>
      }
    >
      <div>{state.text}</div>
    </Modal>
  ) : null;
  return { confirm, dialog };
}

/** Shows a one-time secret (temporary password) with a copy button. */
export function SecretBox({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="row" style={{ background: 'var(--grey-soft)', borderRadius: 10, padding: '10px 12px' }}>
      <code className="grow num" style={{ fontSize: 16, letterSpacing: 1 }}>
        {value}
      </code>
      <button
        className="btn sm ghost"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => setCopied(true));
        }}
      >
        {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
      </button>
    </div>
  );
}
