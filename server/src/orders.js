// คำสั่งซื้อ: คิดราคา บันทึก ตัดเงิน ยืนยันยอด ส่งลิงก์ไฟล์ ติดตามสถานะ
import fs from 'node:fs';
import path from 'node:path';
import { fail, str, esc, rand, stamp, isEmail, isHttps, limit, decodeImage } from './util.js';
import { BANK_SOURCE } from './payments.js';

export const STATUSES = ['รอชำระเงิน', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ', 'ยกเลิก', 'คืนเงินแล้ว'];
export const PAID = ['ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์'];
export const UNPAID = ['รอชำระเงิน', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ'];
const NO_RE = /^KJF\d{6}-\d{4,6}$/;

export function createOrders(ctx) {
  const { db, cfg, mail, omise } = ctx;
  const event = (no, by, text) => db.run('INSERT INTO order_events (no, ts, by, text) VALUES (?, ?, ?, ?)', no, Date.now(), by, text);
  const find = no => (NO_RE.test(String(no)) ? db.get('SELECT * FROM orders WHERE no = ?', no) : undefined) || null;
  const items = o => { try { return JSON.parse(o.items); } catch { return []; } };
  const update = (no, f) => {
    const keys = Object.keys(f);
    db.run(`UPDATE orders SET ${keys.map(k => k + ' = ?').join(', ')}, updated_ts = ? WHERE no = ?`, ...keys.map(k => f[k]), Date.now(), no);
  };

  // ---------- ราคา (คิดที่เซิร์ฟเวอร์เสมอ ไม่เชื่อยอดจากหน้าเว็บ) ----------
  function coupon(code, sub = 0) {
    code = str(code, 30);
    if (!code) return null;
    const c = db.get('SELECT * FROM coupons WHERE code = ? AND active = 1', code);
    if (!c) return null;
    if (c.expires && stamp().slice(0, 10) > c.expires) return null;
    if (c.max_uses && c.used >= c.max_uses) return null;
    return { code: c.code, pct: c.pct, discount: Math.round(sub * c.pct) / 100 };
  }
  function price(src) {
    const list = Array.isArray(src.items) ? src.items : [];
    if (!list.length || list.length > 30) fail('รายการสินค้าไม่ถูกต้อง');
    const P = db.products(), seen = new Set();
    let sub = 0;
    const out = list.map(x => {
      const id = str(x.id, 60), p = P.find(q => q.id === id);
      if (!p || p.priceFrom) fail('สินค้าไม่ถูกต้อง: ' + id);
      if (seen.has(id)) fail('สินค้าซ้ำในคำสั่งซื้อ'); seen.add(id);
      const plan = Number(x.plan) || 0, pl = p.plans ? p.plans[plan] : null;
      if (p.plans && !pl) fail('แพ็กเกจไม่ถูกต้อง');
      const pr = Number(pl ? pl.p : p.price) || 0;
      sub += pr;
      return { id: p.id, plan, cat: p.cat, name: p.name + (pl ? ` (${pl.n})` : ''), price: pr };
    });
    const c = coupon(src.coupon, sub);
    const discount = c ? c.discount : 0;
    return { items: out, subtotal: sub, coupon: c ? c.code : '', discount, total: Math.max(0, Math.round((sub - discount) * 100) / 100) };
  }
  function normalize(src = {}) {
    const by = src.buyer || {};
    const b = { name: str(by.Name, 80), school: str(by.School, 120), email: str(by.Email, 120).toLowerCase(), line: str(by.Line, 60), phone: str(by.Phone, 20).replace(/[^\d+\- ]/g, '') };
    if (!b.name) fail('กรุณากรอกชื่อ');
    if (!b.email && !b.line) fail('กรุณากรอกอีเมลหรือ LINE');
    if (b.email && !isEmail(b.email)) fail('อีเมลไม่ถูกต้อง');
    return { ...b, note: str(src.note, 500), ...price(src) };
  }
  function newNo() {
    const s = stamp(), ymd = String(Number(s.slice(0, 4)) + 543).slice(2) + s.slice(5, 7) + s.slice(8, 10);
    for (let i = 0; i < 20; i++) { const no = `KJF${ymd}-${100000 + Math.floor(Math.random() * 900000)}`; if (!find(no)) return no; }
    fail('สร้างเลขคำสั่งซื้อไม่สำเร็จ');
  }
  function insert(o, method, status) {
    const now = Date.now(), no = newNo(), key = rand(12);
    db.run(`INSERT INTO orders (no, ts, updated_ts, name, school, email, line, phone, items, items_text, subtotal, discount, total, coupon, method, status, note, access_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      no, now, now, o.name, o.school, o.email, o.line, o.phone, JSON.stringify(o.items), o.items.map(i => i.name).join(', '), o.subtotal, o.discount, o.total, o.coupon, method, status, o.note, key);
    event(no, 'ลูกค้า', `สั่งซื้อ ${method} ยอด ฿${o.total}`);
    return { no, key };
  }

  // ---------- ลูกค้าสั่งซื้อ (QR พร้อมเพย์ / ฟรี) ----------
  async function create(b, ip) {
    limit('order:' + ip, 20, 600);
    const o = normalize(b.order);
    const free = o.total === 0;
    const { no, key } = insert(o, free ? 'ฟรี' : 'QR พร้อมเพย์', free ? 'รอรับไฟล์' : 'รอชำระเงิน');
    db.log('คำสั่งซื้อ', `${no} ${o.name} ฿${o.total}`);
    mail.notify(`คำสั่งซื้อใหม่ ${no} ฿${o.total}`, `${o.name}${o.school ? ' (' + o.school + ')' : ''}\n${o.items.map(i => '- ' + i.name + ' ฿' + i.price).join('\n')}\nยอด ฿${o.total}\n${free ? 'ของฟรี ส่งลิงก์อัตโนมัติ' : 'รอลูกค้าโอน แล้วกดยืนยันยอดในหน้าแอดมิน'}`);
    if (!free) return { no, key, total: o.total, status: 'รอชำระเงิน' };
    await deliver(no, 'อัตโนมัติ');
    const t = track({ no, key }, ip);
    return { no, key, total: o.total, status: t.status, files: t.files };
  }

  // ---------- ตัดเงินผ่านแอปธนาคาร ----------
  async function charge(b, ip) {
    limit('charge:' + ip, 10, 600);
    const bank = str(b.bank, 10), src = BANK_SOURCE[bank];
    if (!src) fail('ไม่รองรับธนาคารนี้');
    const o = normalize(b.order), satang = Math.round(o.total * 100);
    if (satang < 2000) fail('ยอดขั้นต่ำสำหรับตัดเงินผ่านแอปคือ 20 บาท');
    const base = str(b.returnBase, 500).split('#')[0];
    if (!(isHttps(base) || (cfg.dev && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)))) fail('ที่อยู่หน้าร้านไม่ถูกต้อง');
    if (cfg.shopUrl && !base.startsWith(cfg.shopUrl)) fail('ที่อยู่หน้าร้านไม่ตรงกับที่ตั้งค่าไว้');
    const { no, key } = insert(o, 'แอป ' + bank.toUpperCase(), 'รอชำระเงิน');
    const form = { amount: String(satang), currency: 'THB', 'source[type]': src, return_uri: `${base}#pay-${no}`, description: `${db.shop().name || 'ร้าน'} ${no}`, 'metadata[order_no]': no };
    if (b.platform === 'IOS' || b.platform === 'ANDROID') form['source[platform_type]'] = b.platform;
    let c;
    try { c = await omise.createCharge(form); }
    catch (e) { update(no, { status: 'ชำระไม่สำเร็จ', shop_note: e.message }); db.log('ตัดเงิน', `${no} สร้างรายการไม่สำเร็จ: ${e.message}`); throw e; }
    update(no, { charge_id: c.id });
    db.log('ตัดเงิน', `${no} สร้างรายการ ${c.id} ฿${o.total}`);
    return { no, key, chargeId: c.id, authorizeUri: c.authorize_uri, amount: o.total };
  }
  // ดึงสถานะจริงจาก Omise เสมอ
  async function sync(chargeId) {
    if (!/^chrg_[A-Za-z0-9_]+$/.test(String(chargeId))) fail('รหัสรายการไม่ถูกต้อง');
    const c = await omise.getCharge(chargeId);
    // ตรวจและอัปเดตต่อเนื่องโดยไม่มี await คั่น จึงไม่มีการทำซ้ำซ้อนแม้ webhook มาพร้อมกัน
    const o = db.get('SELECT * FROM orders WHERE charge_id = ?', c.id);
    if (!o) { db.log('ตัดเงิน', 'ไม่พบคำสั่งซื้อของรายการ ' + c.id); return { status: c.status }; }
    let status = o.status, deliverNow = false;
    if (c.status === 'successful' && c.paid) {
      if (UNPAID.includes(o.status)) {
        if (c.amount !== Math.round(o.total * 100) || String(c.currency).toUpperCase() !== 'THB') {
          status = 'ตรวจสอบยอด';
          update(o.no, { status, shop_note: `ยอดที่ตัดได้ ${c.amount / 100} ไม่ตรงกับคำสั่งซื้อ` });
          db.log('ตัดเงิน', `${o.no} ยอดไม่ตรง ${c.amount / 100}`);
        } else {
          status = 'ชำระแล้ว'; deliverNow = true;
          update(o.no, { status, paid_ts: Date.now(), paid_amount: c.amount / 100, confirmed_by: 'ธนาคาร' });
          useCoupon(o);
          event(o.no, 'ธนาคาร', `ชำระสำเร็จ ฿${c.amount / 100}`);
          db.log('ตัดเงิน', `${o.no} ชำระสำเร็จ ฿${c.amount / 100}`);
        }
      }
    } else if (['failed', 'expired', 'reversed'].includes(c.status) && o.status === 'รอชำระเงิน') {
      status = c.status === 'reversed' ? 'คืนเงินแล้ว' : 'ชำระไม่สำเร็จ';
      update(o.no, { status, shop_note: str(c.failure_message || c.status, 200) });
      event(o.no, 'ธนาคาร', status);
    }
    if (deliverNow) { mail.notify(`ได้รับเงินแล้ว ${o.no}`, `ยอด ฿${c.amount / 100} ผ่านแอปธนาคาร`); await deliver(o.no, 'อัตโนมัติ'); status = find(o.no).status; }
    return { no: o.no, status: c.status, orderStatus: status, amount: c.amount / 100 };
  }
  async function status(b, ip) {
    limit('status:' + ip, 60, 60);
    const o = find(b.no);
    if (!o || !o.charge_id || o.charge_id !== str(b.chargeId, 60)) fail('ไม่พบรายการชำระเงิน');
    const r = await sync(o.charge_id);
    return { status: r.status, orderStatus: r.orderStatus, files: PAID.includes(r.orderStatus) ? links(find(o.no)).filter(x => x.link) : [] };
  }
  async function webhook(ev) {
    if (String(ev && ev.key || '').startsWith('charge.') && ev.data && ev.data.id) await sync(ev.data.id);
    return {};
  }
  // ตรวจรายการที่ยังรอผลจากธนาคาร (เผื่อ webhook ไม่มา)
  async function checkPending() {
    const list = db.all("SELECT no, charge_id FROM orders WHERE status = 'รอชำระเงิน' AND charge_id IS NOT NULL AND ts > ?", Date.now() - 3 * 864e5);
    for (const o of list) { try { await sync(o.charge_id); } catch (e) { db.log('ตรวจยอด', `${o.no}: ${e.message}`); } }
    return list.length;
  }
  function useCoupon(o) { if (o.coupon) db.run('UPDATE coupons SET used = used + 1 WHERE code = ?', o.coupon); }

  // ---------- ยืนยันยอดโดยแอดมิน (QR/โอน) ----------
  async function confirm(no, { amount, note, by, send = true }) {
    const o = find(no); if (!o) fail('ไม่พบคำสั่งซื้อ');
    if (!UNPAID.includes(o.status)) fail('คำสั่งซื้อนี้ยืนยันยอดไปแล้ว (สถานะ: ' + o.status + ')');
    const got = amount === undefined || amount === '' ? o.total : Number(amount);
    if (!(got >= 0)) fail('ยอดที่ได้รับไม่ถูกต้อง');
    const diff = Math.round((got - o.total) * 100) / 100;
    update(no, { status: 'ชำระแล้ว', paid_ts: Date.now(), paid_amount: got, confirmed_by: by, shop_note: str(note, 500) || o.shop_note || '' });
    useCoupon(o);
    event(no, by, `ยืนยันยอด ฿${got}${diff ? ` (ต่างจากยอดสั่งซื้อ ${diff > 0 ? '+' : ''}${diff})` : ''}${note ? ' · ' + str(note, 200) : ''}`);
    db.log('ยืนยันยอด', `${no} ฿${got} โดย ${by}`);
    const delivered = send ? await deliver(no, by) : null;
    return { delivered, diff };
  }

  // ---------- ลิงก์ Google Drive ของสินค้า ----------
  function links(o) {
    const drive = Object.fromEntries(db.all('SELECT id, drive FROM products').map(r => [r.id, r.drive]));
    return items(o).map(i => ({ id: i.id, name: i.name, cat: i.cat, link: drive[i.id] || '' }));
  }
  async function deliver(no, by) {
    const o = find(no); if (!o) fail('ไม่พบคำสั่งซื้อ');
    if (!PAID.includes(o.status)) fail('คำสั่งซื้อนี้ยังไม่ได้ชำระเงิน');
    const list = links(o), missing = list.filter(i => i.cat === 'material' && !i.link);
    if (missing.length) { db.log('ส่งไฟล์', `${no} ยังไม่มีลิงก์: ${missing.map(i => i.name).join(', ')}`); return { sent: false, reason: 'ยังไม่มีลิงก์ Google Drive ของ ' + missing.map(i => i.name).join(', ') }; }
    if (!o.email) return { sent: false, reason: `ลูกค้าไม่ได้ให้อีเมล ลูกค้าเปิดลิงก์ได้ที่ “คำสั่งซื้อของฉัน” หรือส่งทาง LINE ${o.line}` };
    const S = db.shop(), name = S.name || 'ร้าน';
    const rows = list.map(i => `<tr><td style="padding:10px 0;border-bottom:1px solid #f3d3e1"><b>${esc(i.name)}</b><br>${i.link ? `<a href="${esc(i.link)}" style="display:inline-block;margin-top:6px;background:#e6287a;color:#fff;text-decoration:none;padding:8px 16px;border-radius:999px">เปิดไฟล์ใน Google Drive</a>` : '<span style="color:#7a5566">ร้านจะติดต่อเพื่อติดตั้งหรือเริ่มงานภายใน 1 วันทำการ</span>'}</td></tr>`).join('');
    const html = `<div style="font-family:Tahoma,sans-serif;font-size:15px;line-height:1.6;color:#2a1420;max-width:560px;margin:auto">
      <div style="background:#ffb3cf;padding:18px 22px;border-radius:16px 16px 0 0"><b style="font-size:20px">${esc(name)}</b></div>
      <div style="border:1px solid #f3d3e1;border-top:0;padding:20px 22px;border-radius:0 0 16px 16px">
      <p>สวัสดีค่ะ คุณ${esc(o.name)}</p><p>ร้านได้รับชำระเงินคำสั่งซื้อ <b>${esc(no)}</b> ยอด ฿${o.total} แล้ว ขอบคุณที่อุดหนุนค่ะ</p>
      <table style="width:100%;border-collapse:collapse">${rows}</table>
      <p style="color:#7a5566;font-size:13px">ลิงก์นี้สำหรับผู้ซื้อเท่านั้น กรุณาอย่าเผยแพร่ต่อ ถ้าเปิดไฟล์ไม่ได้ ตอบกลับอีเมลนี้หรือทักแชทที่หน้าร้านได้เลยค่ะ</p>
      ${cfg.shopUrl ? `<p><a href="${esc(cfg.shopUrl)}" style="color:#c01d64">${esc(cfg.shopUrl)}</a></p>` : ''}</div></div>`;
    const text = `คุณ${o.name}\nร้าน ${name} ได้รับชำระคำสั่งซื้อ ${no} แล้ว\n` + list.map(i => `- ${i.name}: ${i.link || 'ร้านจะติดต่อเพื่อติดตั้ง/เริ่มงาน'}`).join('\n');
    const r = await mail.send({ to: o.email, subject: `${name}: ลิงก์ไฟล์คำสั่งซื้อ ${no}`, html, text, replyTo: S.email });
    if (!r.sent) return r;
    update(no, { status: 'ส่งไฟล์แล้ว', delivered_ts: Date.now() });
    event(no, by, 'ส่งลิงก์ Google Drive ทางอีเมล ' + o.email);
    db.log('ส่งไฟล์', `${no} ส่งอีเมลแล้ว (${by})`);
    return { sent: true };
  }

  // ---------- ลูกค้าติดตาม / ส่งสลิป ----------
  function access(b) {
    const o = find(str(b.no, 30)), key = str(b.key, 40), contact = str(b.contact, 120).toLowerCase();
    if (!o) return null;
    if (key && key === o.access_key) return o;
    if (contact && (contact === (o.email || '').toLowerCase() || contact === (o.line || '').toLowerCase())) return o;
    return null;
  }
  function track(b, ip) {
    limit('track:' + ip, 40, 60);
    const o = access(b); if (!o) fail('ไม่พบคำสั่งซื้อ ตรวจเลขคำสั่งซื้อและอีเมล/LINE อีกครั้ง');
    const paid = PAID.includes(o.status);
    return { no: o.no, key: o.access_key, status: o.status, total: o.total, method: o.method, slip: !!o.slip, files: paid ? links(o).filter(i => i.link).map(i => ({ name: i.name, link: i.link })) : [] };
  }
  function slip(b, ip) {
    limit('slip:' + ip, 6, 600);
    const o = access({ no: b.no, key: b.key }); if (!o) fail('ไม่พบคำสั่งซื้อ');
    if (!UNPAID.includes(o.status)) fail('คำสั่งซื้อนี้ยืนยันยอดแล้ว ไม่ต้องส่งสลิป');
    const { buf, ext } = decodeImage(b.image, 3 * 1048576);
    const dir = path.join(cfg.dataDir, 'slips'); fs.mkdirSync(dir, { recursive: true });
    const file = `${o.no}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(dir, file), buf);
    update(o.no, { slip: file, status: o.status === 'ชำระไม่สำเร็จ' ? 'รอชำระเงิน' : o.status });
    event(o.no, 'ลูกค้า', 'ส่งสลิปโอนเงิน');
    db.log('สลิป', `${o.no} ลูกค้าส่งสลิป`);
    mail.notify(`ลูกค้าส่งสลิป ${o.no} ฿${o.total}`, `${o.name} ส่งสลิปโอนเงินแล้ว ตรวจและกดยืนยันยอดในหน้าแอดมิน`);
    return {};
  }
  function couponCheck(b, ip) {
    limit('coupon:' + ip, 20, 60);
    const c = coupon(b.code);
    if (!c) fail('ไม่พบรหัสคูปองนี้ หรือคูปองหมดอายุแล้ว');
    return { code: c.code, pct: c.pct };
  }

  return { find, items, links, update, event, price, create, charge, sync, status, webhook, checkPending, confirm, deliver, track, slip, couponCheck };
}
