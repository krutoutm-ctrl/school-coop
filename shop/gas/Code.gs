/**
 * ครูไทยใจฟู — ระบบหลังบ้าน (Google Apps Script + Google Sheets)
 * - รับคำสั่งซื้อ คิดยอดเงินฝั่งเซิร์ฟเวอร์จากราคาใน data.gs
 * - ตัดเงินผ่านแอปธนาคาร (Opn Payments/Omise Mobile Banking) ยืนยันผลด้วย webhook + ตรวจซ้ำทุก 10 นาที
 * - ส่งลิงก์ไฟล์ให้ลูกค้าทางอีเมลอัตโนมัติเมื่อชำระแล้ว / ลูกค้าติดตามคำสั่งซื้อเองได้
 * - แชทกับลูกค้า + หน้าแอดมิน (admin.html) ล็อกอินด้วยรหัสผ่าน
 * - จำกัดความถี่คำขอ ล็อกการเขียนชีตพร้อมกัน บันทึกทุกเหตุการณ์ในแท็บ "บันทึกระบบ"
 *
 * Script properties ที่ใช้ (การตั้งค่าโปรเจกต์ > Script properties):
 *   ADMIN_PASSWORD    รหัสผู้ดูแลอย่างน้อย 10 ตัวอักษร (ระบบจะแปลงเป็นค่าแฮชแล้วลบรหัสจริงทิ้งเมื่อเข้าสู่ระบบครั้งแรก)
 *   OMISE_SECRET_KEY  คีย์ลับ Opn Payments (skey_test_... สำหรับทดสอบ, skey_... ใช้จริง)
 *   NOTIFY_EMAIL      (ไม่บังคับ) อีเมลร้าน รับแจ้งเตือนคำสั่งซื้อและแชทใหม่
 *   SHOP_URL          (ไม่บังคับ) ที่อยู่หน้าร้าน เช่น https://xxx.github.io/school-coop/shop/ ใช้ล็อกลิงก์กลับจากธนาคาร
 * ติดตั้งครั้งแรก: เลือกฟังก์ชัน setup แล้วกด Run หนึ่งครั้ง (สร้างแท็บและตัวตรวจยอดอัตโนมัติ)
 */

const SH = { ORDERS: 'คำสั่งซื้อ', CHAT: 'แชท', FILES: 'ไฟล์สินค้า', LOG: 'บันทึกระบบ' };
const O_HEAD = ['เวลา', 'เลขคำสั่งซื้อ', 'ชื่อ', 'โรงเรียน', 'อีเมล', 'LINE', 'โทร', 'รายการ', 'ส่วนลด', 'ยอดชำระ', 'วิธีชำระ', 'สถานะ', 'รหัสรายการ Omise', 'หมายเหตุ', 'ข้อมูลรายการ', 'อัปเดตล่าสุด', 'ส่งไฟล์เมื่อ', 'หมายเหตุร้าน'];
const C_HEAD = ['เวลา', 'ห้อง', 'ผู้ส่ง', 'ข้อความ', 'ชื่อ', 'ติดต่อ', 'อ่านแล้ว'];
const F_HEAD = ['รหัสสินค้า', 'ชื่อสินค้า', 'ลิงก์ไฟล์'];
const L_HEAD = ['เวลา', 'ประเภท', 'รายละเอียด'];
const STATUSES = ['รอชำระเงิน', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ', 'ยกเลิก', 'คืนเงินแล้ว'];
const PAID = ['ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์'];
const OMISE = 'https://api.omise.co';
const BANK_SOURCE = { scb: 'mobile_banking_scb', kbank: 'mobile_banking_kbank', bay: 'mobile_banking_bay', bbl: 'mobile_banking_bbl', ktb: 'mobile_banking_ktb' };
const TZ = 'Asia/Bangkok';

// ================= ทางเข้า =================
function doGet() { return json({ ok: true, service: 'kruthaijaifoo', time: new Date().toISOString() }); }
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (_) { return json({ ok: false, error: 'ข้อมูลไม่ถูกต้อง' }); }
  try {
    if (body && body.object === 'event') return json(omiseEvent(body)); // webhook จาก Omise
    if (body.action === 'admin') return json(admin(body));
    const fn = { order: recordOrder, charge: charge, status: chargeStatus, chat: chatIn, chatPoll: chatPoll, track: track }[body.action];
    if (fn) return json(fn(body));
    if (body.no && body.items) return json(recordOrder({ order: body })); // รูปแบบเก่าจาก orderWebhook
    throw new Error('ไม่รู้จักคำสั่ง');
  } catch (err) {
    if (!(err instanceof UserError)) log('ข้อผิดพลาด', (body.action || body.key || '') + ': ' + (err.stack || err));
    return json({ ok: false, error: String(err.message || err) });
  }
}
function UserError(msg) { this.message = msg; }
UserError.prototype = Object.create(Error.prototype);
const fail = msg => { throw new UserError(msg); };

// ================= เครื่องมือ =================
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
const props = () => PropertiesService.getScriptProperties();
const cache = () => CacheService.getScriptCache();
const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const safe = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v); // กันสูตรแปลกปลอมในชีต
const stamp = d => Utilities.formatDate(d || new Date(), TZ, 'yyyy-MM-dd HH:mm');
function limit(key, max, secs) {
  const c = cache(), k = 'rl:' + key, n = Number(c.get(k) || 0);
  if (n >= max) fail('มีคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่');
  c.put(k, String(n + 1), secs);
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail('ระบบกำลังทำงานหนัก กรุณาลองใหม่');
  try { return fn(); } finally { lock.releaseLock(); }
}
function sheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    const head = { [SH.ORDERS]: O_HEAD, [SH.CHAT]: C_HEAD, [SH.FILES]: F_HEAD, [SH.LOG]: L_HEAD }[name];
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function log(type, detail) {
  try { sheet(SH.LOG).appendRow([stamp(), type, safe(str(detail, 2000))]); } catch (_) {}
}
function notify(subject, text) {
  const to = props().getProperty('NOTIFY_EMAIL');
  if (to && MailApp.getRemainingDailyQuota() > 5) MailApp.sendEmail(to, subject, text);
}

// ================= คำสั่งซื้อ =================
function priceOrder(src) {
  const P = window.PRODUCTS, S = window.SHOP;
  const list = Array.isArray(src.items) ? src.items : [];
  if (!list.length || list.length > 30) fail('รายการสินค้าไม่ถูกต้อง');
  const seen = {};
  let sub = 0;
  const items = list.map(x => {
    const id = str(x.id, 60), p = P.find(q => q.id === id);
    if (!p || p.priceFrom) fail('สินค้าไม่ถูกต้อง: ' + id);
    if (seen[id]) fail('สินค้าซ้ำในคำสั่งซื้อ'); seen[id] = 1;
    const plan = Number(x.plan) || 0, pl = p.plans ? p.plans[plan] : null;
    if (p.plans && !pl) fail('แพ็กเกจไม่ถูกต้อง');
    const price = pl ? pl.p : p.price;
    sub += price;
    return { id: p.id, plan: plan, cat: p.cat, name: p.name + (pl ? ' (' + pl.n + ')' : ''), price: price };
  });
  const code = str(src.coupon, 30), pct = (S.coupons || {})[code] || 0;
  const discount = Math.round(sub * pct) / 100;
  return { items: items, coupon: pct ? code : '', discount: discount, total: Math.max(0, sub - discount) };
}
function normOrder(src) {
  src = src || {};
  const by = src.buyer || {};
  const b = { Name: str(by.Name, 80), School: str(by.School, 120), Email: str(by.Email, 120).toLowerCase(), Line: str(by.Line, 60), Phone: str(by.Phone, 20).replace(/[^\d+\- ]/g, '') };
  if (!b.Name) fail('กรุณากรอกชื่อ');
  if (!b.Email && !b.Line) fail('กรุณากรอกอีเมลหรือ LINE');
  if (b.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.Email)) fail('อีเมลไม่ถูกต้อง');
  return Object.assign({ no: str(src.no, 30), buyer: b, note: str(src.note, 500) }, priceOrder(src));
}
function findOrder(no) {
  no = str(no, 30);
  if (!/^KJF\d{6}-\d{4,6}$/.test(no)) return null;
  const sh = sheet(SH.ORDERS);
  const cell = sh.getRange(2, 2, Math.max(1, sh.getLastRow() - 1), 1).createTextFinder(no).matchEntireCell(true).findNext();
  if (!cell) return null;
  const row = cell.getRow(), v = sh.getRange(row, 1, 1, O_HEAD.length).getValues()[0];
  const o = {}; O_HEAD.forEach((h, i) => o[h] = v[i]);
  return { row: row, o: o };
}
function uniqueNo(no) {
  if (/^KJF\d{6}-\d{4}$/.test(no) && !findOrder(no)) return no;
  const d = new Date(), ymd = String(Number(Utilities.formatDate(d, TZ, 'yyyy')) + 543).slice(2) + Utilities.formatDate(d, TZ, 'MMdd');
  for (let i = 0; i < 20; i++) { const n = 'KJF' + ymd + '-' + (Math.floor(Math.random() * 900000) + 100000); if (!findOrder(n)) return n; }
  fail('สร้างเลขคำสั่งซื้อไม่สำเร็จ');
}
function insertOrder(o, method, status) {
  const now = stamp(), b = o.buyer;
  sheet(SH.ORDERS).appendRow([now, o.no, b.Name, b.School, b.Email, b.Line, b.Phone, o.items.map(i => i.name).join(', '), o.discount, o.total, method, status, '', o.note, JSON.stringify({ items: o.items, coupon: o.coupon }), now, '', ''].map(safe));
}
function updateOrder(no, fields) {
  const f = findOrder(no); if (!f) fail('ไม่พบคำสั่งซื้อ ' + no);
  const sh = sheet(SH.ORDERS);
  Object.keys(fields).forEach(h => { const c = O_HEAD.indexOf(h); if (c >= 0) sh.getRange(f.row, c + 1).setValue(safe(fields[h])); });
  sh.getRange(f.row, O_HEAD.indexOf('อัปเดตล่าสุด') + 1).setValue(stamp());
}
function recordOrder(b) {
  limit('order', 30, 60);
  const o = normOrder(b.order);
  const free = o.total === 0;
  withLock(() => { o.no = uniqueNo(o.no); insertOrder(o, free ? 'ฟรี' : 'QR พร้อมเพย์', free ? 'รอรับไฟล์' : 'รอชำระเงิน'); });
  log('คำสั่งซื้อ', o.no + ' ' + o.buyer.Name + ' ฿' + o.total);
  notify('คำสั่งซื้อใหม่ ' + o.no, o.buyer.Name + '\n' + o.items.map(i => '- ' + i.name).join('\n') + '\nยอด ฿' + o.total + (free ? '' : '\nรอตรวจสลิป QR'));
  if (free) deliver(o.no, 'อัตโนมัติ');
  return { ok: true, no: o.no, total: o.total };
}

// ================= ตัดเงินผ่านแอปธนาคาร =================
function omise(method, path, payload) {
  const key = props().getProperty('OMISE_SECRET_KEY');
  if (!key) fail('ร้านยังไม่ได้ตั้งค่าระบบตัดเงิน');
  const opt = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(key + ':') } };
  if (payload) opt.payload = payload;
  const res = UrlFetchApp.fetch(OMISE + path, opt);
  const j = JSON.parse(res.getContentText());
  if (j.object === 'error') throw new Error('Omise: ' + j.message);
  return j;
}
function charge(b) {
  limit('charge', 20, 60);
  const bank = str(b.bank, 10), src = BANK_SOURCE[bank];
  if (!src) fail('ไม่รองรับธนาคารนี้');
  const o = normOrder(b.order), satang = Math.round(o.total * 100);
  if (satang < 2000) fail('ยอดขั้นต่ำสำหรับตัดเงินผ่านแอปคือ 20 บาท');
  const base = str(b.returnBase, 500).split('#')[0], shop = props().getProperty('SHOP_URL');
  if (!/^https:\/\/[^\s]+$/.test(base)) fail('ที่อยู่หน้าร้านไม่ถูกต้อง');
  if (shop && base.indexOf(shop) !== 0) fail('ที่อยู่หน้าร้านไม่ตรงกับที่ตั้งค่าไว้');
  withLock(() => { o.no = uniqueNo(o.no); insertOrder(o, 'แอป ' + bank.toUpperCase(), 'รอชำระเงิน'); });
  const payload = { amount: String(satang), currency: 'THB', 'source[type]': src, return_uri: base + '#pay-' + o.no, description: 'ครูไทยใจฟู ' + o.no, 'metadata[order_no]': o.no };
  if (b.platform === 'IOS' || b.platform === 'ANDROID') payload['source[platform_type]'] = b.platform;
  let c;
  try { c = omise('post', '/charges', payload); }
  catch (err) { updateOrder(o.no, { 'สถานะ': 'ชำระไม่สำเร็จ', 'หมายเหตุร้าน': String(err.message) }); throw err; }
  updateOrder(o.no, { 'รหัสรายการ Omise': c.id });
  log('ตัดเงิน', o.no + ' สร้างรายการ ' + c.id + ' ฿' + o.total);
  return { ok: true, no: o.no, chargeId: c.id, authorizeUri: c.authorize_uri, amount: o.total };
}
// ดึงสถานะจริงจาก Omise เสมอ ไม่เชื่อข้อมูลที่ส่งมา
function syncCharge(chargeId, hintNo) {
  if (!/^chrg_[A-Za-z0-9_]+$/.test(String(chargeId))) fail('รหัสรายการไม่ถูกต้อง');
  const c = omise('get', '/charges/' + chargeId);
  const no = (c.metadata && c.metadata.order_no) || hintNo;
  let deliverNow = false, status;
  withLock(() => {
    const f = findOrder(no);
    if (!f || f.o['รหัสรายการ Omise'] !== c.id) { log('ตัดเงิน', 'ไม่พบคำสั่งซื้อของรายการ ' + c.id); return; }
    const cur = f.o['สถานะ'];
    status = cur;
    if (c.status === 'successful' && c.paid) {
      if (['ชำระแล้ว', 'ส่งไฟล์แล้ว'].indexOf(cur) >= 0) return; // ทำไปแล้ว (กันซ้ำ)
      if (c.amount !== Math.round(Number(f.o['ยอดชำระ']) * 100) || c.currency.toUpperCase() !== 'THB') {
        status = 'ตรวจสอบยอด';
        updateOrder(no, { 'สถานะ': status, 'หมายเหตุร้าน': 'ยอดที่ตัดได้ ' + c.amount / 100 + ' ไม่ตรงกับคำสั่งซื้อ' });
        log('ตัดเงิน', no + ' ยอดไม่ตรง ' + c.amount / 100);
        return;
      }
      status = 'ชำระแล้ว'; deliverNow = true;
      updateOrder(no, { 'สถานะ': status });
      log('ตัดเงิน', no + ' ชำระสำเร็จ ฿' + c.amount / 100);
    } else if (['failed', 'expired', 'reversed'].indexOf(c.status) >= 0 && cur === 'รอชำระเงิน') {
      status = c.status === 'reversed' ? 'คืนเงินแล้ว' : 'ชำระไม่สำเร็จ';
      updateOrder(no, { 'สถานะ': status, 'หมายเหตุร้าน': str(c.failure_message || c.status, 200) });
      log('ตัดเงิน', no + ' ' + status);
    }
  });
  if (deliverNow) { notify('ได้รับเงินแล้ว ' + no, 'ยอด ฿' + c.amount / 100 + ' ผ่านแอปธนาคาร'); deliver(no, 'อัตโนมัติ'); }
  return { no: no, status: c.status, orderStatus: status, amount: c.amount / 100 };
}
function chargeStatus(b) {
  limit('status', 60, 60);
  const f = findOrder(b.no);
  if (!f || f.o['รหัสรายการ Omise'] !== str(b.chargeId, 60)) fail('ไม่พบรายการชำระเงิน');
  const r = syncCharge(b.chargeId, f.o['เลขคำสั่งซื้อ']);
  return { ok: true, status: r.status, orderStatus: r.orderStatus };
}
function omiseEvent(ev) {
  const d = ev.data || {};
  if (String(ev.key || '').indexOf('charge.') === 0 && d.id) syncCharge(d.id);
  return { ok: true };
}
// ตัวตรวจยอดอัตโนมัติ (ทำงานทุก 10 นาที) เผื่อ webhook ไม่มา
function checkPending() {
  const sh = sheet(SH.ORDERS), n = sh.getLastRow(); if (n < 2) return;
  const v = sh.getRange(2, 1, n - 1, O_HEAD.length).getValues(), iS = O_HEAD.indexOf('สถานะ'), iC = O_HEAD.indexOf('รหัสรายการ Omise'), iN = 1, iT = 0;
  const since = Date.now() - 3 * 864e5;
  v.forEach(r => {
    if (r[iS] === 'รอชำระเงิน' && r[iC] && new Date(r[iT]).getTime() > since) { try { syncCharge(r[iC], r[iN]); } catch (err) { log('ตรวจยอด', r[iN] + ': ' + err.message); } }
  });
}

// ================= ส่งไฟล์ / ติดตามคำสั่งซื้อ =================
function fileLinks() {
  const sh = sheet(SH.FILES), n = sh.getLastRow(), map = {};
  if (n > 1) sh.getRange(2, 1, n - 1, 3).getValues().forEach(r => { if (r[0] && r[2]) map[String(r[0]).trim()] = String(r[2]).trim(); });
  return map;
}
function orderItems(o) { try { return JSON.parse(o['ข้อมูลรายการ']).items || []; } catch (_) { return []; } }
function linksFor(o) {
  const map = fileLinks();
  return orderItems(o).map(i => ({ name: i.name, cat: i.cat, link: map[i.id] || '' }));
}
function deliver(no, by) {
  const f = findOrder(no); if (!f) fail('ไม่พบคำสั่งซื้อ');
  const o = f.o;
  if (PAID.indexOf(o['สถานะ']) < 0) fail('คำสั่งซื้อนี้ยังไม่ได้ชำระเงิน');
  const items = linksFor(o), missing = items.filter(i => i.cat === 'material' && !i.link);
  if (missing.length) { log('ส่งไฟล์', no + ' ยังไม่มีลิงก์: ' + missing.map(i => i.name).join(', ')); return { sent: false, reason: 'ยังไม่มีลิงก์ไฟล์ของ ' + missing.map(i => i.name).join(', ') }; }
  if (!o['อีเมล']) { log('ส่งไฟล์', no + ' ไม่มีอีเมล ต้องส่งทาง LINE ' + o['LINE']); return { sent: false, reason: 'ลูกค้าไม่ได้ให้อีเมล ส่งทาง LINE ' + o['LINE'] }; }
  if (MailApp.getRemainingDailyQuota() < 2) return { sent: false, reason: 'โควตาอีเมลวันนี้หมดแล้ว' };
  const S = window.SHOP, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = items.map(i => '<li><b>' + esc(i.name) + '</b><br>' + (i.link ? '<a href="' + esc(i.link) + '">ดาวน์โหลดไฟล์</a>' : 'ร้านจะติดต่อเพื่อติดตั้ง/เริ่มงานภายใน 1 วันทำการ') + '</li>').join('');
  MailApp.sendEmail({
    to: o['อีเมล'], name: S.name, replyTo: props().getProperty('NOTIFY_EMAIL') || undefined,
    subject: S.name + ': ไฟล์สำหรับคำสั่งซื้อ ' + no,
    htmlBody: '<div style="font-family:sans-serif;font-size:15px;line-height:1.6"><p>สวัสดีค่ะ คุณ' + esc(o['ชื่อ']) + '</p><p>ขอบคุณที่สั่งซื้อกับ ' + esc(S.name) + ' คำสั่งซื้อ <b>' + no + '</b> ยอด ฿' + o['ยอดชำระ'] + '</p><ul>' + rows + '</ul><p>ลิงก์ใช้สำหรับผู้ซื้อเท่านั้น กรุณาอย่าเผยแพร่ต่อ</p><p>' + esc(S.name) + (S.line ? ' · LINE ' + esc(S.line) : '') + '</p></div>',
  });
  updateOrder(no, { 'สถานะ': 'ส่งไฟล์แล้ว', 'ส่งไฟล์เมื่อ': stamp() });
  log('ส่งไฟล์', no + ' ส่งอีเมลแล้ว (' + by + ')');
  return { sent: true };
}
function track(b) {
  limit('track', 30, 60);
  const f = findOrder(b.no), contact = str(b.contact, 120).toLowerCase();
  if (!f || !contact || (contact !== String(f.o['อีเมล']).toLowerCase() && contact !== String(f.o['LINE']).toLowerCase())) fail('ไม่พบคำสั่งซื้อ ตรวจเลขคำสั่งซื้อและอีเมล/LINE อีกครั้ง');
  const o = f.o, paid = PAID.indexOf(o['สถานะ']) >= 0;
  return { ok: true, no: o['เลขคำสั่งซื้อ'], status: o['สถานะ'], total: o['ยอดชำระ'], files: paid ? linksFor(o).filter(i => i.link).map(i => ({ name: i.name, link: i.link })) : [] };
}

// ================= แชท =================
const cleanRoom = r => { const s = String(r || ''); if (!/^R[A-Z0-9]{6,24}$/.test(s)) fail('ห้องแชทไม่ถูกต้อง'); return s; };
function chatIn(b) {
  const room = cleanRoom(b.room), text = str(b.text, 500);
  if (!text) fail('ข้อความว่าง');
  limit('chat:' + room, 12, 60); limit('chat', 300, 60);
  sheet(SH.CHAT).appendRow([stamp(), room, 'ลูกค้า', text, str(b.name, 80), str(b.contact, 120), 'ยัง'].map(safe));
  if (!cache().get('nt:' + room)) { cache().put('nt:' + room, '1', 600); notify('แชทใหม่จากเว็บ ห้อง ' + room, (b.name ? b.name + ': ' : '') + text + '\n\nตอบได้ที่หน้าแอดมิน หรือแท็บ "แชท"'); }
  return { ok: true };
}
function shopReplies(room) {
  const c = cache(), k = 'chat:' + room, hit = c.get(k);
  if (hit) return JSON.parse(hit);
  const sh = sheet(SH.CHAT), n = sh.getLastRow(), out = [];
  if (n > 1) sh.getRange(2, 1, n - 1, 4).getValues().forEach((r, i) => { if (String(r[1]).trim() === room && String(r[2]).trim() === 'ร้าน') out.push({ row: i + 2, text: String(r[3]) }); });
  c.put(k, JSON.stringify(out.slice(-50)), 600);
  return out;
}
function chatPoll(b) {
  const room = cleanRoom(b.room), after = Number(b.after) || 0;
  limit('poll:' + room, 20, 60);
  return { ok: true, replies: shopReplies(room).filter(m => m.row > after) };
}
// ตอบจากชีตโดยตรง: เลือกแถวของลูกค้า > เมนู ครูไทยใจฟู > ตอบแชท
function onOpen() { SpreadsheetApp.getUi().createMenu('ครูไทยใจฟู').addItem('ตอบแชท (เลือกแถวของลูกค้าก่อน)', 'replyChatMenu').addItem('ตรวจยอดที่ค้างอยู่ตอนนี้', 'checkPending').addToUi(); }
function replyChatMenu() {
  const ui = SpreadsheetApp.getUi(), sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== SH.CHAT) return ui.alert('เปิดแท็บ "แชท" แล้วเลือกแถวข้อความของลูกค้าก่อน');
  const room = String(sh.getRange(sh.getActiveRange().getRow(), 2).getValue());
  if (!/^R[A-Z0-9]{6,24}$/.test(room)) return ui.alert('เลือกแถวที่มีรหัสห้องก่อน');
  const res = ui.prompt('ตอบห้อง ' + room, 'พิมพ์ข้อความตอบลูกค้า', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() === ui.Button.OK && res.getResponseText().trim()) addReply(room, res.getResponseText());
}
function addReply(room, text) {
  text = str(text, 1000); if (!text) fail('ข้อความว่าง');
  sheet(SH.CHAT).appendRow([stamp(), room, 'ร้าน', text, '', '', 'แล้ว'].map(safe));
  cache().remove('chat:' + room);
}

// ================= ผู้ดูแล =================
function hashPw(pw, salt) {
  let h = pw;
  for (let i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + h, Utilities.Charset.UTF_8));
  return h;
}
function safeEq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function login(pw) {
  const c = cache(), p = props(), fails = Number(c.get('loginfail') || 0);
  if (fails >= 5) fail('ใส่รหัสผิดหลายครั้ง ระบบล็อกไว้ 15 นาที');
  const plain = p.getProperty('ADMIN_PASSWORD');
  if (plain) {
    if (plain.length < 10) fail('ADMIN_PASSWORD ต้องยาวอย่างน้อย 10 ตัวอักษร');
    const salt = Utilities.getUuid();
    p.setProperties({ ADMIN_HASH: hashPw(plain, salt), ADMIN_SALT: salt, ADMIN_EPOCH: String(Date.now()) });
    p.deleteProperty('ADMIN_PASSWORD'); // เปลี่ยนรหัส = ออกจากระบบทุกเครื่อง
    log('ผู้ดูแล', 'ตั้งรหัสผู้ดูแลใหม่');
  }
  const hash = p.getProperty('ADMIN_HASH'), salt = p.getProperty('ADMIN_SALT');
  if (!hash) fail('ยังไม่ได้ตั้งรหัสผู้ดูแล (Script property ADMIN_PASSWORD)');
  if (!safeEq(hashPw(str(pw, 200), salt), hash)) {
    c.put('loginfail', String(fails + 1), 900);
    log('ผู้ดูแล', 'เข้าสู่ระบบไม่สำเร็จ ครั้งที่ ' + (fails + 1));
    if (fails + 1 >= 5) notify('มีการใส่รหัสผู้ดูแลผิด 5 ครั้ง', 'ระบบล็อกการเข้าสู่ระบบไว้ 15 นาที หากไม่ใช่คุณ ให้เปลี่ยน ADMIN_PASSWORD');
    Utilities.sleep(1000);
    fail('รหัสไม่ถูกต้อง');
  }
  c.remove('loginfail');
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  c.put('sess:' + token, p.getProperty('ADMIN_EPOCH') || '1', 21600);
  log('ผู้ดูแล', 'เข้าสู่ระบบ');
  return { ok: true, token: token };
}
function admin(b) {
  limit('admin', 120, 60);
  if (b.op === 'login') return login(b.password);
  const token = str(b.token, 80), c = cache(), sess = token && c.get('sess:' + token);
  if (!sess || sess !== (props().getProperty('ADMIN_EPOCH') || '1')) return { ok: false, auth: false, error: 'กรุณาเข้าสู่ระบบใหม่' };
  c.put('sess:' + token, sess, 21600); // ต่ออายุเมื่อใช้งาน
  if (b.op === 'logout') { c.remove('sess:' + token); return { ok: true }; }
  const fn = ADMIN_OPS[b.op];
  if (!fn) fail('ไม่รู้จักคำสั่ง');
  return Object.assign({ ok: true }, fn(b));
}
function allOrders() {
  const sh = sheet(SH.ORDERS), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, O_HEAD.length).getValues().map(r => {
    const o = {}; O_HEAD.forEach((h, i) => o[h] = r[i] instanceof Date ? stamp(r[i]) : r[i]); return o;
  });
}
const ADMIN_OPS = {
  dashboard() {
    const os = allOrders(), today = stamp().slice(0, 10), month = today.slice(0, 7);
    const paid = os.filter(o => ['ชำระแล้ว', 'ส่งไฟล์แล้ว'].indexOf(o['สถานะ']) >= 0);
    const sum = l => l.reduce((s, o) => s + Number(o['ยอดชำระ'] || 0), 0);
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = stamp(new Date(Date.now() - i * 864e5)).slice(0, 10); days.push({ d: d, v: sum(paid.filter(o => String(o['เวลา']).slice(0, 10) === d)) }); }
    const count = {}; STATUSES.forEach(s => count[s] = 0); os.forEach(o => count[o['สถานะ']] = (count[o['สถานะ']] || 0) + 1);
    const top = {}; paid.forEach(o => orderItems(o).forEach(i => top[i.name] = (top[i.name] || 0) + 1));
    return {
      today: sum(paid.filter(o => String(o['เวลา']).slice(0, 10) === today)), month: sum(paid.filter(o => String(o['เวลา']).slice(0, 7) === month)),
      paidCount: paid.length, count: count, days: days, unread: ADMIN_OPS.chats().rooms.filter(r => r.unread).length,
      top: Object.keys(top).map(k => ({ name: k, n: top[k] })).sort((a, b) => b.n - a.n).slice(0, 5),
      todo: os.filter(o => ['รอชำระเงิน', 'ชำระแล้ว', 'ตรวจสอบยอด', 'รอรับไฟล์'].indexOf(o['สถานะ']) >= 0).length,
    };
  },
  orders(b) {
    const q = str(b.q, 80).toLowerCase(), st = str(b.status, 30);
    const list = allOrders().reverse().filter(o => (!st || o['สถานะ'] === st) && (!q || [o['เลขคำสั่งซื้อ'], o['ชื่อ'], o['โรงเรียน'], o['อีเมล'], o['LINE'], o['โทร'], o['รายการ']].join(' ').toLowerCase().indexOf(q) >= 0));
    return { total: list.length, orders: list.slice(0, 300).map(o => { const x = Object.assign({}, o); delete x['ข้อมูลรายการ']; return x; }) };
  },
  order(b) { const f = findOrder(b.no); if (!f) fail('ไม่พบคำสั่งซื้อ'); const x = Object.assign({}, f.o); delete x['ข้อมูลรายการ']; return { order: x, files: linksFor(f.o) }; },
  setStatus(b) {
    const st = str(b.status, 30); if (STATUSES.indexOf(st) < 0) fail('สถานะไม่ถูกต้อง');
    const no = str(b.no, 30);
    withLock(() => updateOrder(no, { 'สถานะ': st, 'หมายเหตุร้าน': str(b.shopNote, 500) }));
    log('ผู้ดูแล', no + ' เปลี่ยนสถานะเป็น ' + st);
    const r = st === 'ชำระแล้ว' && b.deliver ? deliver(no, 'ผู้ดูแล') : null;
    return { delivered: r };
  },
  deliver(b) { return { result: deliver(str(b.no, 30), 'ผู้ดูแล') }; },
  verify(b) { const f = findOrder(b.no); if (!f || !f.o['รหัสรายการ Omise']) fail('คำสั่งซื้อนี้ไม่ได้ชำระผ่านแอปธนาคาร'); return { result: syncCharge(f.o['รหัสรายการ Omise'], f.o['เลขคำสั่งซื้อ']) }; },
  chats() {
    const sh = sheet(SH.CHAT), n = sh.getLastRow(), rooms = {};
    if (n > 1) sh.getRange(2, 1, n - 1, C_HEAD.length).getValues().forEach(r => {
      const id = String(r[1]); if (!id) return;
      const x = rooms[id] || (rooms[id] = { room: id, name: '', contact: '', unread: 0, last: '', at: '' });
      x.last = String(r[3]); x.at = r[0] instanceof Date ? stamp(r[0]) : String(r[0]); x.from = r[2];
      if (r[4]) x.name = String(r[4]); if (r[5]) x.contact = String(r[5]);
      if (r[2] === 'ลูกค้า' && r[6] !== 'แล้ว') x.unread++;
    });
    return { rooms: Object.keys(rooms).map(k => rooms[k]).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 200) };
  },
  thread(b) {
    const room = cleanRoom(b.room), sh = sheet(SH.CHAT), n = sh.getLastRow(), msgs = [];
    if (n > 1) {
      const v = sh.getRange(2, 1, n - 1, C_HEAD.length).getValues();
      v.forEach((r, i) => { if (String(r[1]) === room) { msgs.push({ at: r[0] instanceof Date ? stamp(r[0]) : String(r[0]), from: r[2], text: String(r[3]), name: r[4], contact: r[5] }); if (r[2] === 'ลูกค้า' && r[6] !== 'แล้ว') sh.getRange(i + 2, 7).setValue('แล้ว'); } });
    }
    return { messages: msgs.slice(-200) };
  },
  reply(b) { const room = cleanRoom(b.room); addReply(room, b.text); return {}; },
  files() {
    const map = fileLinks();
    return { files: window.PRODUCTS.filter(p => p.cat === 'material').map(p => ({ id: p.id, name: p.name, link: map[p.id] || '' })) };
  },
  saveFiles(b) {
    const list = Array.isArray(b.files) ? b.files : [];
    const valid = {}; window.PRODUCTS.forEach(p => valid[p.id] = p.name);
    const rows = list.filter(x => valid[x.id]).map(x => {
      const link = str(x.link, 500);
      if (link && !/^https:\/\/[^\s]+$/.test(link)) fail('ลิงก์ของ ' + valid[x.id] + ' ต้องขึ้นต้นด้วย https://');
      return [x.id, valid[x.id], link];
    });
    withLock(() => {
      const sh = sheet(SH.FILES);
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows.map(r => r.map(safe)));
    });
    log('ผู้ดูแล', 'บันทึกลิงก์ไฟล์สินค้า ' + rows.filter(r => r[2]).length + ' รายการ');
    return {};
  },
  health() {
    const p = props(), key = p.getProperty('OMISE_SECRET_KEY') || '';
    const trig = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'checkPending');
    const lg = sheet(SH.LOG), n = lg.getLastRow();
    return {
      omise: key ? (key.indexOf('skey_test_') === 0 ? 'ทดสอบ' : 'ใช้จริง') : '',
      trigger: trig, notify: p.getProperty('NOTIFY_EMAIL') || '', shopUrl: p.getProperty('SHOP_URL') || '',
      mailQuota: MailApp.getRemainingDailyQuota(), url: ScriptApp.getService().getUrl(),
      missingFiles: ADMIN_OPS.files().files.filter(f => !f.link).length,
      logs: n > 1 ? lg.getRange(Math.max(2, n - 29), 1, Math.min(30, n - 1), 3).getValues().reverse().map(r => ({ at: r[0] instanceof Date ? stamp(r[0]) : String(r[0]), type: r[1], text: String(r[2]) })) : [],
    };
  },
  setup() { setup(); return {}; },
};

// รันครั้งแรกจากหน้า Apps Script: สร้างแท็บ + ตัวตรวจยอดทุก 10 นาที
function setup() {
  Object.keys(SH).forEach(k => sheet(SH[k]));
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkPending').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkPending').timeBased().everyMinutes(10).create();
  log('ระบบ', 'ติดตั้งตัวตรวจยอดอัตโนมัติแล้ว');
}
