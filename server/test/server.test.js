// ทดสอบเซิร์ฟเวอร์ทั้งระบบ: ใช้ Opn Payments จำลอง และอีเมลจำลอง (ไม่ส่งจริง)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import nodemailer from 'nodemailer';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { resetLimits } from '../src/util.js';

process.env.ENV_FILE = '/nonexistent';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kjf-test-'));
const site = path.join(tmp, 'site');
fs.mkdirSync(site);
fs.writeFileSync(path.join(site, 'index.html'), '<!DOCTYPE html><title>shop</title>');
fs.writeFileSync(path.join(site, '404.html'), '<!DOCTYPE html><title>404</title>');
fs.writeFileSync(path.join(site, 'admin.html'), '<!DOCTYPE html><title>admin</title>');

// ---------- Opn Payments จำลอง ----------
const charges = new Map();
let omiseSrv, omiseUrl;
function startOmise() {
  omiseSrv = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      assert.ok(req.headers.authorization.startsWith('Basic '));
      if (req.method === 'POST' && req.url === '/charges') {
        const f = new URLSearchParams(body), id = 'chrg_test_' + (charges.size + 1);
        const c = { object: 'charge', id, amount: Number(f.get('amount')), currency: f.get('currency'), status: 'pending', metadata: { no: f.get('metadata[no]') }, authorize_uri: 'https://bank.example/auth/' + id };
        charges.set(id, c);
        return res.end(JSON.stringify(c));
      }
      const m = /^\/charges\/(.+)$/.exec(req.url);
      if (m && charges.has(m[1])) return res.end(JSON.stringify(charges.get(m[1])));
      res.statusCode = 404; res.end(JSON.stringify({ object: 'error', message: 'not found' }));
    });
  });
  return new Promise(r => omiseSrv.listen(0, '127.0.0.1', () => { omiseUrl = `http://127.0.0.1:${omiseSrv.address().port}`; r(); }));
}

// ---------- เซิร์ฟเวอร์ร้าน ----------
const sent = [];
let app, base, cookie = '';
before(async () => {
  await startOmise();
  const cfg = loadConfig({ DATA_DIR: path.join(tmp, 'data'), SITE_DIR: site, OMISE_SECRET_KEY: 'skey_test_x', OMISE_API: omiseUrl, NOTIFY_EMAIL: 'shop@example.com', SMTP_HOST: 'smtp.example.com', MAIL_FROM: 'shop@example.com', ADMIN_USER: 'kru', ADMIN_PASSWORD: 'Pink-Heart-2569', SHOP_URL: 'https://shop.example.com', TRUST_PROXY: '1', NODE_ENV: 'test' });
  const t = nodemailer.createTransport({ jsonTransport: true });
  const transport = { sendMail: async m => { sent.push(m); return t.sendMail(m); }, verify: async () => true };
  app = createApp(cfg, { mailTransport: transport });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { app.close(); omiseSrv.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

async function post(body, opt = {}) {
  const r = await fetch(base + (opt.path || '/api'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(opt.admin ? { 'X-KJF': '1', Cookie: cookie } : {}), ...(opt.headers || {}) }, body: JSON.stringify(body) });
  const sc = r.headers.get('set-cookie'); if (sc && opt.admin) cookie = sc.split(';')[0];
  return { status: r.status, ...(await r.json()), _headers: r.headers };
}
const admin = (op, data = {}) => post({ action: 'admin', op, ...data }, { admin: true });
const PNG = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a10000000049454e44ae426082', 'hex').toString('base64');
const buyer = { Name: 'ครูทดสอบ ใจดี', School: 'โรงเรียนทดสอบ', Email: 'buyer@example.com', Line: '', Phone: '' };

let firstPaid;
test('data.js ถูกสร้างจากฐานข้อมูล และไม่เผยลิงก์ Drive หรือคูปอง', async () => {
  const r = await fetch(base + '/data.js'), js = await r.text();
  assert.equal(r.status, 200);
  assert.match(js, /window\.SHOP = /);
  assert.match(js, /"backend":"server"/);
  assert.match(js, /"coupons":\{\}/);
  assert.doesNotMatch(js, /drive\.google/);
  assert.match(js, /window\.POSTS = \[\]/);
});

test('หน้าเว็บ ส่วนหัวความปลอดภัย และกันเข้าถึงไฟล์ลับ', async () => {
  const r = await fetch(base + '/');
  assert.equal(r.status, 200);
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  for (const p of ['/nope', '/../server/.env', '/.env', '/%2e%2e/server/.env', '/api/admin/slip?no=x']) {
    const x = await fetch(base + p);
    assert.ok([401, 404].includes(x.status), p + ' -> ' + x.status);
  }
});

test('สั่งซื้อแบบ QR: เซิร์ฟเวอร์คิดราคาเอง ไม่เชื่อราคาจากเบราว์เซอร์', async () => {
  const r = await post({ action: 'order', order: { buyer, items: [{ id: 'thai-p1-sheets', price: 1 }], coupon: 'ใจฟู10' } });
  assert.equal(r.ok, true, r.error);
  assert.match(r.no, /^KJF\d{6}-\d{6}$/);
  assert.equal(r.key.length >= 16, true);
  assert.ok(r.total > 1, 'ต้องใช้ราคาจากฐานข้อมูล');
  assert.equal(r.status, 'รอชำระเงิน');
  firstPaid = r;
  const t = await post({ action: 'track', no: r.no, key: r.key });
  assert.equal(t.status, 'รอชำระเงิน');
  assert.deepEqual(t.files, []);
});

test('ติดตามคำสั่งซื้อด้วยกุญแจผิดไม่ได้', async () => {
  const t = await post({ action: 'track', no: firstPaid.no, key: 'wrong' });
  assert.equal(t.ok, false);
  const t2 = await post({ action: 'track', no: firstPaid.no, contact: 'BUYER@example.com' });
  assert.equal(t2.ok, true);
});

test('คูปอง: ตรวจที่เซิร์ฟเวอร์ และคูปองที่ไม่มีใช้ไม่ได้', async () => {
  const ok = await post({ action: 'coupon', code: 'ใจฟู10' });
  assert.equal(ok.ok, true); assert.equal(ok.pct, 10);
  const bad = await post({ action: 'coupon', code: 'FAKE99' });
  assert.equal(bad.ok, false);
});

test('แนบสลิป: รับเฉพาะรูปจริง', async () => {
  const bad = await post({ action: 'slip', no: firstPaid.no, key: firstPaid.key, image: 'data:image/png;base64,' + Buffer.from('<script>').toString('base64') });
  assert.equal(bad.ok, false);
  const ok = await post({ action: 'slip', no: firstPaid.no, key: firstPaid.key, image: PNG });
  assert.equal(ok.ok, true, ok.error);
  const t = await post({ action: 'track', no: firstPaid.no, key: firstPaid.key });
  assert.equal(t.slip, true);
});

test('แอดมิน: ต้องเข้าสู่ระบบ และกันคำขอข้ามเว็บ', async () => {
  const noAuth = await admin('dashboard');
  assert.equal(noAuth.auth, false);
  const noHeader = await post({ action: 'admin', op: 'login', username: 'kru', password: 'Pink-Heart-2569' });
  assert.equal(noHeader.ok, false);
  const cross = await post({ action: 'admin', op: 'login', username: 'kru', password: 'Pink-Heart-2569' }, { admin: true, headers: { Origin: 'https://evil.example' } });
  assert.equal(cross.ok, false);
  const wrong = await admin('login', { username: 'kru', password: 'wrong-password' });
  assert.equal(wrong.ok, false);
  resetLimits();
  const r = await admin('login', { username: 'kru', password: 'Pink-Heart-2569' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.admin.role, 'owner');
  assert.match(r._headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.match(r._headers.get('set-cookie'), /Secure/.test(r._headers.get('set-cookie')) ? /Secure/ : /kjf_admin/);
  const me = await admin('me');
  assert.equal(me.ok, true);
  assert.equal(me.admin.token, undefined, 'ห้ามส่ง token กลับไปให้เบราว์เซอร์');
});

test('โพสสินค้าใหม่พร้อมรูป และใส่ลิงก์ Google Drive', async () => {
  const up = await admin('upload', { image: PNG });
  assert.equal(up.ok, true, up.error);
  assert.match(up.url, /^\/uploads\/[a-f0-9]+\.png$/);
  const img = await fetch(base + up.url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  const r = await admin('saveProduct', { isNew: true, product: { id: 'test-sheet', name: 'ใบงานทดสอบ', cat: 'material', kind: 'sheet', subject: 'ภาษาไทย', levels: ['p1'], short: 'สั้น', details: ['ข้อ 1'], price: 50, img: up.url, color: '#ff6b9a', drive: 'https://drive.google.com/drive/folders/test', active: true } });
  assert.equal(r.ok, true, r.error);
  const bad = await admin('saveProduct', { isNew: true, product: { id: 'bad-link', name: 'x', cat: 'material', kind: 'sheet', levels: ['p1'], price: 1, drive: 'javascript:alert(1)' } });
  assert.equal(bad.ok, false);
  const js = await (await fetch(base + '/data.js')).text();
  assert.match(js, /ใบงานทดสอบ/);
  assert.doesNotMatch(js, /drive\.google\.com\/drive\/folders\/test/);
  // ใส่ลิงก์ให้สินค้าตัวแรกที่สั่งไว้
  const files = await admin('files');
  assert.ok(files.files.find(f => f.id === 'thai-p1-sheets'));
  const s = await admin('saveFiles', { files: [{ id: 'thai-p1-sheets', link: 'https://drive.google.com/drive/folders/thai-p1' }] });
  assert.equal(s.ok, true, s.error);
});

test('รอยืนยันยอด → แอดมินยืนยัน → ส่งลิงก์ Drive ทางอีเมล → ลูกค้าเห็นลิงก์', async () => {
  const w = await admin('orders', { status: 'รอยืนยันยอด' });
  assert.ok(w.orders.find(o => o['เลขคำสั่งซื้อ'] === firstPaid.no));
  const slip = await fetch(base + '/api/admin/slip?no=' + firstPaid.no, { headers: { Cookie: cookie } });
  assert.equal(slip.status, 200);
  sent.length = 0;
  const c = await admin('confirm', { no: firstPaid.no, amount: firstPaid.total, note: 'เงินเข้าแล้ว', deliver: true });
  assert.equal(c.ok, true, c.error);
  assert.equal(c.delivered.sent, true, c.delivered.reason);
  const mail = sent.find(m => m.to === 'buyer@example.com');
  assert.ok(mail, 'ต้องส่งอีเมลให้ลูกค้า');
  assert.match(mail.html, /drive\.google\.com\/drive\/folders\/thai-p1/);
  const t = await post({ action: 'track', no: firstPaid.no, key: firstPaid.key });
  assert.equal(t.status, 'ส่งไฟล์แล้ว');
  assert.equal(t.files[0].link, 'https://drive.google.com/drive/folders/thai-p1');
  const again = await admin('confirm', { no: firstPaid.no, amount: firstPaid.total });
  assert.equal(again.ok, false, 'ยืนยันซ้ำไม่ได้');
  const o = await admin('order', { no: firstPaid.no });
  assert.ok(o.events.some(e => /ยืนยันยอด/.test(e.text)));
});

test('ตัดเงินผ่านแอปธนาคาร: webhook ปลอมเปลี่ยนสถานะไม่ได้ ระบบถามธนาคารเอง', async () => {
  resetLimits();
  const r = await post({ action: 'charge', bank: 'kbank', order: { buyer, items: [{ id: 'test-sheet' }] }, returnBase: 'https://shop.example.com/' });
  assert.equal(r.ok, true, r.error);
  assert.match(r.authorizeUri, /^https:\/\/bank\.example/);
  assert.equal(charges.get(r.chargeId).amount, 5000);
  // webhook ปลอมบอกว่าสำเร็จ แต่ที่ธนาคารยัง pending
  await post({ object: 'event', key: 'charge.complete', data: { object: 'charge', id: r.chargeId, status: 'successful' } }, { path: '/api/omise' });
  let t = await post({ action: 'track', no: r.no, key: r.key });
  assert.equal(t.status, 'รอชำระเงิน');
  // ธนาคารยืนยันจริง
  charges.get(r.chargeId).status = 'successful'; charges.get(r.chargeId).paid = true;
  sent.length = 0;
  await post({ object: 'event', key: 'charge.complete', data: { object: 'charge', id: r.chargeId } }, { path: '/api/omise' });
  await post({ object: 'event', key: 'charge.complete', data: { object: 'charge', id: r.chargeId } }, { path: '/api/omise' });
  t = await post({ action: 'track', no: r.no, key: r.key });
  assert.equal(t.status, 'ส่งไฟล์แล้ว');
  assert.equal(sent.filter(m => m.to === 'buyer@example.com').length, 1, 'webhook ซ้ำต้องไม่ส่งอีเมลซ้ำ');
});

test('ยอดที่ธนาคารตัดไม่ตรง → ตรวจสอบยอด', async () => {
  resetLimits();
  const r = await post({ action: 'charge', bank: 'scb', order: { buyer, items: [{ id: 'test-sheet' }] }, returnBase: 'https://shop.example.com/' });
  Object.assign(charges.get(r.chargeId), { status: 'successful', paid: true, amount: 100 });
  await post({ action: 'status', no: r.no, chargeId: r.chargeId });
  const t = await post({ action: 'track', no: r.no, key: r.key });
  assert.equal(t.status, 'ตรวจสอบยอด');
});

test('ของฟรี: ส่งลิงก์ทันทีและคืนลิงก์ให้หน้าร้าน', async () => {
  resetLimits();
  await admin('saveProduct', { isNew: true, product: { id: 'free-sheet', name: 'ใบงานฟรี', cat: 'material', kind: 'sheet', levels: ['p1'], price: 0, drive: 'https://drive.google.com/free', active: true } });
  const r = await post({ action: 'order', order: { buyer, items: [{ id: 'free-sheet' }] } });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.total, 0);
  assert.equal(r.files[0].link, 'https://drive.google.com/free');
});

test('แชท: ลูกค้าส่ง → แอดมินตอบ → ลูกค้าได้รับ', async () => {
  resetLimits();
  const room = 'RTEST12345';
  const s = await post({ action: 'chat', room, name: 'ครูเอ', contact: 'a@example.com', text: 'สวัสดีค่ะ' });
  assert.equal(s.ok, true, s.error);
  const rooms = await admin('chats');
  assert.ok(rooms.rooms.find(x => x.room === room && x.unread === 1));
  const rep = await admin('reply', { room, text: 'สวัสดีค่ะ ยินดีช่วยค่ะ' });
  assert.equal(rep.ok, true, rep.error);
  const p = await post({ action: 'chatPoll', room, after: 0 });
  assert.equal(p.replies.at(-1).text, 'สวัสดีค่ะ ยินดีช่วยค่ะ');
});

test('โพสข่าว: แสดงที่หน้าร้านเมื่อเผยแพร่ และฉบับร่างไม่แสดง', async () => {
  const a = await admin('savePost', { post: { title: 'โปรเปิดเทอม', tag: 'โปรโมชัน', body: 'ลด 20%', link: '#p-test-sheet', link_text: 'ดูเลย', pinned: true, published: true } });
  assert.equal(a.ok, true, a.error);
  await admin('savePost', { post: { title: 'ร่างลับ', body: 'x', published: false } });
  const bad = await admin('savePost', { post: { title: 'x', link: 'javascript:alert(1)', published: true } });
  assert.equal(bad.ok, false);
  const js = await (await fetch(base + '/data.js')).text();
  assert.match(js, /โปรเปิดเทอม/);
  assert.doesNotMatch(js, /ร่างลับ/);
});

test('สรุปยอด และส่งออก CSV', async () => {
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const r = await admin('report', { from: today, to: today });
  assert.equal(r.ok, true, r.error);
  assert.ok(r.revenue >= firstPaid.total + 50, JSON.stringify({ rev: r.revenue, paid: firstPaid.total, days: r.days }));
  assert.ok(r.byProduct.length >= 2);
  const csv = await fetch(base + `/api/admin/export.csv?from=${today}&to=${today}`, { headers: { Cookie: cookie } });
  assert.equal(csv.status, 200);
  const buf = Buffer.from(await csv.arrayBuffer()), text = buf.toString('utf8');
  assert.deepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'ต้องมี BOM ให้ Excel อ่านภาษาไทยได้');
  assert.match(text, /เลขคำสั่งซื้อ/);
  const d = await admin('dashboard');
  assert.ok(d.today >= firstPaid.total);
});

test('สิทธิ์พนักงาน: ทำงานขายได้ แต่แก้ตั้งค่าไม่ได้', async () => {
  const a = await admin('saveAdmin', { admin: { username: 'ann', name: 'แอน', role: 'staff', password: 'Staff-Pass-2569', active: true } });
  assert.equal(a.ok, true, a.error);
  const weak = await admin('saveAdmin', { admin: { username: 'bob', name: 'บ็อบ', role: 'staff', password: '123', active: true } });
  assert.equal(weak.ok, false);
  const ownerCookie = cookie;
  resetLimits();
  const l = await admin('login', { username: 'ann', password: 'Staff-Pass-2569' });
  assert.equal(l.ok, true, l.error);
  assert.equal((await admin('orders')).ok, true);
  assert.equal((await admin('saveSettings', { shop: { name: 'hack' } })).ok, false);
  assert.equal((await admin('admins')).ok, false);
  cookie = ownerCookie;
});

test('ตั้งค่าร้าน: บันทึกแล้วหน้าร้านเปลี่ยนทันที', async () => {
  const r = await admin('saveSettings', { shop: { name: 'ครูไทยใจฟู', promptpay: '0812345678', promptpayName: 'ครูใจฟู', line: '@kjf', email: 'shop@example.com', bankPay: 'live' } });
  assert.equal(r.ok, true, r.error);
  const bad = await admin('saveSettings', { shop: { promptpay: '12' } });
  assert.equal(bad.ok, false);
  const js = await (await fetch(base + '/data.js')).text();
  assert.match(js, /"promptpay":"0812345678"/);
  assert.match(js, /"bankPay":"live"/);
});

test('สุขภาพระบบ และสำรองข้อมูล', async () => {
  const h = await admin('health');
  assert.equal(h.ok, true);
  assert.equal(h.omise, 'ทดสอบ');
  assert.equal(h.webhook, 'https://shop.example.com/api/omise');
  const b = await admin('backup');
  assert.equal(b.ok, true, b.error);
  assert.ok(fs.existsSync(path.join(tmp, 'data', 'backups', b.file)));
});

test('เปลี่ยนรหัสผ่าน: เครื่องเดิมหลุดจากระบบ', async () => {
  const r = await admin('password', { current: 'Pink-Heart-2569', next: 'New-Pink-Heart-2570' });
  assert.equal(r.ok, true, r.error);
  const after = await admin('dashboard');
  assert.equal(after.auth, false);
  resetLimits();
  const l = await admin('login', { username: 'kru', password: 'New-Pink-Heart-2570' });
  assert.equal(l.ok, true);
});
