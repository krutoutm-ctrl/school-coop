// ผู้ดูแล: รหัสผ่าน (scrypt) เซสชันในคุกกี้ HttpOnly และการล็อกเมื่อใส่รหัสผิด
import crypto from 'node:crypto';
import { fail, str, rand, sha256 } from './util.js';

const IDLE = 12 * 3600e3, MAX_AGE = 7 * 864e5;
export const COOKIE = 'kjf_admin';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
export function checkPassword(pw, stored) {
  const [alg, s, h] = String(stored).split('$');
  if (alg !== 'scrypt' || !s || !h) return false;
  const want = Buffer.from(h, 'base64');
  const got = crypto.scryptSync(String(pw), Buffer.from(s, 'base64'), want.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(got, want);
}
export function validPassword(pw) {
  pw = String(pw || '');
  if (pw.length < 10) fail('รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร');
  if (pw.length > 200) fail('รหัสผ่านยาวเกินไป');
  if (/^(.)\1+$/.test(pw) || /^(1234567890|0123456789|password)/i.test(pw)) fail('รหัสผ่านเดาง่ายเกินไป');
  return pw;
}
const validUser = u => { u = str(u, 40).toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(u)) fail('ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3–40 ตัว'); return u; };

export function createAuth({ db, mail }) {
  const fails = new Map(); // key -> { n, until }
  const locked = k => { const f = fails.get(k); return f && f.n >= (k.startsWith('u:') ? 5 : 15) && f.until > Date.now(); };
  const bump = k => { const f = fails.get(k); const n = f && f.until > Date.now() ? f.n + 1 : 1; fails.set(k, { n, until: Date.now() + 15 * 60e3 }); return n; };

  function createAdmin({ username, password, name, role = 'staff' }) {
    const u = validUser(username);
    if (db.get('SELECT 1 FROM admins WHERE username = ?', u)) fail('มีชื่อผู้ใช้นี้แล้ว');
    db.run('INSERT INTO admins (username, name, hash, role, created_ts) VALUES (?, ?, ?, ?, ?)', u, str(name, 60) || u, hashPassword(validPassword(password)), role === 'owner' ? 'owner' : 'staff', Date.now());
    db.log('ผู้ดูแล', `เพิ่มผู้ดูแล ${u} (${role})`);
    return db.get('SELECT id, username, role FROM admins WHERE username = ?', u);
  }
  function setPassword(id, password) {
    db.run('UPDATE admins SET hash = ? WHERE id = ?', hashPassword(validPassword(password)), id);
    db.run('DELETE FROM sessions WHERE admin_id = ?', id); // ออกจากระบบทุกเครื่อง
  }
  async function login(username, password, ip) {
    const u = str(username, 40).toLowerCase();
    if (locked('u:' + u) || locked('ip:' + ip)) fail('ใส่รหัสผิดหลายครั้ง ระบบล็อกไว้ 15 นาที');
    const a = db.get('SELECT * FROM admins WHERE username = ? AND active = 1', u);
    const ok = a ? checkPassword(String(password || '').slice(0, 200), a.hash) : (checkPassword('x', 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(86)), false);
    if (!ok) {
      const n = bump('u:' + u); bump('ip:' + ip);
      db.log('ผู้ดูแล', `เข้าสู่ระบบไม่สำเร็จ ${u || '-'} จาก ${ip} (ครั้งที่ ${n})`);
      if (n === 5) mail.notify('มีการใส่รหัสผู้ดูแลผิด 5 ครั้ง', `ชื่อผู้ใช้ ${u} จาก IP ${ip}\nระบบล็อกการเข้าสู่ระบบไว้ 15 นาที`);
      await new Promise(r => setTimeout(r, 600));
      fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    fails.delete('u:' + u);
    const token = rand(32), now = Date.now();
    db.run('INSERT INTO sessions (token, admin_id, created_ts, seen_ts, ip) VALUES (?, ?, ?, ?, ?)', sha256(token), a.id, now, now, ip);
    db.run('UPDATE admins SET last_login_ts = ? WHERE id = ?', now, a.id);
    db.run('DELETE FROM sessions WHERE seen_ts < ? OR created_ts < ?', now - IDLE, now - MAX_AGE);
    db.log('ผู้ดูแล', `${a.username} เข้าสู่ระบบจาก ${ip}`);
    return { token, admin: pub(a) };
  }
  function session(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const now = Date.now(), t = sha256(token);
    const s = db.get('SELECT s.*, a.username, a.name, a.role, a.active FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token = ?', t);
    if (!s || !s.active || s.seen_ts < now - IDLE || s.created_ts < now - MAX_AGE) { if (s) db.run('DELETE FROM sessions WHERE token = ?', t); return null; }
    if (now - s.seen_ts > 60e3) db.run('UPDATE sessions SET seen_ts = ? WHERE token = ?', now, t);
    return { id: s.admin_id, username: s.username, name: s.name, role: s.role, token: t };
  }
  const logout = t => db.run('DELETE FROM sessions WHERE token = ?', t);
  const pub = a => ({ id: a.id, username: a.username, name: a.name, role: a.role });
  function ensureOwner(cfg) {
    if (db.get('SELECT 1 FROM admins LIMIT 1')) return false;
    if (!cfg.adminUser || !cfg.adminPassword) return false;
    createAdmin({ username: cfg.adminUser, password: cfg.adminPassword, role: 'owner', name: 'เจ้าของร้าน' });
    return true;
  }
  return { createAdmin, setPassword, login, session, logout, ensureOwner, validUser };
}
