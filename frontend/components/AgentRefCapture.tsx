'use client';

import { useEffect } from 'react';
import { checkAgentRef, saveAgentRef } from '@/lib/agentRef';

/** Remembers an agent's referral code when a visitor arrives with ?ref=AG-0012 (a newer link replaces an older one). */
export function AgentRefCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (!ref || ref.length > 20) return;
    checkAgentRef(ref).then((a) => {
      if (a) saveAgentRef(a.code, a.name, a.days);
    });
  }, []);
  return null;
}
