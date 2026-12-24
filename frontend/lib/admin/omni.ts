export type Channel = 'line' | 'facebook' | 'whatsapp' | 'wechat' | 'sms' | 'phone';
export type ConvStatus = 'open' | 'pending' | 'closed';

export interface Conversation {
  id: number;
  channel: Channel;
  channel_label: string;
  external_id: string;
  display_name: string;
  phone: string | null;
  status: ConvStatus;
  unread: number;
  last_message_at: string | null;
  last_preview: string | null;
  customer: { id: number; name: string; phone: string; tier: string } | null;
  booking_code: string | null;
  assignee: { id: number; name: string } | null;
  bot_enabled: boolean;
  bot_paused_reason: string | null;
}

export interface OmniMsg {
  id: number;
  direction: 'in' | 'out';
  kind: 'text' | 'notification' | 'note';
  sender: 'customer' | 'staff' | 'bot' | 'system';
  body: string;
  event: string | null;
  event_label: string | null;
  delivery: 'received' | 'simulated' | 'sent' | 'failed' | 'logged';
  error: string | null;
  user: string | null;
  booking_code: string | null;
  created_at: string;
}

export interface ChannelInfo {
  key: Channel;
  label: string;
  enabled: boolean;
  live: boolean;
  /** First two letters of a booking number made through this channel. */
  prefix: string;
  booking_url: string | null;
}

export interface ConvBooking {
  code: string;
  status: string;
  status_label: string;
  pickup_at: string;
  vehicle: string;
  total: number;
  outstanding: number;
  driver: string | null;
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  line: 'LINE OA',
  facebook: 'Messenger',
  whatsapp: 'WhatsApp',
  wechat: 'WeChat',
  sms: 'SMS',
  phone: 'โทรศัพท์',
};

export const CONV_STATUS: Record<ConvStatus, string> = { open: 'เปิดอยู่', pending: 'รอลูกค้า', closed: 'ปิดแล้ว' };

export const DELIVERY: Record<OmniMsg['delivery'], string> = {
  received: 'ได้รับ',
  simulated: 'จำลอง · ยังไม่ส่งจริง',
  sent: 'ส่งแล้ว',
  failed: 'ส่งไม่สำเร็จ',
  logged: 'บันทึกภายใน',
};

export type TicketType = 'new_order' | 'handoff';
export type TicketStatus = 'open' | 'in_progress' | 'done';

export interface Ticket {
  id: number;
  type: TicketType;
  type_label: string;
  status: TicketStatus;
  status_label: string;
  title: string;
  detail: string | null;
  booking: {
    code: string;
    status: string;
    status_label: string;
    price_status: string;
    total: number;
    paid_amount: number;
    pickup_at: string | null;
    customer_name: string;
  } | null;
  conversation: { id: number; display_name: string; channel: Channel; channel_label: string } | null;
  assignee: { id: number; name: string } | null;
  created_at: string;
  closed_at: string | null;
}

export interface AiSettings {
  enabled: boolean;
  bot_name: string;
  knowledge: string;
  configured: boolean;
  model: string;
  active: boolean;
}
