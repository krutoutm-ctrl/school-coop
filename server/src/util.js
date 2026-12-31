// เครื่องมือทั่วไป
import crypto from 'node:crypto';

export class UserError extends Error {}
export const fail = msg => { throw new UserError(msg); };

// ข้อความ: ตัดอักขระควบคุม ตัดช่องว่าง และจำกัดความยาว
export const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rand = (bytes = 16) => crypto.randomBytes(bytes).toString('hex');
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
export const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
export const isHttps = s => /^https:\/\/[^\s"'<>]+$/.test(s);

// เวลาไทย
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function stamp(ts = Date.now()) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
export const day = ts => stamp(ts).slice(0, 10);
// 'YYYY-MM-DD' (เวลาไทย) -> เวลาเริ่มต้นวันนั้นเป็น ms
export const dayStart = d => Date.parse(d + 'T00:00:00+07:00');

// จำกัดความถี่คำขอ (เก็บในหน่วยความจำ)
const hits = new Map();
export function limit(key, max, secs) {
  const now = Date.now(), h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + secs * 1000 }); return; }
  if (h.n >= max) fail('มีคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่');
  h.n++;
}
export function resetLimits() { hits.clear(); }
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.until < now) hits.delete(k); }, 60000).unref();

// รูปภาพที่ส่งมาเป็น data URL: ตรวจชนิดไฟล์จากเนื้อไฟล์จริง
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };
export function decodeImage(dataUrl, maxBytes) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) fail('ไฟล์รูปไม่ถูกต้อง ใช้ได้เฉพาะ JPG PNG หรือ WEBP');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > maxBytes) fail('ไฟล์รูปใหญ่เกินไป (สูงสุด ' + Math.round(maxBytes / 1048576 * 10) / 10 + ' MB)');
  const ext = Object.keys(MAGIC).find(k => MAGIC[k].every((b, i) => buf[i] === b));
  if (!ext || (ext === 'webp' && buf.toString('ascii', 8, 12) !== 'WEBP')) fail('ไฟล์รูปไม่ถูกต้อง');
  return { buf, ext };
}
