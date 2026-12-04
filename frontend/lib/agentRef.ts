import { API_URL } from './api';

/** Agent Program referral: the website remembers the agent's code from ?ref= for a few weeks. */
const KEY = 'ap756_agent_ref';

export interface AgentRef {
  code: string;
  name: string;
  until: number; // ms timestamp
}

export function readAgentRef(): AgentRef | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as AgentRef;
    if (!r.code || r.until < Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return r;
  } catch {
    return null;
  }
}

export function saveAgentRef(code: string, name: string, days: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, name, until: Date.now() + days * 86400000 }));
  } catch {
    /* storage blocked: the code can still be typed on the booking form */
  }
}

export function clearAgentRef() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Checks a code with the server. Returns the agent's display name, or null for an unknown/inactive code. */
export async function checkAgentRef(code: string): Promise<{ code: string; name: string; days: number } | null> {
  try {
    const res = await fetch(`${API_URL}/agents/ref/${encodeURIComponent(code.trim())}`, { headers: { Accept: 'application/json' } });
    const body = await res.json();
    return body.valid ? { code: body.code, name: body.name, days: body.days ?? 30 } : null;
  } catch {
    return null;
  }
}
