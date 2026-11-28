import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const B = ({ size = 22, children, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {children}
  </svg>
);

export const ICal = (p: P) => <B {...p}><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M8 3v4M16 3v4" /></B>;
export const ICheckSq = (p: P) => <B {...p}><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11" /><path d="m8 11 4 4 9-9" /></B>;
export const IDoc = (p: P) => <B {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" /><path d="M14 3v6h6M8 13h8M8 17h6" /></B>;
export const IClock = (p: P) => <B {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></B>;
export const IBell = (p: P) => <B {...p}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></B>;
export const IBack = (p: P) => <B {...p}><path d="m15 18-6-6 6-6" /></B>;
export const IPhone = (p: P) => <B {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></B>;
export const IChat = (p: P) => <B {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" /></B>;
export const INav = (p: P) => <B {...p}><path d="m3 11 18-8-8 18-2-8-8-2Z" /></B>;
export const ICamera = (p: P) => <B {...p}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" /></B>;
export const IFuel = (p: P) => <B {...p}><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 11h10" /><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3" /></B>;
export const IRoad = (p: P) => <B {...p}><path d="M8 3 4 21M16 3l4 18M12 4v3M12 11v2M12 17v3" /></B>;
export const IParking = (p: P) => <B {...p}><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M9 17V7h4a3 3 0 0 1 0 6H9" /></B>;
export const IPlusC = (p: P) => <B {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></B>;
export const IX = (p: P) => <B {...p}><path d="M6 6l12 12M18 6 6 18" /></B>;
export const ICheck = (p: P) => <B {...p}><path d="m5 12 5 5L20 7" /></B>;
export const IVan = (p: P) => <B {...p}><path d="M3 16V8a2 2 0 0 1 2-2h10l4 4h1a1 1 0 0 1 1 1v5h-2" /><path d="M3 16h2M9 16h6" /><circle cx="7" cy="16.5" r="2" /><circle cx="17" cy="16.5" r="2" /><path d="M3 10h16" /></B>;
export const ISeat = (p: P) => <B {...p}><path d="M4 17v-5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5M3 17h18M6 17v3M18 17v3" /></B>;
export const IUser = (p: P) => <B {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></B>;
export const IEye = (p: P) => <B {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></B>;
