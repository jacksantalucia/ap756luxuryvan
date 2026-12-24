/** The chat channel a visitor came from (?ch=line in the link). The booking number starts with that channel's letters. */
const KEY = 'ap756_channel';
const CHANNELS = ['line', 'facebook', 'whatsapp', 'wechat', 'sms'];

/** Kept for this visit only: someone who comes back on their own another day books from the website. */
export function saveChannel(ch: string | null) {
  if (!ch || !CHANNELS.includes(ch)) return;
  try {
    sessionStorage.setItem(KEY, ch);
  } catch {
    /* storage blocked: the booking counts as a website booking */
  }
}

export function readChannel(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
