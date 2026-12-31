// คำสั่งของหน้าแอดมิน: แต่ละคำสั่งกำหนดสิทธิ์ขั้นต่ำ (staff = พนักงาน, owner = เจ้าของร้าน)
import fs from 'node:fs';
import path from 'node:path';
import { fail, str, stamp, day, isHttps, sha256, decodeImage } from './util.js';
import { STATUSES, PAID, UNPAID } from './orders.js';
import { cleanRoom } from './chat.js';
import { salesReport } from './report.js';
import { SETTING_KEYS } from './db.js';

export const FEATURES = ['report', 'products', 'posts', 'coupons', 'settings', 'confirm', 'slip', 'admins', 'export'];
const KINDS = ['sheet', 'slides', 'game', 'exam', 'plan', 'poster', 'system', 'web'];
const LEVELS = ['k', 'p1', 'p4', 'm1', 'm4', 'all'];
const st = t => (t ? stamp(t) : '');

export function createAdminOps(ctx) {
  const { db, cfg, orders, chat, auth, omise, mail, started } = ctx;

  const row = o => ({
    'เวลา': st(o.ts), 'เลขคำสั่งซื้อ': o.no, 'ชื่อ': o.name, 'โรงเรียน': o.school, 'อีเมล': o.email, 'LINE': o.line, 'โทร': o.phone,
    'รายการ': o.items_text, 'ส่วนลด': o.discount, 'คูปอง': o.coupon, 'ยอดชำระ': o.total, 'วิธีชำระ': o.method, 'สถานะ': o.status,
    'รหัสรายการ Omise': o.charge_id || '', 'หมายเหตุ': o.note, 'อัปเดตล่าสุด': st(o.updated_ts), 'ส่งไฟล์เมื่อ': st(o.delivered_ts),
    'หมายเหตุร้าน': o.shop_note || '', 'ชำระเมื่อ': st(o.paid_ts), 'ยืนยันโดย': o.confirmed_by || '', 'ยอดที่ได้รับ': o.paid_amount ?? '', 'สลิป': !!o.slip,
  });
  const mustOrder = no => { const o = orders.find(str(no, 30)); if (!o) fail('ไม่พบคำสั่งซื้อ'); return o; };
  const unread = () => db.get("SELECT COUNT(DISTINCT room) n FROM chats WHERE sender = 'ลูกค้า' AND read = 0").n;
  const linkOk = (l, label) => { l = str(l, 500); if (l && !isHttps(l)) fail(`ลิงก์${label ? 'ของ ' + label : ''} ต้องขึ้นต้นด้วย https://`); return l; };
  const imgOk = i => { i = str(i, 200); if (i && !/^\/uploads\/[a-f0-9]{16,64}\.(jpg|png|webp)$/.test(i)) fail('รูปไม่ถูกต้อง'); return i; };

  const ops = {
    me: ['staff', (b, me) => ({ admin: { id: me.id, username: me.username, name: me.name, role: me.role }, features: FEATURES, shopName: db.shop().name || '' })],

    // ---------- ภาพรวม ----------
    dashboard: ['staff', () => {
      const now = Date.now(), today = day(now), month = today.slice(0, 7);
      const paid = db.all(`SELECT total, paid_amount, ts, paid_ts, items FROM orders WHERE status IN (${PAID.map(() => '?').join(',')}) AND COALESCE(paid_ts, ts) > ?`, ...PAID, now - 40 * 864e5);
      const sum = l => l.reduce((s, o) => s + (o.paid_amount ?? o.total), 0), w = o => day(o.paid_ts || o.ts);
      const days = []; for (let i = 13; i >= 0; i--) { const d = day(now - i * 864e5); days.push({ d, v: sum(paid.filter(o => w(o) === d)) }); }
      const count = Object.fromEntries(STATUSES.map(s => [s, 0]));
      db.all('SELECT status, COUNT(*) n FROM orders GROUP BY status').forEach(r => { count[r.status] = r.n; });
      const top = {}; paid.forEach(o => { try { JSON.parse(o.items).forEach(i => { top[i.name] = (top[i.name] || 0) + 1; }); } catch { } });
      const waiting = db.all(`SELECT * FROM orders WHERE status IN ('รอชำระเงิน','ตรวจสอบยอด') AND total > 0 AND charge_id IS NULL ORDER BY (slip IS NULL), ts DESC LIMIT 8`).map(row);
      return {
        today: sum(paid.filter(o => w(o) === today)), month: sum(paid.filter(o => w(o).slice(0, 7) === month)),
        paidCount: db.get(`SELECT COUNT(*) n FROM orders WHERE status IN (${PAID.map(() => '?').join(',')})`, ...PAID).n,
        count, days, unread: unread(), waiting,
        top: Object.entries(top).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5),
        todo: db.get("SELECT COUNT(*) n FROM orders WHERE status IN ('รอชำระเงิน','ชำระแล้ว','ตรวจสอบยอด','รอรับไฟล์')").n,
        missingFiles: db.products(true).filter(p => p.cat === 'material' && p._active && !p._drive).length,
      };
    }],
    report: ['staff', b => salesReport(db, str(b.from, 10), str(b.to, 10))],

    // ---------- คำสั่งซื้อ ----------
    orders: ['staff', b => {
      const q = str(b.q, 80).toLowerCase(), s = str(b.status, 30), where = [], args = [];
      if (s === 'รอยืนยันยอด') { where.push("status IN ('รอชำระเงิน','ตรวจสอบยอด') AND charge_id IS NULL AND total > 0"); }
      else if (s) { where.push('status = ?'); args.push(s); }
      if (q) { where.push("lower(no || ' ' || name || ' ' || COALESCE(school,'') || ' ' || COALESCE(email,'') || ' ' || COALESCE(line,'') || ' ' || COALESCE(phone,'') || ' ' || COALESCE(items_text,'')) LIKE ?"); args.push('%' + q.replace(/[%_]/g, '') + '%'); }
      const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
      return { total: db.get(`SELECT COUNT(*) n FROM orders ${w}`, ...args).n, orders: db.all(`SELECT * FROM orders ${w} ORDER BY ts DESC LIMIT 300`, ...args).map(row) };
    }],
    order: ['staff', b => {
      const o = mustOrder(b.no);
      return { order: row(o), files: orders.links(o), events: db.all('SELECT ts, by, text FROM order_events WHERE no = ? ORDER BY id', o.no).map(e => ({ at: st(e.ts), by: e.by, text: e.text })), canConfirm: UNPAID.includes(o.status) };
    }],
    confirm: ['staff', async (b, me) => {
      const r = await orders.confirm(mustOrder(b.no).no, { amount: b.amount, note: b.note, by: me.name || me.username, send: b.deliver !== false });
      return r;
    }],
    setStatus: ['staff', async (b, me) => {
      const o = mustOrder(b.no), s = str(b.status, 30), by = me.name || me.username;
      if (!STATUSES.includes(s)) fail('สถานะไม่ถูกต้อง');
      if (s === 'ชำระแล้ว' && UNPAID.includes(o.status)) return { delivered: (await orders.confirm(o.no, { note: b.shopNote, by, send: !!b.deliver })).delivered };
      orders.update(o.no, { status: s, shop_note: str(b.shopNote, 500) });
      if (s !== o.status) orders.event(o.no, by, `เปลี่ยนสถานะเป็น ${s}`);
      db.log('ผู้ดูแล', `${o.no} เปลี่ยนสถานะเป็น ${s} (${by})`);
      return { delivered: s === 'ชำระแล้ว' && b.deliver ? await orders.deliver(o.no, by) : null };
    }],
    deliver: ['staff', async (b, me) => ({ result: await orders.deliver(mustOrder(b.no).no, me.name || me.username) })],
    verify: ['staff', async b => { const o = mustOrder(b.no); if (!o.charge_id) fail('คำสั่งซื้อนี้ไม่ได้ชำระผ่านแอปธนาคาร'); return { result: await orders.sync(o.charge_id) }; }],

    // ---------- แชท ----------
    chats: ['staff', () => ({
      rooms: db.all(`SELECT c.room, c.text AS last, c.sender AS "from", c.ts,
        (SELECT name FROM chats x WHERE x.room = c.room AND x.sender = 'ลูกค้า' AND x.name <> '' ORDER BY id DESC LIMIT 1) AS name,
        (SELECT contact FROM chats x WHERE x.room = c.room AND x.sender = 'ลูกค้า' AND x.contact <> '' ORDER BY id DESC LIMIT 1) AS contact,
        (SELECT COUNT(*) FROM chats x WHERE x.room = c.room AND x.sender = 'ลูกค้า' AND x.read = 0) AS unread
        FROM chats c WHERE c.id IN (SELECT MAX(id) FROM chats GROUP BY room) ORDER BY c.id DESC LIMIT 200`).map(r => ({ ...r, at: st(r.ts), name: r.name || '', contact: r.contact || '' })),
    })],
    thread: ['staff', b => {
      const room = cleanRoom(b.room);
      db.run("UPDATE chats SET read = 1 WHERE room = ? AND sender = 'ลูกค้า' AND read = 0", room);
      return { messages: db.all('SELECT * FROM (SELECT * FROM chats WHERE room = ? ORDER BY id DESC LIMIT 200) ORDER BY id', room).map(m => ({ at: st(m.ts), from: m.sender, text: m.text, name: m.sender === 'ลูกค้า' ? m.name : '', contact: m.contact, by: m.sender === 'ร้าน' ? m.name : '' })) };
    }],
    reply: ['staff', (b, me) => { chat.reply(b.room, b.text, me.name || me.username); return {}; }],

    // ---------- ลิงก์ไฟล์ Google Drive ----------
    files: ['staff', () => ({ files: db.products(true).filter(p => p.cat === 'material' || p._drive).map(p => ({ id: p.id, name: p.name, link: p._drive, cat: p.cat, active: p._active })) })],
    saveFiles: ['staff', (b, me) => {
      const list = Array.isArray(b.files) ? b.files.slice(0, 500) : [];
      db.tx(() => list.forEach(f => { const p = db.get('SELECT data FROM products WHERE id = ?', str(f.id, 60)); if (p) db.run('UPDATE products SET drive = ?, updated_ts = ? WHERE id = ?', linkOk(f.link, JSON.parse(p.data).name), Date.now(), str(f.id, 60)); }));
      db.log('ผู้ดูแล', `${me.username} บันทึกลิงก์ไฟล์ ${list.filter(f => f.link).length} รายการ`);
      return {};
    }],

    // ---------- สินค้า (โพสขายสินค้า) ----------
    products: ['staff', () => ({ products: db.products(true).map(p => ({ ...p, drive: p._drive, active: p._active, sort: p._sort, sold: db.get('SELECT COUNT(*) n FROM orders WHERE items LIKE ? AND status IN (\'ชำระแล้ว\',\'ส่งไฟล์แล้ว\',\'รอรับไฟล์\')', `%"id":"${p.id}"%`).n })) })],
    saveProduct: ['staff', (b, me) => {
      const x = b.product || {}, isNew = !!b.isNew;
      const id = str(x.id, 60).toLowerCase();
      if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(id)) fail('รหัสสินค้าใช้ได้เฉพาะ a-z 0-9 และ - (เช่น thai-p2-sheets)');
      const exists = db.get('SELECT id FROM products WHERE id = ?', id);
      if (isNew && exists) fail('มีรหัสสินค้านี้แล้ว');
      if (!isNew && !exists) fail('ไม่พบสินค้า');
      const cat = ['material', 'system', 'service'].includes(x.cat) ? x.cat : fail('หมวดสินค้าไม่ถูกต้อง');
      const name = str(x.name, 120) || fail('กรุณาใส่ชื่อสินค้า');
      const num = (v, label) => { if (v === '' || v == null) return undefined; const n = Number(v); if (!(n >= 0 && n < 1e7)) fail(label + ' ไม่ถูกต้อง'); return Math.round(n * 100) / 100; };
      const data = {
        cat, kind: KINDS.includes(x.kind) ? x.kind : (cat === 'material' ? 'sheet' : cat === 'system' ? 'system' : 'web'),
        subject: str(x.subject, 40) || 'ทั่วไป', levels: (Array.isArray(x.levels) ? x.levels : []).filter(l => LEVELS.includes(l)),
        color: /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color : '#ff6b57', name, short: str(x.short, 300),
        price: num(x.price, 'ราคา') ?? 0, was: num(x.was, 'ราคาเดิม'), format: str(x.format, 80), pages: str(x.pages, 40), badge: str(x.badge, 20),
        details: (Array.isArray(x.details) ? x.details : []).map(d => str(d, 200)).filter(Boolean).slice(0, 20),
        img: imgOk(x.img), demo: x.demo === 'coop' ? 'coop' : undefined, priceFrom: cat === 'service' ? (num(x.priceFrom, 'ราคาเริ่มต้น') || undefined) : undefined,
      };
      if (!data.levels.length) data.levels = ['all'];
      if (Array.isArray(x.plans) && x.plans.length) {
        data.plans = x.plans.slice(0, 6).map(p => ({ n: str(p.n, 40) || fail('กรุณาใส่ชื่อแพ็กเกจ'), p: num(p.p, 'ราคาแพ็กเกจ') ?? 0, d: str(p.d, 200) }));
        data.price = Math.min(...data.plans.map(p => p.p));
      }
      if (data.priceFrom) delete data.price;
      Object.keys(data).forEach(k => (data[k] === undefined || data[k] === '') && delete data[k]);
      const drive = linkOk(x.drive, name), active = x.active === false ? 0 : 1;
      const sort = Number.isFinite(Number(x.sort)) ? Number(x.sort) : (db.get('SELECT MAX(sort) m FROM products').m || 0) + 10;
      db.run(`INSERT INTO products (id, sort, active, data, drive, updated_ts) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET sort = excluded.sort, active = excluded.active, data = excluded.data, drive = excluded.drive, updated_ts = excluded.updated_ts`, id, sort, active, JSON.stringify(data), drive, Date.now());
      db.log('สินค้า', `${me.username} ${isNew ? 'เพิ่ม' : 'แก้ไข'}สินค้า ${id}`);
      return { id };
    }],
    deleteProduct: ['owner', (b, me) => {
      const id = str(b.id, 60);
      const used = db.get('SELECT 1 FROM orders WHERE items LIKE ? LIMIT 1', `%"id":"${id}"%`);
      if (used) { db.run('UPDATE products SET active = 0 WHERE id = ?', id); db.log('สินค้า', `${me.username} ซ่อนสินค้า ${id} (มีคำสั่งซื้ออยู่ จึงซ่อนแทนการลบ)`); return { hidden: true }; }
      db.run('DELETE FROM products WHERE id = ?', id); db.log('สินค้า', `${me.username} ลบสินค้า ${id}`);
      return { hidden: false };
    }],

    // ---------- โพสข่าว / โปรโมชัน ----------
    posts: ['staff', () => ({ posts: db.all('SELECT * FROM posts ORDER BY pinned DESC, ts DESC').map(p => ({ ...p, at: st(p.ts), pinned: !!p.pinned, published: !!p.published })) })],
    savePost: ['staff', (b, me) => {
      const x = b.post || {}, id = Number(x.id) || 0;
      const v = [str(x.title, 140) || fail('กรุณาใส่หัวข้อโพส'), str(x.body, 5000), imgOk(x.image), (/^#p-[a-z0-9-]+$/.test(x.link || '') ? x.link : linkOk(x.link)), str(x.link_text, 40), str(x.tag, 20), x.pinned ? 1 : 0, x.published === false ? 0 : 1];
      if (id) { if (!db.get('SELECT 1 FROM posts WHERE id = ?', id)) fail('ไม่พบโพส'); db.run('UPDATE posts SET title=?, body=?, image=?, link=?, link_text=?, tag=?, pinned=?, published=?, updated_ts=? WHERE id = ?', ...v, Date.now(), id); }
      else db.run('INSERT INTO posts (title, body, image, link, link_text, tag, pinned, published, ts, updated_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...v, Date.now(), Date.now());
      db.log('โพส', `${me.username} ${id ? 'แก้ไข' : 'สร้าง'}โพส “${v[0]}”`);
      return {};
    }],
    deletePost: ['staff', (b, me) => { db.run('DELETE FROM posts WHERE id = ?', Number(b.id) || 0); db.log('โพส', `${me.username} ลบโพส #${b.id}`); return {}; }],
    upload: ['staff', b => {
      const { buf, ext } = decodeImage(b.image, 4 * 1048576);
      const name = sha256(buf).slice(0, 24) + '.' + ext, dir = path.join(cfg.dataDir, 'uploads');
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(path.join(dir, name))) fs.writeFileSync(path.join(dir, name), buf);
      return { url: '/uploads/' + name };
    }],

    // ---------- คูปอง ----------
    coupons: ['staff', () => ({ coupons: db.all('SELECT * FROM coupons ORDER BY active DESC, code').map(c => ({ ...c, active: !!c.active })) })],
    saveCoupon: ['owner', (b, me) => {
      const x = b.coupon || {}, code = str(x.code, 30);
      if (!/^[\p{L}\p{N}_-]{3,30}$/u.test(code)) fail('รหัสคูปองใช้ตัวอักษรหรือตัวเลข 3–30 ตัว ไม่เว้นวรรค');
      const pct = Number(x.pct); if (!(pct > 0 && pct <= 100)) fail('ส่วนลดต้องอยู่ระหว่าง 1–100%');
      const exp = str(x.expires, 10); if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) fail('วันหมดอายุไม่ถูกต้อง');
      db.run(`INSERT INTO coupons (code, pct, max_uses, expires, active, note) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET pct = excluded.pct, max_uses = excluded.max_uses, expires = excluded.expires, active = excluded.active, note = excluded.note`,
        code, pct, Math.max(0, Math.floor(Number(x.max_uses) || 0)), exp, x.active === false ? 0 : 1, str(x.note, 100));
      db.log('คูปอง', `${me.username} บันทึกคูปอง ${code} ${pct}%`);
      return {};
    }],
    deleteCoupon: ['owner', (b, me) => { db.run('DELETE FROM coupons WHERE code = ?', str(b.code, 30)); db.log('คูปอง', `${me.username} ลบคูปอง ${b.code}`); return {}; }],

    // ---------- ตั้งค่าร้าน ----------
    settings: ['staff', () => ({ shop: db.shop(), server: { omise: omise.mode, mail: mail.ready, notify: cfg.notifyEmail, shopUrl: cfg.shopUrl } })],
    saveSettings: ['owner', (b, me) => {
      const x = b.shop || {}, out = {};
      for (const k of SETTING_KEYS) {
        if (!(k in x)) continue;
        if (k === 'sampleNote') out[k] = !!x[k];
        else if (k === 'bankPay') out[k] = x[k] === 'live' ? 'live' : 'off';
        else if (k === 'promptpay') { const v = str(x[k], 20).replace(/[^\d]/g, ''); if (v && !/^(0\d{9}|\d{13})$/.test(v)) fail('เลขพร้อมเพย์ต้องเป็นเบอร์มือถือ 10 หลัก หรือเลขบัตร 13 หลัก'); out[k] = v; }
        else if (k === 'lineUrl' || k === 'facebook') out[k] = linkOk(x[k]);
        else if (k === 'email') { const v = str(x[k], 120); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) fail('อีเมลร้านไม่ถูกต้อง'); out[k] = v; }
        else out[k] = str(x[k], k === 'address' ? 300 : 120);
      }
      if (out.name === '') fail('กรุณาใส่ชื่อร้าน');
      db.tx(() => Object.entries(out).forEach(([k, v]) => db.setting(k, v)));
      db.log('ตั้งค่า', `${me.username} แก้ไขข้อมูลร้าน`);
      return {};
    }],

    // ---------- ผู้ดูแล ----------
    admins: ['owner', () => ({ admins: db.all('SELECT id, username, name, role, active, last_login_ts FROM admins ORDER BY id').map(a => ({ ...a, active: !!a.active, lastLogin: st(a.last_login_ts) })) })],
    saveAdmin: ['owner', (b, me) => {
      const x = b.admin || {};
      if (!x.id) { auth.createAdmin({ username: x.username, password: x.password, name: x.name, role: x.role }); return {}; }
      const a = db.get('SELECT * FROM admins WHERE id = ?', Number(x.id)); if (!a) fail('ไม่พบผู้ดูแล');
      const role = x.role === 'owner' ? 'owner' : 'staff', active = x.active === false ? 0 : 1;
      if (a.id === me.id && (role !== 'owner' || !active)) fail('เปลี่ยนสิทธิ์หรือปิดบัญชีของตัวเองไม่ได้');
      db.run('UPDATE admins SET name = ?, role = ?, active = ? WHERE id = ?', str(x.name, 60) || a.username, role, active, a.id);
      if (!active) db.run('DELETE FROM sessions WHERE admin_id = ?', a.id);
      if (x.password) auth.setPassword(a.id, x.password);
      db.log('ผู้ดูแล', `${me.username} แก้ไขผู้ดูแล ${a.username}`);
      return {};
    }],
    deleteAdmin: ['owner', (b, me) => {
      const id = Number(b.id); if (id === me.id) fail('ลบบัญชีของตัวเองไม่ได้');
      db.run('DELETE FROM sessions WHERE admin_id = ?', id); db.run('DELETE FROM admins WHERE id = ?', id);
      db.log('ผู้ดูแล', `${me.username} ลบผู้ดูแล #${id}`); return {};
    }],
    password: ['staff', (b, me) => {
      const a = db.get('SELECT hash FROM admins WHERE id = ?', me.id);
      if (!ctx.checkPassword(String(b.current || ''), a.hash)) fail('รหัสผ่านปัจจุบันไม่ถูกต้อง');
      auth.setPassword(me.id, b.next);
      db.log('ผู้ดูแล', `${me.username} เปลี่ยนรหัสผ่าน`);
      return { relogin: true };
    }],

    // ---------- ระบบ ----------
    health: ['staff', async () => {
      const dir = path.join(cfg.dataDir, 'backups'), backups = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort() : [];
      const size = f => { try { return fs.statSync(f).size; } catch { return 0; } };
      return {
        server: true, omise: omise.mode, mail: mail.ready, notify: cfg.notifyEmail, shopUrl: cfg.shopUrl,
        webhook: cfg.shopUrl ? cfg.shopUrl + 'api/omise' : '/api/omise', trigger: true, checkEvery: cfg.checkEveryMin,
        lastBackup: backups.at(-1) || '', backups: backups.length, dbSize: size(path.join(cfg.dataDir, 'shop.db')),
        uptime: Math.round((Date.now() - started) / 1000), node: process.version,
        missingFiles: db.products(true).filter(p => p.cat === 'material' && p._active && !p._drive).length,
        logs: db.all('SELECT * FROM logs ORDER BY id DESC LIMIT 60').map(l => ({ at: st(l.ts), type: l.type, text: l.text })),
      };
    }],
    backup: ['owner', (b, me) => { const f = db.backup(path.join(cfg.dataDir, 'backups'), cfg.backupDays); db.log('ระบบ', `${me.username} สำรองข้อมูล ${path.basename(f)}`); return { file: path.basename(f) }; }],
    checkPending: ['staff', async () => ({ checked: await orders.checkPending() })],
  };
  return ops;
}
