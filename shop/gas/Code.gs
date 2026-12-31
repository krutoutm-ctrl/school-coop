/**
 * ครูไทยใจฟู — ระบบตัดเงินผ่านแอปธนาคาร + บันทึกคำสั่งซื้อ + แชทกับลูกค้า ผ่าน Google Sheets
 * ใช้ Opn Payments (Omise) ชนิด Mobile Banking: SCB, KBank, กรุงศรี, กรุงเทพ, กรุงไทย
 *
 * วิธีติดตั้ง (ดูรายละเอียดใน README.md):
 * 1. เปิด Google Sheets ใหม่ > ส่วนขยาย > Apps Script
 * 2. วางไฟล์นี้เป็น Code.gs
 * 3. สร้างไฟล์ data.gs บรรทัดแรกพิมพ์  var window = globalThis;  แล้ววางเนื้อหา shop/data.js ทั้งไฟล์ต่อท้าย
 *    (เซิร์ฟเวอร์คิดยอดเงินเองจากราคาในไฟล์นี้ ผู้ซื้อแก้ราคาจากหน้าเว็บไม่ได้)
 * 4. การตั้งค่าโปรเจกต์ > Script properties เพิ่ม OMISE_SECRET_KEY = skey_... (ห้ามใส่ในหน้าเว็บ)
 * 5. ทำให้ใช้งานได้ > การทำให้ใช้งานได้รายการใหม่ > เว็บแอป: เรียกใช้ในฐานะ ฉัน, ผู้มีสิทธิ์เข้าถึง ทุกคน
 * 6. นำ URL ที่ได้ไปใส่ payApi และ orderWebhook ใน data.js แล้วตั้ง bankPay: 'live'
 *    และใส่ URL เดียวกันที่ chatApi เพื่อเปิดแชทกับแอดมิน
 *
 * ตอบแชท: เปิดแท็บ "แชท" เพิ่มแถวใหม่ ช่อง "ห้อง" ใส่รหัสห้องของลูกค้า ช่อง "ผู้ส่ง" ใส่ ร้าน แล้วพิมพ์ข้อความ
 *    ลูกค้าจะเห็นคำตอบในหน้าต่างแชทภายในไม่กี่วินาที (เมนู "ครูไทยใจฟู > ตอบแชท" ช่วยกรอกให้)
 *    ถ้าอยากได้อีเมลแจ้งเตือนเมื่อมีข้อความใหม่ เพิ่ม Script property NOTIFY_EMAIL = อีเมลของร้าน
 * ทุกครั้งที่แก้ราคาใน data.js ให้แก้ data.gs ด้วย แล้วทำให้ใช้งานได้ใหม่ (Manage deployments > Edit > New version)
 */

const OMISE = 'https://api.omise.co';
const BANK_SOURCE = { scb: 'mobile_banking_scb', kbank: 'mobile_banking_kbank', bay: 'mobile_banking_bay', bbl: 'mobile_banking_bbl', ktb: 'mobile_banking_ktb' };
const HEAD = ['เวลา', 'เลขคำสั่งซื้อ', 'ชื่อ', 'โรงเรียน', 'อีเมล', 'LINE', 'โทร', 'รายการ', 'ส่วนลด', 'ยอดชำระ', 'วิธีชำระ', 'สถานะ', 'รหัสรายการ Omise', 'หมายเหตุ'];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.action === 'charge') return json(charge(body));
    if (body.action === 'status') return json(status(body));
    if (body.action === 'chat') return json(chatIn(body));
    if (body.action === 'chatPoll') return json(chatPoll(body));
    record(body, body.pay === 'qr' ? 'QR พร้อมเพย์' : body.pay === 'free' ? 'ฟรี' : '', body.status || '', ''); // คำสั่งซื้อแบบ QR/ฟรี จาก orderWebhook
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) });
  }
}

// คิดยอดจากราคาในฝั่งเซิร์ฟเวอร์ (data.gs) ไม่เชื่อยอดที่ส่งมาจากเบราว์เซอร์
function priceOrder(order) {
  const P = window.PRODUCTS, S = window.SHOP;
  let sub = 0;
  const items = (order.items || []).map(x => {
    const p = P.find(q => q.id === x.id);
    if (!p || p.priceFrom) throw new Error('สินค้าไม่ถูกต้อง: ' + x.id);
    const pl = p.plans ? p.plans[x.plan || 0] : null;
    if (p.plans && !pl) throw new Error('แพ็กเกจไม่ถูกต้อง');
    const price = pl ? pl.p : p.price;
    sub += price;
    return { id: p.id, name: p.name + (pl ? ' (' + pl.n + ')' : ''), price };
  });
  const pct = (S.coupons || {})[order.coupon] || 0;
  const disc = Math.round(sub * pct) / 100;
  return { items, discount: disc, total: Math.max(0, sub - disc) };
}

function charge(body) {
  const src = BANK_SOURCE[body.bank];
  if (!src) throw new Error('ไม่รองรับธนาคารนี้');
  const priced = priceOrder(body.order);
  const satang = Math.round(priced.total * 100);
  if (satang < 2000) throw new Error('ยอดขั้นต่ำสำหรับตัดเงินผ่านแอปคือ 20 บาท');
  const o = Object.assign({}, body.order, priced);
  const payload = {
    amount: String(satang), currency: 'THB',
    'source[type]': src,
    return_uri: String(body.returnUri || ''),
    description: 'ครูไทยใจฟู ' + o.no,
    'metadata[order_no]': o.no,
  };
  if (body.platform === 'IOS' || body.platform === 'ANDROID') payload['source[platform_type]'] = body.platform;
  const c = omise('post', '/charges', payload);
  if (c.object === 'error') throw new Error(c.message);
  record(o, 'แอป ' + body.bank.toUpperCase(), 'รอชำระเงิน', c.id);
  return { ok: true, chargeId: c.id, authorizeUri: c.authorize_uri, amount: priced.total };
}

function status(body) {
  if (!/^chrg_[\w]+$/.test(String(body.chargeId))) throw new Error('รหัสรายการไม่ถูกต้อง');
  const c = omise('get', '/charges/' + body.chargeId);
  if (c.object === 'error') throw new Error(c.message);
  const map = { successful: 'ชำระแล้ว', failed: 'ชำระไม่สำเร็จ', expired: 'หมดเวลา', reversed: 'คืนเงินแล้ว', pending: 'รอชำระเงิน' };
  setStatus(c.id, map[c.status] || c.status);
  return { ok: true, status: c.status, paid: c.paid, amount: c.amount / 100 };
}

function omise(method, path, payload) {
  const key = PropertiesService.getScriptProperties().getProperty('OMISE_SECRET_KEY');
  if (!key) throw new Error('ยังไม่ได้ตั้งค่า OMISE_SECRET_KEY');
  const opt = { method, muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(key + ':') } };
  if (payload) opt.payload = payload;
  return JSON.parse(UrlFetchApp.fetch(OMISE + path, opt).getContentText());
}

function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('คำสั่งซื้อ') || ss.insertSheet('คำสั่งซื้อ');
  if (sh.getLastRow() === 0) sh.appendRow(HEAD).setFrozenRows(1);
  return sh;
}
function record(o, method, st, chargeId) {
  const b = o.buyer || {};
  sheet().appendRow([o.at || new Date(), o.no, b.Name, b.School, b.Email, b.Line, b.Phone,
    (o.items || []).map(i => i.name).join(', '), o.discount || 0, o.total || 0, method, st, chargeId, o.note || '']);
}
function setStatus(chargeId, st) {
  const sh = sheet(), col = HEAD.indexOf('รหัสรายการ Omise') + 1, stCol = HEAD.indexOf('สถานะ') + 1;
  const ids = sh.getRange(1, col, sh.getLastRow(), 1).getValues();
  for (let r = ids.length - 1; r >= 1; r--) if (ids[r][0] === chargeId) { sh.getRange(r + 1, stCol).setValue(st); return; }
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- แชท ----------
const CHAT_HEAD = ['เวลา', 'ห้อง', 'ผู้ส่ง', 'ข้อความ', 'ชื่อ', 'ติดต่อ'];
function chatSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('แชท') || ss.insertSheet('แชท');
  if (sh.getLastRow() === 0) sh.appendRow(CHAT_HEAD).setFrozenRows(1);
  return sh;
}
const cleanRoom = r => { const s = String(r || ''); if (!/^R[A-Z0-9]{6,20}$/.test(s)) throw new Error('ห้องแชทไม่ถูกต้อง'); return s; };
function chatIn(b) {
  const room = cleanRoom(b.room), text = String(b.text || '').slice(0, 500);
  if (!text.trim()) throw new Error('ข้อความว่าง');
  // ขึ้นต้นด้วย ' เพื่อไม่ให้ชีตตีความข้อความเป็นสูตร
  chatSheet().appendRow([new Date(), room, 'ลูกค้า', "'" + text, "'" + String(b.name || '').slice(0, 80), "'" + String(b.contact || '').slice(0, 120)]);
  const to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (to) MailApp.sendEmail(to, 'แชทใหม่จากเว็บครูไทยใจฟู ห้อง ' + room, (b.name ? b.name + ': ' : '') + text + '\n\nตอบได้ที่แท็บ "แชท" ใน Google Sheets ใส่ห้อง ' + room + ' ผู้ส่ง ร้าน');
  return { ok: true };
}
function chatPoll(b) {
  const room = cleanRoom(b.room), after = Number(b.after) || 0, sh = chatSheet();
  const n = sh.getLastRow(); if (n < 2) return { ok: true, replies: [] };
  const rows = sh.getRange(2, 1, n - 1, 4).getValues();
  const replies = [];
  rows.forEach((r, i) => { const row = i + 2; if (row > after && String(r[1]).trim() === room && String(r[2]).trim() === 'ร้าน') replies.push({ row, text: String(r[3]) }); });
  return { ok: true, replies };
}
// เมนูช่วยตอบแชท: เลือกแถวข้อความของลูกค้า แล้วกด ครูไทยใจฟู > ตอบแชท
function onOpen() { SpreadsheetApp.getUi().createMenu('ครูไทยใจฟู').addItem('ตอบแชท (เลือกแถวของลูกค้าก่อน)', 'replyChat').addToUi(); }
function replyChat() {
  const ui = SpreadsheetApp.getUi(), sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== 'แชท') return ui.alert('เปิดแท็บ "แชท" แล้วเลือกแถวข้อความของลูกค้าก่อน');
  const room = sh.getRange(sh.getActiveRange().getRow(), 2).getValue();
  if (!room || room === 'ห้อง') return ui.alert('เลือกแถวที่มีรหัสห้องก่อน');
  const res = ui.prompt('ตอบห้อง ' + room, 'พิมพ์ข้อความตอบลูกค้า', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK || !res.getResponseText().trim()) return;
  sh.appendRow([new Date(), room, 'ร้าน', "'" + res.getResponseText().trim(), '', '']);
}
