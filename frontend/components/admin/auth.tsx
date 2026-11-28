'use client';

import { ap } from '@/lib/admin/paths';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/admin/api';
import type { Session } from '@/lib/admin/types';

interface AuthCtx {
  session: Session | null;
  can: (...perms: string[]) => boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);

  const refresh = useCallback(async () => {
    setSession(await api.get<Session>('/auth/me'));
  }, []);

  useEffect(() => {
    // 401 redirects to the login page inside the API client.
    refresh().catch(() => {});
  }, [refresh]);

  const can = useCallback((...perms: string[]) => !!session && perms.some((p) => session.permissions.includes(p)), [session]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    window.location.replace(ap('/login'));
  }, []);

  return <Ctx.Provider value={{ session, can, refresh, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
