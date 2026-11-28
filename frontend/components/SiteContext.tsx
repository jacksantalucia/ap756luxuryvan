'use client';

import { createContext, useContext } from 'react';
import { fallbackContent, type SiteContact } from '@/lib/siteContent';

const Ctx = createContext<SiteContact>(fallbackContent.contact);

/** Makes the CMS-managed contact details available to client components. */
export function SiteProvider({ contact, children }: { contact: SiteContact; children: React.ReactNode }) {
  return <Ctx.Provider value={contact}>{children}</Ctx.Provider>;
}

export const useContact = () => useContext(Ctx);
