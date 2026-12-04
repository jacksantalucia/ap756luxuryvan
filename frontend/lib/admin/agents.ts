/** Agent Program types for the back office. */

export type AgentStatus = 'pending' | 'active' | 'suspended' | 'rejected';
export type CommissionStatus = 'pending' | 'ready' | 'approved' | 'paid' | 'void';

export interface AgentStats {
  jobs: number;
  sales: number;
  commission: number;
  unpaid: number;
}

export interface Agent {
  id: number;
  code: string | null;
  type: 'person' | 'company';
  type_label: string;
  name: string;
  contact_name: string | null;
  phone: string;
  email: string | null;
  line_id: string | null;
  tax_id: string | null;
  address: string | null;
  bank_name: string | null;
  bank_account: string | null;
  bank_account_full: boolean;
  bank_account_name: string | null;
  commission_rate: number | null;
  effective_rate: number;
  status: AgentStatus;
  status_label: string;
  note: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string | null;
  stats: AgentStats;
}

export interface AgentProgram {
  enabled: boolean;
  default_rate: number;
  hold_days: number;
  cookie_days: number;
}

export interface Commission {
  id: number;
  agent_id: number;
  agent: { id: number; code: string | null; name: string } | null;
  booking: { code: string; customer_name: string; vehicle: string | null; pickup_at: string | null; status: string; status_label: string } | null;
  base_amount: number;
  rate: number;
  amount: number;
  status: CommissionStatus;
  status_label: string;
  eligible_at: string | null;
  void_reason: string | null;
  approved_at: string | null;
  payout_id: number | null;
}

export interface Payout {
  id: number;
  period: string;
  agent: { id: number; code: string | null; name: string; type: string; tax_id: string | null; bank_name: string | null; bank_account_name: string | null; bank_account: string | null } | null;
  count: number | null;
  gross: number;
  withholding_tax: number;
  net: number;
  status: 'draft' | 'paid';
  status_label: string;
  paid_at: string | null;
  transfer_ref: string | null;
}

export const AGENT_TONE: Record<AgentStatus, string> = { pending: 'warn', active: 'good', suspended: '', rejected: '' };
export const COMMISSION_TONE: Record<CommissionStatus, string> = { pending: 'red', ready: 'info', approved: 'dark', paid: 'good', void: '' };

/** Public referral link for an agent code. */
export const referralLink = (code: string) => {
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  return `${origin}/?ref=${code}`;
};

export const periodLabel = (p: string) => {
  const [y, m] = p.split('-').map(Number);
  return new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
};
