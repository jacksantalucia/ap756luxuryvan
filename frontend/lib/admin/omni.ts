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
}

export interface OmniMsg {
  id: number;
  direction: 'in' | 'out';
  kind: 'text' | 'notification' | 'note';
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
