'use client';

import { getPosition } from '@/lib/driver/api';

/**
 * Prepares a photo for upload: shrinks it to max 1600px, stamps the date/time
 * and GPS position in the corner (as in the mockup) and returns a JPEG blob
 * together with the position, so the evidence carries its own metadata.
 */
export async function preparePhoto(file: File, label?: string): Promise<{ blob: Blob; lat: number | null; lng: number | null; takenAt: string }> {
  const [pos, img] = await Promise.all([getPosition(6000), loadImage(file)]);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const now = new Date();
  const stamp = [
    now.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    pos ? `GPS ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : 'GPS ไม่พร้อมใช้งาน',
    label ? `AP756 · ${label}` : 'AP756',
  ];
  const fs = Math.max(14, Math.round(w / 42));
  ctx.font = `600 ${fs}px Prompt, system-ui, sans-serif`;
  const pad = Math.round(fs * 0.6);
  const lineH = Math.round(fs * 1.35);
  const boxW = Math.max(...stamp.map((s) => ctx.measureText(s).width)) + pad * 2;
  const boxH = lineH * stamp.length + pad;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(w - boxW - pad, h - boxH - pad, boxW, boxH);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  stamp.forEach((s, i) => ctx.fillText(s, w - boxW - pad + pad, h - boxH - pad + pad / 2 + i * lineH));

  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('แปลงรูปไม่สำเร็จ'))), 'image/jpeg', 0.82));
  return { blob, lat: pos?.lat ?? null, lng: pos?.lng ?? null, takenAt: now.toISOString() };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('เปิดรูปไม่ได้'));
    };
    img.src = url;
  });
}
