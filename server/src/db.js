// ฐานข้อมูล SQLite (มากับ Node.js 22 ไม่ต้องติดตั้งเพิ่ม)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { day } from './util.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS orders (
  no TEXT PRIMARY KEY, ts INTEGER NOT NULL, updated_ts INTEGER NOT NULL,
  name TEXT, school TEXT, email TEXT, line TEXT, phone TEXT,
  items TEXT NOT NULL, items_text TEXT, subtotal REAL, discount REAL, total REAL NOT NULL, coupon TEXT,
  method TEXT, status TEXT NOT NULL, charge_id TEXT, note TEXT, shop_note TEXT,
  access_key TEXT NOT NULL, slip TEXT, paid_ts INTEGER, paid_amount REAL, confirmed_by TEXT, delivered_ts INTEGER
);
CREATE INDEX IF NOT EXISTS orders_ts ON orders(ts);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS orders_charge ON orders(charge_id);
CREATE TABLE IF NOT EXISTS order_events (id INTEGER PRIMARY KEY, no TEXT NOT NULL, ts INTEGER NOT NULL, by TEXT, text TEXT);
CREATE INDEX IF NOT EXISTS order_events_no ON order_events(no);
CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL, drive TEXT NOT NULL DEFAULT '', updated_ts INTEGER);
CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT, image TEXT, link TEXT, link_text TEXT, tag TEXT, pinned INTEGER DEFAULT 0, published INTEGER DEFAULT 1, ts INTEGER NOT NULL, updated_ts INTEGER);
CREATE TABLE IF NOT EXISTS coupons (code TEXT PRIMARY KEY COLLATE NOCASE, pct REAL NOT NULL, max_uses INTEGER DEFAULT 0, used INTEGER DEFAULT 0, expires TEXT DEFAULT '', active INTEGER DEFAULT 1, note TEXT);
CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, room TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, name TEXT, contact TEXT, read INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS chats_room ON chats(room, id);
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE NOT NULL, name TEXT, hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff', active INTEGER DEFAULT 1, created_ts INTEGER, last_login_ts INTEGER);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, admin_id INTEGER NOT NULL, created_ts INTEGER NOT NULL, seen_ts INTEGER NOT NULL, ip TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, type TEXT, text TEXT);
`;

// ข้อมูลร้านที่แก้ได้จากหน้าแอดมิน (ค่าเริ่มต้นมาจาก shop/data.js)
export const SETTING_KEYS = ['name', 'tagline', 'promptpay', 'promptpayName', 'line', 'lineUrl', 'email', 'phone', 'ownerName', 'address', 'facebook', 'hours', 'bankPay', 'sampleNote'];

export function openDb(cfg) {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(cfg.dataDir, 'shop.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const q = (sql) => db.prepare(sql);
  const api = {
    raw: db,
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    run: (sql, ...a) => q(sql).run(...a),
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    log(type, text) { try { q('INSERT INTO logs (ts, type, text) VALUES (?, ?, ?)').run(Date.now(), type, String(text).slice(0, 2000)); } catch { } },
    setting(key, val) {
      if (val === undefined) { const r = q('SELECT value FROM settings WHERE key = ?').get(key); return r ? JSON.parse(r.value) : undefined; }
      q('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(val));
    },
    shop() { const o = {}; for (const r of q('SELECT key, value FROM settings').all()) if (SETTING_KEYS.includes(r.key)) o[r.key] = JSON.parse(r.value); return o; },
    products(all = false) {
      return q(`SELECT * FROM products ${all ? '' : 'WHERE active = 1'} ORDER BY sort, id`).all().map(r => ({ ...JSON.parse(r.data), id: r.id, _active: !!r.active, _drive: r.drive, _sort: r.sort }));
    },
    backup(dir, keep) {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `shop-${day(Date.now())}.db`);
      if (fs.existsSync(file)) fs.rmSync(file);
      db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
      const old = fs.readdirSync(dir).filter(f => /^shop-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -keep);
      old.forEach(f => fs.rmSync(path.join(dir, f)));
      return file;
    },
    close() { db.close(); },
  };
  seed(api, cfg);
  return api;
}

// ครั้งแรก: นำสินค้า คูปอง และข้อมูลร้านจาก shop/data.js เข้าฐานข้อมูล
function seed(db, cfg) {
  if (db.setting('seeded')) return;
  let SHOP = {}, PRODUCTS = [];
  if (fs.existsSync(cfg.seedFile)) {
    const ctx = { window: {} };
    vm.runInNewContext(fs.readFileSync(cfg.seedFile, 'utf8'), ctx, { timeout: 1000 });
    SHOP = ctx.window.SHOP || {}; PRODUCTS = ctx.window.PRODUCTS || [];
  }
  db.tx(() => {
    for (const k of SETTING_KEYS) if (SHOP[k] !== undefined) db.setting(k, SHOP[k]);
    if (SHOP.bankPay === 'demo') db.setting('bankPay', 'off'); // บนเซิร์ฟเวอร์จริง ใช้ live หรือ off
    PRODUCTS.forEach((p, i) => {
      const { id, ...data } = p;
      db.run('INSERT OR IGNORE INTO products (id, sort, active, data, drive, updated_ts) VALUES (?, ?, 1, ?, \'\', ?)', id, i * 10, JSON.stringify(data), Date.now());
    });
    for (const [code, pct] of Object.entries(SHOP.coupons || {})) db.run('INSERT OR IGNORE INTO coupons (code, pct) VALUES (?, ?)', code, pct);
    db.setting('seeded', true);
  });
  db.log('ระบบ', `เริ่มฐานข้อมูลใหม่: สินค้า ${PRODUCTS.length} รายการ`);
}
