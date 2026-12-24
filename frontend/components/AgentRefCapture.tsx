'use client';

import { useEffect } from 'react';
import { checkAgentRef, saveAgentRef } from '@/lib/agentRef';
import { saveChannel } from '@/lib/channel';

/** Remembers what the link says about where the visitor came from: an agent's referral code (?ref=AG-0012, a newer link replaces an older one) and the chat channel (?ch=line). */
export function AgentRefCapture() {
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    saveChannel(query.get('ch'));
    const ref = query.get('ref');
    if (!ref || ref.length > 20) return;
    checkAgentRef(ref).then((a) => {
      if (a) saveAgentRef(a.code, a.name, a.days);
    });
  }, []);
  return null;
}
