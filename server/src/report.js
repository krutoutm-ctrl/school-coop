// สรุปยอดขายตามช่วงวันที่
import { day, dayStart, fail } from './util.js';
import { PAID } from './orders.js';

const CAT = { material: 'สื่อการสอน', system: 'ระบบโรงเรียน', service: 'บริการ' };
const D = /^\d{4}-\d{2}-\d{2}$/;

export function salesReport(db, from, to) {
  if (!D.test(from) || !D.test(to) || from > to) fail('ช่วงวันที่ไม่ถูกต้อง');
  const a = dayStart(from), b = dayStart(to) + 864e5;
  if ((b - a) / 864e5 > 400) fail('เลือกช่วงได้ไม่เกิน 400 วัน');
  const when = o => o.paid_ts || o.ts;
  const all = db.all('SELECT * FROM orders WHERE (COALESCE(paid_ts, ts) >= ? AND COALESCE(paid_ts, ts) < ?) OR (ts >= ? AND ts < ?)', a, b, a, b);
  const paid = all.filter(o => PAID.includes(o.status) && when(o) >= a && when(o) < b);
  const sold = paid.filter(o => o.total > 0);
  const amt = o => o.paid_amount ?? o.total;
  const revenue = sold.reduce((s, o) => s + amt(o), 0);

  const days = [];
  for (let t = a; t < b; t += 864e5) days.push({ d: day(t), v: 0, n: 0 });
  const di = Object.fromEntries(days.map((x, i) => [x.d, i]));
  sold.forEach(o => { const x = days[di[day(when(o))]]; if (x) { x.v += amt(o); x.n++; } });

  const prod = {}, cat = {}, meth = {}, cp = {};
  for (const o of paid) {
    let items = []; try { items = JSON.parse(o.items); } catch { }
    const ratio = o.subtotal ? amt(o) / o.subtotal : 0; // เฉลี่ยส่วนลดลงในแต่ละรายการ
    for (const i of items) {
      const k = i.id + ':' + i.plan;
      const p = prod[k] || (prod[k] = { id: i.id, name: i.name, n: 0, v: 0 });
      p.n++; p.v += i.price * ratio;
      cat[i.cat] = (cat[i.cat] || 0) + i.price * ratio;
    }
    if (o.total > 0) { const m = meth[o.method] || (meth[o.method] = { m: o.method, n: 0, v: 0 }); m.n++; m.v += amt(o); }
    if (o.coupon) { const c = cp[o.coupon] || (cp[o.coupon] = { code: o.coupon, n: 0, disc: 0 }); c.n++; c.disc += o.discount; }
  }
  const r2 = n => Math.round(n * 100) / 100;
  const len = b - a, prevRows = db.all('SELECT total, paid_amount, status FROM orders WHERE COALESCE(paid_ts, ts) >= ? AND COALESCE(paid_ts, ts) < ? AND total > 0', a - len, a);
  const prev = prevRows.filter(o => PAID.includes(o.status)).reduce((s, o) => s + (o.paid_amount ?? o.total), 0);
  const created = all.filter(o => o.ts >= a && o.ts < b);
  return {
    from, to, revenue: r2(revenue), orders: sold.length, avg: sold.length ? r2(revenue / sold.length) : 0,
    discount: r2(paid.reduce((s, o) => s + (o.discount || 0), 0)), free: paid.filter(o => o.total === 0).length,
    pending: { n: created.filter(o => ['รอชำระเงิน', 'ตรวจสอบยอด'].includes(o.status)).length, v: r2(created.filter(o => ['รอชำระเงิน', 'ตรวจสอบยอด'].includes(o.status)).reduce((s, o) => s + o.total, 0)) },
    cancelled: created.filter(o => ['ยกเลิก', 'ชำระไม่สำเร็จ', 'คืนเงินแล้ว'].includes(o.status)).length,
    prev: r2(prev),
    days: days.map(x => ({ ...x, v: r2(x.v) })),
    byProduct: Object.values(prod).map(x => ({ ...x, v: r2(x.v) })).sort((x, y) => y.v - x.v || y.n - x.n),
    byCat: Object.entries(cat).map(([k, v]) => ({ cat: CAT[k] || k, v: r2(v) })).sort((x, y) => y.v - x.v),
    byMethod: Object.values(meth).map(x => ({ ...x, v: r2(x.v) })).sort((x, y) => y.v - x.v),
    byCoupon: Object.values(cp).map(x => ({ ...x, disc: r2(x.disc) })),
  };
}

// CSV สำหรับเปิดใน Excel / Google Sheets
export function ordersCsv(db, from, to) {
  const a = D.test(from) ? dayStart(from) : 0, b = D.test(to) ? dayStart(to) + 864e5 : Date.now() + 864e5;
  const rows = db.all('SELECT * FROM orders WHERE ts >= ? AND ts < ? ORDER BY ts', a, b);
  const H = ['เวลา', 'เลขคำสั่งซื้อ', 'ชื่อ', 'โรงเรียน', 'อีเมล', 'LINE', 'โทร', 'รายการ', 'ยอดก่อนส่วนลด', 'ส่วนลด', 'คูปอง', 'ยอดชำระ', 'ยอดที่ได้รับ', 'วิธีชำระ', 'สถานะ', 'ชำระเมื่อ', 'ยืนยันโดย', 'ส่งไฟล์เมื่อ', 'หมายเหตุลูกค้า', 'หมายเหตุร้าน'];
  const st = t => (t ? new Date(t).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16) : '');
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = rows.map(o => [st(o.ts), o.no, o.name, o.school, o.email, o.line, o.phone, o.items_text, o.subtotal, o.discount, o.coupon, o.total, o.paid_amount, o.method, o.status, st(o.paid_ts), o.confirmed_by, st(o.delivered_ts), o.note, o.shop_note].map(cell).join(','));
  return '\ufeff' + [H.join(','), ...lines].join('\r\n') + '\r\n';
}
