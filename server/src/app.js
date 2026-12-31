// เว็บเซิร์ฟเวอร์: หน้าร้าน + /api + /data.js (สร้างจากฐานข้อมูล) + ไฟล์รูป
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { UserError, fail, str, limit, stamp } from './util.js';
import { openDb } from './db.js';
import { createMailer } from './mail.js';
import { createOmise } from './payments.js';
import { createOrders } from './orders.js';
import { createChat } from './chat.js';
import { createAuth, checkPassword, COOKIE } from './auth.js';
import { createAdminOps } from './admin.js';
import { ordersCsv } from './report.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'";
const PUBLIC = ['order', 'charge', 'status', 'chat', 'chatPoll', 'track', 'slip', 'coupon'];

export function createApp(cfg, deps = {}) {
  const db = openDb(cfg);
  const mail = createMailer(cfg, db, deps.mailTransport);
  const omise = createOmise(cfg);
  const orders = createOrders({ db, cfg, mail, omise });
  const chat = createChat({ db, mail });
  const auth = createAuth({ db, mail });
  const started = Date.now();
  const ops = createAdminOps({ db, cfg, orders, chat, auth, omise, mail, started, checkPassword });
  if (auth.ensureOwner(cfg)) db.log('ผู้ดูแล', `สร้างบัญชีเจ้าของร้าน ${cfg.adminUser} จากไฟล์ตั้งค่า`);

  const ipOf = req => (cfg.trustProxy && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',').pop().trim() : req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const httpsOf = req => req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted;
  const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
  const me = req => auth.session(cookies(req)[COOKIE]);

  function base(res, req) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), payment=(), camera=(self)');
    if (httpsOf(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }
  function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
    res.writeHead(code, { 'Content-Type': type, ...extra });
    res.end(body);
  }
  const json = (res, code, o, extra) => send(res, code, JSON.stringify(o), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store', ...extra });

  function readBody(req, max) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > max) { reject(new UserError('ข้อมูลใหญ่เกินไป')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  // ---------- /data.js: ข้อมูลร้าน สินค้า และโพส สำหรับหน้าเว็บ ----------
  function publicData() {
    const s = db.shop();
    const SHOP = { ...s, api: '/api', backend: 'server', bankPay: s.bankPay === 'live' && omise.mode ? 'live' : 'off', coupons: {}, demoCoopOne: fs.existsSync(path.join(cfg.siteDir, 'coopone', 'index.html')) ? 'coopone/' : '' };
    const PRODUCTS = db.products().map(({ _active, _drive, _sort, ...p }) => p);
    const POSTS = db.all('SELECT id, title, body, image, link, link_text, tag, pinned, ts FROM posts WHERE published = 1 ORDER BY pinned DESC, ts DESC LIMIT 30').map(({ ts, ...p }) => ({ ...p, at: stamp(ts), pinned: !!p.pinned }));
    const j = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return `// สร้างจากฐานข้อมูลร้าน (แก้ไขได้ที่หน้าแอดมิน)\nwindow.SHOP = ${j(SHOP)};\nwindow.PRODUCTS = ${j(PRODUCTS)};\nwindow.POSTS = ${j(POSTS)};\n`;
  }

  // ---------- /api ----------
  async function api(req, res) {
    const ip = ipOf(req);
    let b;
    try {
      limit('api:' + ip, 300, 60);
      const raw = await readBody(req, 6 * 1048576);
      try { b = JSON.parse(raw); } catch { fail('ข้อมูลไม่ถูกต้อง'); }
      if (!b || typeof b !== 'object') fail('ข้อมูลไม่ถูกต้อง');
      if (req.url.startsWith('/api/omise') || b.object === 'event') return json(res, 200, { ok: true, ...(await orders.webhook(b)) });
      if (b.action === 'admin') return await adminApi(req, res, b, ip);
      if (!PUBLIC.includes(b.action)) fail('ไม่รู้จักคำสั่ง');
      if (b.action !== 'slip' && raw.length > 65536) fail('ข้อมูลใหญ่เกินไป');
      const fn = { order: orders.create, charge: orders.charge, status: orders.status, chat: chat.send, chatPoll: chat.poll, track: orders.track, slip: orders.slip, coupon: orders.couponCheck }[b.action];
      return json(res, 200, { ok: true, ...(await fn(b, ip)) });
    } catch (e) { return error(res, e, b); }
  }
  function error(res, e, b) {
    if (!(e instanceof UserError)) { db.log('ข้อผิดพลาด', `${b && (b.action + (b.op ? '/' + b.op : '')) || ''}: ${e.stack || e}`); console.error(e); }
    return json(res, e instanceof UserError ? 400 : 500, { ok: false, error: e instanceof UserError ? e.message : 'ระบบขัดข้อง กรุณาลองใหม่' + (e.message && e.message.startsWith('Omise:') ? ' (' + e.message + ')' : '') });
  }
  function sameOrigin(req) {
    const o = req.headers.origin; if (!o) return true;
    try { return new URL(o).host === req.headers.host; } catch { return false; }
  }
  async function adminApi(req, res, b, ip) {
    if (req.headers['x-kjf'] !== '1' || !sameOrigin(req)) fail('คำขอไม่ถูกต้อง');
    limit('admin:' + ip, 240, 60);
    const secure = httpsOf(req) ? '; Secure' : '';
    if (b.op === 'login') {
      limit('login:' + ip, 20, 600);
      const r = await auth.login(b.username, b.password, ip);
      return json(res, 200, { ok: true, admin: r.admin, features: (await ops.me[1]({}, r.admin)).features }, { 'Set-Cookie': `${COOKIE}=${r.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${secure}` });
    }
    const a = me(req);
    if (!a) return json(res, 200, { ok: false, auth: false, error: 'กรุณาเข้าสู่ระบบ' });
    if (b.op === 'logout') { auth.logout(a.token); return json(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}` }); }
    const op = Object.hasOwn(ops, b.op) && ops[b.op];
    if (!op) fail('ไม่รู้จักคำสั่ง');
    if (op[0] === 'owner' && a.role !== 'owner') fail('คำสั่งนี้สำหรับเจ้าของร้านเท่านั้น');
    if (b.op !== 'upload' && JSON.stringify(b).length > 262144) fail('ข้อมูลใหญ่เกินไป');
    const r = await op[1](b, a);
    return json(res, 200, { ok: true, ...r }, r && r.relogin ? { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}` } : undefined);
  }

  // ---------- ไฟล์ ----------
  function file(res, req, full, cache) {
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) return notFound(res, req);
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, ...(ext === '.html' ? { 'Content-Security-Policy': CSP } : {}) });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(full).pipe(res);
    });
  }
  function notFound(res, req) {
    const p = path.join(cfg.siteDir, '404.html');
    if (fs.existsSync(p)) { res.writeHead(404, { 'Content-Type': TYPES['.html'], 'Content-Security-Policy': CSP, 'Cache-Control': 'no-cache' }); return req.method === 'HEAD' ? res.end() : fs.createReadStream(p).pipe(res); }
    send(res, 404, 'ไม่พบหน้านี้', TYPES['.txt']);
  }
  function inside(root, rel) {
    const full = path.resolve(root, '.' + rel);
    return full === root || full.startsWith(root + path.sep) ? full : null;
  }
  function staticFile(req, res, pathname) {
    if (pathname.split('/').some(s => s.startsWith('.') && s !== '.well-known')) return notFound(res, req);
    if (pathname.startsWith('/uploads/')) {
      const f = inside(path.join(cfg.dataDir, 'uploads'), pathname.slice(8));
      return f ? file(res, req, f, 'public, max-age=31536000, immutable') : notFound(res, req);
    }
    let rel = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const full = inside(cfg.siteDir, rel);
    if (!full) return notFound(res, req);
    if (!path.extname(full) && fs.existsSync(full) && fs.statSync(full).isDirectory()) { res.writeHead(301, { Location: pathname + '/' }); return res.end(); }
    const ext = path.extname(full);
    const versioned = /[?&]v=/.test(req.url);
    file(res, req, full, ext === '.html' || ext === '.webmanifest' || ext === '.txt' || ext === '.xml' ? 'no-cache' : versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
  }

  // ---------- เส้นทางสำหรับแอดมิน (GET) ----------
  function adminGet(req, res, url) {
    const a = me(req);
    if (!a) return send(res, 401, 'กรุณาเข้าสู่ระบบ', TYPES['.txt']);
    if (url.pathname === '/api/admin/slip') {
      const o = orders.find(str(url.searchParams.get('no'), 30));
      if (!o || !o.slip) return send(res, 404, 'ไม่พบสลิป', TYPES['.txt']);
      const f = inside(path.join(cfg.dataDir, 'slips'), '/' + o.slip);
      return f ? file(res, req, f, 'private, no-store') : send(res, 404, '', TYPES['.txt']);
    }
    if (url.pathname === '/api/admin/export.csv') {
      const csv = ordersCsv(db, str(url.searchParams.get('from'), 10), str(url.searchParams.get('to'), 10));
      db.log('ผู้ดูแล', `${a.username} ส่งออกคำสั่งซื้อเป็น CSV`);
      return send(res, 200, csv, 'text/csv; charset=utf-8', { 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="orders-${url.searchParams.get('from') || 'all'}-${url.searchParams.get('to') || 'now'}.csv"` });
    }
    if (url.pathname === '/api/admin/backup' && a.role === 'owner') {
      const f = db.backup(path.join(cfg.dataDir, 'backups'), cfg.backupDays);
      db.log('ระบบ', `${a.username} ดาวน์โหลดไฟล์สำรองข้อมูล`);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${path.basename(f)}"` });
      return fs.createReadStream(f).pipe(res);
    }
    send(res, 404, 'ไม่พบ', TYPES['.txt']);
  }

  const server = http.createServer(async (req, res) => {
    base(res, req);
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'bad request', TYPES['.txt']); }
    const p = decodeURIComponent(url.pathname);
    try {
      if (req.method === 'POST' && (p === '/api' || p === '/api/omise')) return await api(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed', TYPES['.txt'], { Allow: 'GET, HEAD, POST' });
      if (p === '/api' || p === '/api/health') return json(res, 200, { ok: true, service: 'kruthaijaifoo', time: new Date().toISOString() });
      if (p.startsWith('/api/admin/')) return adminGet(req, res, url);
      if (p === '/data.js') return send(res, 200, publicData(), TYPES['.js'], { 'Cache-Control': 'no-cache' });
      return staticFile(req, res, p);
    } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, 'server error', TYPES['.txt']); }
  });
  server.headersTimeout = 20000; server.requestTimeout = 60000;

  // ---------- งานเบื้องหลัง ----------
  const timers = [];
  function startJobs() {
    timers.push(setInterval(() => orders.checkPending().catch(e => db.log('ตรวจยอด', e.message)), cfg.checkEveryMin * 60e3));
    const backup = () => { try { db.backup(path.join(cfg.dataDir, 'backups'), cfg.backupDays); } catch (e) { db.log('ระบบ', 'สำรองข้อมูลไม่สำเร็จ: ' + e.message); } };
    backup(); timers.push(setInterval(backup, 24 * 3600e3));
    timers.forEach(t => t.unref());
  }
  function close() { timers.forEach(clearInterval); server.close(); db.close(); }
  return { server, db, orders, auth, ops, startJobs, close };
}
