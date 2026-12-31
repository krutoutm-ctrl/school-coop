// ===== หลังร้าน ครูไทยใจฟู =====
// เซิร์ฟเวอร์ของร้าน (server/) -> เข้าสู่ระบบด้วยชื่อผู้ใช้ + คุกกี้ปลอดภัย และใช้ได้ทุกเมนู
// Apps Script (gas/Code.gs) -> รหัสผู้ดูแลอย่างเดียว ใช้ได้เฉพาะเมนูพื้นฐาน
// ยังไม่ได้เชื่อมระบบหลังบ้าน -> โหมดตัวอย่าง ข้อมูลสมมติในเบราว์เซอร์
{
const S = window.SHOP || {}, P = window.PRODUCTS || [];
const SERVER = S.backend === 'server';
const API = SERVER ? (S.api || '/api') : (S.api || S.payApi || S.chatApi || S.orderWebhook || '');
const DEMO = !API;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = n => { n = Number(n) || 0; const f = n % 1 ? 2 : 0; return n.toLocaleString('th-TH', { minimumFractionDigits: f, maximumFractionDigits: f }); };
const STATUSES = ['รอชำระเงิน', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ', 'ยกเลิก', 'คืนเงินแล้ว'];
const UNPAID = ['รอชำระเงิน', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ'];
const pillCls = s => ({ 'รอชำระเงิน': 'wait', 'ตรวจสอบยอด': 'wait', 'รอรับไฟล์': 'wait', 'ชำระแล้ว': 'paid', 'ส่งไฟล์แล้ว': 'done', 'ชำระไม่สำเร็จ': 'bad', 'ยกเลิก': 'bad', 'คืนเงินแล้ว': 'bad' }[s] || '');
const pill = s => `<span class="pill ${pillCls(s)}">${esc(s)}</span>`;
const CATS = { material: 'สื่อการสอน', system: 'ระบบโรงเรียน', service: 'บริการ' };
const LV = { k: 'อนุบาล', p1: 'ป.1–3', p4: 'ป.4–6', m1: 'ม.1–3', m4: 'ม.4–6', all: 'ทุกระดับ' };
const KINDS = { sheet: 'ใบงาน', slides: 'สไลด์', game: 'เกม/บัตรคำ', exam: 'ข้อสอบ', plan: 'แผนการสอน', poster: 'ป้าย/ตกแต่ง', system: 'ระบบ', web: 'เว็บไซต์' };
const z = n => String(n).padStart(2, '0');
// ใช้เวลาประเทศไทยเสมอ ให้ตรงกับเซิร์ฟเวอร์ ไม่ว่าเครื่องจะตั้งเขตเวลาไว้อย่างไร
const bkk = d => new Date(d.getTime() + 7 * 3600e3);
const utcYmd = t => `${t.getUTCFullYear()}-${z(t.getUTCMonth() + 1)}-${z(t.getUTCDate())}`;
const ymd = d => utcYmd(bkk(d));
const thDate = s => { const [y, m, d] = String(s).split('-').map(Number); return y ? `${d} ${['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][m - 1]} ${String(y + 543).slice(2)}` : ''; };

// ไอคอนเมนู (เส้น 24×24)
const IC = {
  dash: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z', report: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  confirm: 'M20 7 9.5 17.5 4 12', orders: 'M6 3h12l2 4v13H4V7zM4 7h16M9 11h6', chats: 'M4 5h16v11H9l-5 4z',
  products: 'M3 8 12 3l9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8', files: 'M8 3h7l5 5v13H8zM15 3v5h5M4 7v14h11', posts: 'M4 4h16v12H4zM4 20h10M7 8h10M7 12h6',
  coupons: 'M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3zM9 4v16', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-2V4h-4v2L9 8 7 7 5 11l2 1v0l-2 1 2 4 2-1 2 2v2h4v-2l2-2 2 1 2-4z',
  admins: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3', system: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const NAV = [
  ['ภาพรวม', [['dash', 'แดชบอร์ด'], ['report', 'สรุปยอด', 'report']]],
  ['งานขาย', [['confirm', 'รอยืนยันยอด', 'confirm', 'bConfirm'], ['orders', 'คำสั่งซื้อ', '', 'bTodo'], ['chats', 'แชท', '', 'bChat']]],
  ['ร้านค้า', [['products', 'สินค้า', 'products'], ['files', 'ลิงก์ Google Drive', '', 'bFiles'], ['posts', 'โพสข่าว/โปรโมชัน', 'posts'], ['coupons', 'คูปอง', 'coupons']]],
  ['ระบบ', [['settings', 'ตั้งค่าร้าน', 'settings'], ['admins', 'ผู้ดูแล', 'admins', '', 'owner'], ['system', 'สุขภาพระบบ']]],
];
// ตัวอักษรย่อของชื่อ: ข้ามคำว่า ครู และสระหน้า เช่น เจ้าของร้าน -> จ
const initial = n => (String(n).replace(/^ครู\s*/, '').replace(/^[เแโใไ\s]+/, '') || 'ค').slice(0, 1).toUpperCase();
let FEAT = DEMO ? ['report', 'products', 'posts', 'coupons', 'settings', 'confirm', 'slip', 'admins', 'export'] : [];
let ME = { name: 'ผู้ดูแล', role: 'owner' };
const has = f => !f || FEAT.includes(f);

// ---------- เชื่อมต่อ ----------
let token = '';
try { token = sessionStorage.getItem('kjf-admin') || ''; } catch { }
async function call(op, data = {}) {
  if (DEMO) return mock(op, data);
  const r = await fetch(API, SERVER
    ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-KJF': '1' }, body: JSON.stringify({ action: 'admin', op, ...data }) }
    : { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'admin', op, token, ...data }) });
  let j; try { j = await r.json(); } catch { throw new Error('เชื่อมต่อระบบหลังบ้านไม่สำเร็จ'); }
  if (j.auth === false) { setToken(''); stopTimers(); showLogin(op === 'me' ? '' : j.error); throw new Error(j.error); }
  if (!j.ok) throw new Error(j.error || 'เกิดข้อผิดพลาด');
  return j;
}
function setToken(t) { token = t; try { t ? sessionStorage.setItem('kjf-admin', t) : sessionStorage.removeItem('kjf-admin'); } catch { } }
let tt;
function toast(m, bad) { const t = $('toast'); t.textContent = m; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
async function run(btn, fn) {
  const label = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'กำลังทำงาน...'; }
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
}
const load = (op, d) => call(op, d).catch(e => (toast(e.message, true), null));
const fileUrl = (p, q) => (DEMO ? '#' : (API.replace(/\/api$/, '') || '') + p + (q ? '?' + new URLSearchParams(q) : ''));

// ย่อรูปก่อนอัปโหลด (กว้าง/สูงไม่เกิน max px)
async function shrink(file, max = 1600) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('ใช้ได้เฉพาะรูป JPG PNG หรือ WEBP');
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

// ---------- เข้าสู่ระบบ ----------
if (!SERVER && !DEMO) { $('user').hidden = true; $('userLbl').hidden = true; }
function showLogin(err = '') { $('shell').hidden = true; $('login').hidden = false; $('loginErr').textContent = err || ''; $('pw').value = ''; ($('user').hidden || $('user').value ? $('pw') : $('user')).focus(); }
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('loginBtn'); btn.disabled = true; $('loginErr').textContent = '';
  try {
    let r;
    if (DEMO) r = await mock('login');
    else if (SERVER) r = await (await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-KJF': '1' }, body: JSON.stringify({ action: 'admin', op: 'login', username: $('user').value.trim(), password: $('pw').value }) })).json();
    else r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'admin', op: 'login', password: $('pw').value }) })).json();
    if (!r.ok) throw new Error(r.error);
    if (r.token) setToken(r.token);
    if (r.admin) ME = r.admin; if (r.features) FEAT = r.features;
    $('pw').value = ''; start();
  } catch (err) { $('loginErr').textContent = err.message || 'เข้าสู่ระบบไม่สำเร็จ'; }
  btn.disabled = false;
};
$('logout').onclick = async () => { try { await call('logout'); } catch { } setToken(''); stopTimers(); showLogin(); };

// ---------- โครงหน้า ----------
const VIEWS = NAV.flatMap(([g, items]) => items.map(([id, label, feat, badge, role]) => ({ id, label, feat, badge, role, group: g })));
const visible = v => has(v.feat) && (!v.role || ME.role === v.role);
function buildNav() {
  $('tabs').innerHTML = NAV.map(([g, items]) => {
    const vs = items.map(([id]) => VIEWS.find(v => v.id === id)).filter(visible);
    return vs.length ? `<div class="ngroup"><small>${g}</small>${vs.map(v => `<a href="#${v.id}" data-v="${v.id}">${icon(v.id)}<span>${v.label}</span>${v.badge ? `<i id="${v.badge}" hidden></i>` : ''}</a>`).join('')}</div>` : '';
  }).join('');
  $('meName').textContent = ME.name || ME.username || 'ผู้ดูแล';
  const role = ME.role === 'owner' ? 'เจ้าของร้าน' : 'พนักงาน';
  $('meRole').textContent = role === $('meName').textContent ? (ME.username || '') : role;
  $('meAva').textContent = initial($('meName').textContent);
  $('sideShop').textContent = S.name || 'ครูไทยใจฟู';
  $('oCsv').hidden = !has('export');
}
const menu = open => { $('side').classList.toggle('open', open); $('scrim').hidden = !open; $('menuBtn').setAttribute('aria-expanded', open); };
$('menuBtn').onclick = () => menu(!$('side').classList.contains('open'));
$('scrim').onclick = () => menu(false);

let view = '', chatTimer = null, badgeTimer = null;
function stopTimers() { clearInterval(chatTimer); clearInterval(badgeTimer); }
function start() {
  $('login').hidden = true; $('shell').hidden = false;
  buildNav(); route();
  refreshBadges(); clearInterval(badgeTimer); badgeTimer = setInterval(refreshBadges, 60000);
}
const LOADERS = {};
function route() {
  const h = location.hash.slice(1), v = VIEWS.find(x => x.id === h && visible(x)) || VIEWS[0];
  view = v.id; menu(false);
  VIEWS.forEach(x => { $('v-' + x.id).hidden = x.id !== v.id; });
  document.querySelectorAll('.tabs a').forEach(a => a.dataset.v === v.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('viewTitle').textContent = v.label; $('crumbGroup').textContent = v.group;
  document.title = v.label + ' · หลังร้าน ' + (S.name || '');
  clearInterval(chatTimer);
  LOADERS[v.id]();
  if (v.id === 'chats') chatTimer = setInterval(() => loadChats(true), 10000);
  scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (!$('shell').hidden) route(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-reload]')) route();
  const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close();
  if (e.target.tagName === 'DIALOG') e.target.close();
  const sl = e.target.closest('[data-slip]'); if (sl) { e.preventDefault(); $('imgView').src = sl.dataset.slip; $('img').showModal(); }
  const on = e.target.closest('[data-open]'); if (on) { e.preventDefault(); openOrder(on.dataset.open); }
});
async function refreshBadges() {
  try {
    const d = await call('dashboard');
    const set = (id, n) => { const el = $(id); if (el) { el.hidden = !n; el.textContent = n; } };
    const w = (d.waiting || []).length;
    set('bTodo', d.todo); set('bChat', d.unread); set('bConfirm', w >= 8 ? '8+' : w); set('bFiles', d.missingFiles);
  } catch { }
}

// ---------- ภาพรวม ----------
const kpi = (label, value, sub, opt = {}) => `<${opt.href ? `a href="${opt.href}"` : 'div'} class="kpi${opt.hot ? ' hot' : ''}${opt.tone ? ' ' + opt.tone : ''}"><span>${label}</span><b>${value}</b><small>${sub}</small></${opt.href ? 'a' : 'div'}>`;
function bars(el, days, long) {
  const max = Math.max(1, ...days.map(x => x.v)), last = days.length - 1, today = ymd(new Date());
  el.style.setProperty('--n', days.length);
  el.innerHTML = days.map((x, i) => `<div class="${x.d === today || (!long && i === last) ? 'today' : ''}" title="${esc(thDate(x.d))} ฿${baht(x.v)}${x.n != null ? ' · ' + x.n + ' คำสั่งซื้อ' : ''}"><em>${x.v && days.length <= 16 ? Math.round(x.v).toLocaleString('th-TH') : ''}</em><i style="height:${Math.max(x.v ? 4 : 1.5, (x.v / max) * 86)}%"></i><small>${days.length > 16 && i % Math.ceil(days.length / 12) ? '' : esc(String(Number(x.d.slice(8))))}</small></div>`).join('');
}
function waitCard(o) {
  return `<div class="witem"><div><b>${esc(o['ชื่อ'])}</b><small>${esc(o['เลขคำสั่งซื้อ'])} · ${esc(o['เวลา'])}</small></div><span class="amt">฿${baht(o['ยอดชำระ'])}</span>${o['สลิป'] ? `<span class="pill paid">มีสลิป</span>` : '<span class="pill">ยังไม่ส่งสลิป</span>'}<button type="button" class="outline sm" data-open="${esc(o['เลขคำสั่งซื้อ'])}">ตรวจ</button></div>`;
}
LOADERS.dash = async () => {
  const d = await load('dashboard'); if (!d) return;
  const h = bkk(new Date()).getUTCHours();
  $('hello').textContent = `${h < 12 ? 'สวัสดีตอนเช้า' : h < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'} ${ME.name || ''}`.trim();
  $('today').textContent = new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });
  const w = d.waiting || [];
  $('helloCta').hidden = !w.length || !has('confirm');
  $('helloCta').textContent = `ยืนยันยอดที่รออยู่ (${w.length})`;
  $('dashAlert').hidden = !d.missingFiles;
  $('dashAlert').innerHTML = d.missingFiles ? `สินค้า ${d.missingFiles} รายการยังไม่มีลิงก์ Google Drive ระบบจะยังส่งไฟล์ให้ลูกค้าไม่ได้ <a href="#files">ใส่ลิงก์</a>` : '';
  $('kpis').innerHTML = [
    kpi('ยอดขายวันนี้', '฿' + baht(d.today), 'ที่ยืนยันยอดแล้ว', { tone: 't1' }),
    kpi('ยอดขายเดือนนี้', '฿' + baht(d.month), `ชำระแล้วทั้งหมด ${d.paidCount} คำสั่งซื้อ`, { tone: 't2' }),
    kpi('รอยืนยันยอด', w.length, w.filter(o => o['สลิป']).length + ' รายการส่งสลิปแล้ว', { hot: w.length > 0, href: has('confirm') ? '#confirm' : '#orders' }),
    kpi('แชทยังไม่อ่าน', d.unread, 'ห้องที่ลูกค้ารอคำตอบ', { hot: d.unread > 0, href: '#chats' }),
  ].join('');
  bars($('chart'), d.days);
  const cmax = Math.max(1, ...Object.values(d.count));
  $('statusBars').innerHTML = STATUSES.filter(s => d.count[s]).map(s => `<div class="sbar"><span>${pill(s)}</span><div><i class="${pillCls(s)}" style="width:${d.count[s] / cmax * 100}%"></i></div><b>${d.count[s]}</b></div>`).join('') || '<p class="empty">ยังไม่มีคำสั่งซื้อ</p>';
  $('waitList').innerHTML = w.slice(0, 5).map(waitCard).join('') || '<p class="empty">ไม่มีรายการค้าง เยี่ยมมาก</p>';
  $('top').innerHTML = d.top.map((t, i) => `<li><span class="rank">${i + 1}</span><span class="nm">${esc(t.name)}</span><b>${t.n} ครั้ง</b></li>`).join('') || '<li class="empty">ยังไม่มียอดขาย</li>';
};

// ---------- สรุปยอด ----------
const PRESETS = [['today', 'วันนี้'], ['7d', '7 วัน'], ['30d', '30 วัน'], ['month', 'เดือนนี้'], ['last', 'เดือนก่อน'], ['year', 'ปีนี้']];
function presetRange(k) {
  const n = new Date(), t = ymd(n), back = d => ymd(new Date(n.getTime() - d * 864e5)), b = bkk(n), Y = b.getUTCFullYear(), M = b.getUTCMonth();
  return { today: [t, t], '7d': [back(6), t], '30d': [back(29), t], month: [t.slice(0, 8) + '01', t], last: [utcYmd(new Date(Date.UTC(Y, M - 1, 1))), utcYmd(new Date(Date.UTC(Y, M, 0)))], year: [Y + '-01-01', t] }[k];
}
let rKey = '30d';
$('rPreset').innerHTML = PRESETS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === rKey}">${l}</button>`).join('');
$('rPreset').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; rKey = b.dataset.k; [$('rFrom').value, $('rTo').value] = presetRange(rKey); LOADERS.report(); };
[$('rFrom').value, $('rTo').value] = presetRange(rKey);
$('rFrom').onchange = $('rTo').onchange = () => { rKey = ''; LOADERS.report(); };
$('rPrint').onclick = () => print();
const share = (rows, key = 'v') => { const tot = rows.reduce((s, r) => s + r[key], 0) || 1; return r => Math.round(r[key] / tot * 100); };
const mini = (rows, label, sub) => rows.length ? rows.map(r => `<div class="sbar"><span>${esc(label(r))}</span><div><i style="width:${sub(r)}%"></i></div><b>฿${baht(r.v)}</b></div>`).join('') : '<p class="empty">ไม่มีข้อมูล</p>';
LOADERS.report = async () => {
  const from = $('rFrom').value, to = $('rTo').value;
  $('rPreset').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === rKey));
  $('rCsv').href = fileUrl('/api/admin/export.csv', { from, to }); $('rCsv').hidden = !has('export') || DEMO;
  const r = await load('report', { from, to }); if (!r) return;
  const diff = r.prev ? Math.round((r.revenue - r.prev) / r.prev * 100) : null;
  $('rRange').textContent = `${thDate(from)} – ${thDate(to)}`;
  $('rPrintTitle').textContent = `สรุปยอดขาย ${S.name || ''} ${thDate(from)} – ${thDate(to)}`;
  $('rKpis').innerHTML = [
    kpi('ยอดขาย', '฿' + baht(r.revenue), diff == null ? 'ช่วงก่อนหน้าไม่มียอด' : `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)}% จากช่วงก่อนหน้า (฿${baht(r.prev)})`, { tone: 't1' }),
    kpi('คำสั่งซื้อที่ชำระแล้ว', r.orders, `ของฟรี ${r.free} · ยกเลิก/ไม่สำเร็จ ${r.cancelled}`, { tone: 't2' }),
    kpi('เฉลี่ยต่อคำสั่งซื้อ', '฿' + baht(r.avg), `ส่วนลดรวม ฿${baht(r.discount)}`),
    kpi('รอชำระ', '฿' + baht(r.pending.v), `${r.pending.n} คำสั่งซื้อยังไม่ยืนยันยอด`, { hot: r.pending.n > 0, href: has('confirm') ? '#confirm' : '' }),
  ].join('');
  bars($('rChart'), r.days, true);
  const sp = share(r.byProduct);
  $('rProd').tBodies[0].innerHTML = r.byProduct.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.n}</td><td class="num">฿${baht(x.v)}</td><td><div class="share"><i style="width:${sp(x)}%"></i><span>${sp(x)}%</span></div></td></tr>`).join('') || '<tr><td colspan="4" class="empty">ไม่มียอดขายในช่วงนี้</td></tr>';
  $('rCat').innerHTML = mini(r.byCat, x => x.cat, share(r.byCat));
  $('rMeth').innerHTML = mini(r.byMethod, x => `${x.m} (${x.n})`, share(r.byMethod));
  $('rCoupon').innerHTML = r.byCoupon.length ? r.byCoupon.map(c => `<div class="kv"><span>${esc(c.code)}</span><b>${c.n} ครั้ง · ลด ฿${baht(c.disc)}</b></div>`).join('') : '<p class="empty">ไม่มีการใช้คูปอง</p>';
};

// ---------- รอยืนยันยอด ----------
function slipSrc(o) { return DEMO ? demoSlip(o) : fileUrl('/api/admin/slip', { no: o['เลขคำสั่งซื้อ'] }); }
function confirmBox(o, id) {
  const slip = has('slip') && o['สลิป'];
  return `<form class="cform" data-no="${esc(o['เลขคำสั่งซื้อ'])}" id="${id}">
    <div class="slipbox">${slip ? `<a href="#" data-slip="${esc(slipSrc(o))}" title="ดูสลิปขนาดใหญ่"><img src="${esc(slipSrc(o))}" alt="สลิปของ ${esc(o['ชื่อ'])}"></a>` : '<div class="noslip">ลูกค้ายังไม่ได้ส่งสลิป<small>ตรวจยอดเงินเข้าในแอปธนาคารได้เลย</small></div>'}</div>
    <div class="cfields">
      <label>ยอดที่ได้รับ (บาท)<input name="amount" type="number" step="0.01" min="0" value="${esc(o['ยอดชำระ'])}" required></label>
      <label>บันทึกการตรวจ<input name="note" placeholder="เช่น เงินเข้า กสิกร 14:20" maxlength="200"></label>
      <label class="chk"><input type="checkbox" name="send" checked> ส่งลิงก์ Google Drive ให้ลูกค้าทันที</label>
      <p class="warn" hidden></p>
      <button class="primary" type="submit">✓ ยืนยันยอด ฿${baht(o['ยอดชำระ'])}</button>
    </div></form>`;
}
function bindConfirm(form, after) {
  const amt = form.querySelector('[name=amount]'), warn = form.querySelector('.warn'), want = Number(amt.value);
  amt.oninput = () => { const d = Math.round((Number(amt.value) - want) * 100) / 100; warn.hidden = !d; warn.textContent = d ? `ยอดที่ได้รับ${d > 0 ? 'มากกว่า' : 'น้อยกว่า'}ยอดสั่งซื้อ ฿${baht(Math.abs(d))}` : ''; };
  form.onsubmit = e => {
    e.preventDefault();
    const no = form.dataset.no, d = Number(amt.value) - want;
    if (d < 0 && !confirm(`ยอดที่ได้รับน้อยกว่ายอดสั่งซื้อ ฿${baht(-d)} ยืนยันต่อหรือไม่?`)) return;
    run(form.querySelector('[type=submit]'), async () => {
      const r = await call('confirm', { no, amount: amt.value, note: form.note.value, deliver: form.send.checked });
      const dl = r.delivered;
      toast(`ยืนยันยอด ${no} แล้ว` + (dl ? (dl.sent ? ' · ส่งลิงก์ทางอีเมลแล้ว' : ' · ' + dl.reason) : ''), dl && !dl.sent);
      refreshBadges(); after && after(r);
    });
  };
}
LOADERS.confirm = async () => {
  const r = await load('orders', { status: 'รอยืนยันยอด' }); if (!r) return;
  $('cgrid').innerHTML = r.orders.map((o, i) => `<article class="ccard"><header><div><b>${esc(o['ชื่อ'])}</b><small>${esc(o['โรงเรียน'] || o['อีเมล'] || o['LINE'])}</small></div><a href="#" data-open="${esc(o['เลขคำสั่งซื้อ'])}" class="more">${esc(o['เลขคำสั่งซื้อ'])} ›</a></header>
    <p class="citems">${esc(o['รายการ'])}</p><div class="cmeta"><span>${esc(o['เวลา'])}</span><span>${esc(o['วิธีชำระ'])}</span>${pill(o['สถานะ'])}</div>${confirmBox(o, 'cf' + i)}</article>`).join('') || '<div class="emptybig"><b>ไม่มีคำสั่งซื้อรอยืนยันยอด</b><p>เมื่อลูกค้าสั่งซื้อแบบสแกน QR พร้อมเพย์ รายการจะมาแสดงที่นี่</p></div>';
  $('cgrid').querySelectorAll('form.cform').forEach(f => bindConfirm(f, () => { f.closest('.ccard').classList.add('gone'); setTimeout(LOADERS.confirm, 400); }));
};

// ---------- คำสั่งซื้อ ----------
let oStatus = '', oq = '', oTimer;
function orderChips() { $('ofilter').innerHTML = [['', 'ทั้งหมด'], ...(has('confirm') ? [['รอยืนยันยอด', 'รอยืนยันยอด']] : []), ...STATUSES.map(s => [s, s])].map(([v, l]) => `<button type="button" data-st="${esc(v)}" aria-pressed="${v === oStatus}">${esc(l)}</button>`).join(''); }
$('ofilter').onclick = e => { const b = e.target.closest('[data-st]'); if (!b) return; oStatus = b.dataset.st; orderChips(); LOADERS.orders(); };
$('oq').oninput = e => { oq = e.target.value; clearTimeout(oTimer); oTimer = setTimeout(LOADERS.orders, 350); };
LOADERS.orders = async () => {
  orderChips(); $('oCsv').href = fileUrl('/api/admin/export.csv'); $('oCsv').hidden = !has('export') || DEMO;
  const r = await load('orders', { q: oq, status: oStatus }); if (!r) return;
  $('ocount').textContent = r.total + ' รายการ' + (r.total > r.orders.length ? ` (แสดง ${r.orders.length} รายการล่าสุด)` : '');
  const H = ['เลขคำสั่งซื้อ', 'เวลา', 'ลูกค้า', 'รายการ', 'ยอด', 'ชำระ', 'สถานะ'];
  $('otbl').tBodies[0].innerHTML = r.orders.map(o => `<tr data-no="${esc(o['เลขคำสั่งซื้อ'])}" tabindex="0"><td data-l="${H[0]}"><b>${esc(o['เลขคำสั่งซื้อ'])}</b>${o['สลิป'] ? ' <span class="dot">สลิป</span>' : ''}</td><td data-l="${H[1]}">${esc(o['เวลา'])}</td><td data-l="${H[2]}">${esc(o['ชื่อ'])}${o['โรงเรียน'] ? `<br><small class="hint">${esc(o['โรงเรียน'])}</small>` : ''}</td><td data-l="${H[3]}" class="it">${esc(o['รายการ'])}</td><td data-l="${H[4]}" class="num">฿${baht(o['ยอดชำระ'])}</td><td data-l="${H[5]}">${esc(o['วิธีชำระ'])}</td><td data-l="${H[6]}">${pill(o['สถานะ'])}</td></tr>`).join('') || `<tr><td colspan="7" class="empty">ไม่พบคำสั่งซื้อ</td></tr>`;
};
$('otbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-no]'); if (tr) openOrder(tr.dataset.no); });
$('otbl').addEventListener('keydown', e => { const tr = e.target.closest('tr[data-no]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openOrder(tr.dataset.no); } });
function lineText(o, files) {
  return [`สวัสดีค่ะ คุณ${o['ชื่อ']}`, `${S.name || 'ร้าน'} ได้รับชำระคำสั่งซื้อ ${o['เลขคำสั่งซื้อ']} แล้ว ขอบคุณค่ะ`, ...files.map(f => `- ${f.name}: ${f.link || 'ร้านจะติดต่อเพื่อติดตั้ง/เริ่มงาน'}`)].join('\n');
}
async function openOrder(no) {
  const r = await load('order', { no }); if (!r) return;
  const o = r.order, f = r.files || [], ev = r.events || [];
  const row = (k, v) => v || v === 0 ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  const canConfirm = has('confirm') && (r.canConfirm ?? UNPAID.includes(o['สถานะ']));
  $('odTitle').textContent = 'คำสั่งซื้อ ' + o['เลขคำสั่งซื้อ'];
  $('odBody').innerHTML = `<div class="odb">
    <div class="odmain">
      <div class="odhead">${pill(o['สถานะ'])}<b class="big">฿${baht(o['ยอดชำระ'])}</b><span class="hint">${esc(o['วิธีชำระ'])}</span></div>
      <dl class="oddl">${row('เวลา', o['เวลา'])}${row('ลูกค้า', o['ชื่อ'])}${row('โรงเรียน', o['โรงเรียน'])}${row('อีเมล', o['อีเมล'])}${row('LINE', o['LINE'])}${row('โทร', o['โทร'])}${row('รายการ', o['รายการ'])}${o['ส่วนลด'] ? row('ส่วนลด', '฿' + baht(o['ส่วนลด']) + (o['คูปอง'] ? ' (' + o['คูปอง'] + ')' : '')) : ''}${row('รหัสรายการธนาคาร', o['รหัสรายการ Omise'])}${row('หมายเหตุลูกค้า', o['หมายเหตุ'])}${row('ชำระเมื่อ', o['ชำระเมื่อ'])}${o['ยอดที่ได้รับ'] !== '' && o['ยอดที่ได้รับ'] != null ? row('ยอดที่ได้รับ', '฿' + baht(o['ยอดที่ได้รับ'])) : ''}${row('ยืนยันโดย', o['ยืนยันโดย'])}${row('ส่งไฟล์เมื่อ', o['ส่งไฟล์เมื่อ'])}</dl>
      <div class="flinks"><b>ลิงก์ Google Drive ของคำสั่งซื้อนี้</b>${f.map(x => `<span>${esc(x.name)}: ${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">เปิดลิงก์</a>` : x.cat === 'material' ? '<b class="miss">ยังไม่มีลิงก์ <a href="#files">ใส่ลิงก์</a></b>' : '<span class="hint">ไม่ต้องมีไฟล์ (ติดตั้ง/บริการ)</span>'}</span>`).join('')}</div>
      ${ev.length ? `<div class="timeline"><b>ประวัติ</b><ol>${ev.map(e => `<li><time>${esc(e.at)}</time><span>${esc(e.text)}</span><small>${esc(e.by)}</small></li>`).join('')}</ol></div>` : ''}
    </div>
    <div class="odside">
      ${canConfirm ? `<div class="box flat"><h4>ยืนยันยอด</h4>${confirmBox(o, 'odConfirm')}</div>` : ''}
      <form class="odf" id="odf"><h4>จัดการ</h4>
        <label>สถานะ<select id="odSt">${STATUSES.map(s => `<option ${s === o['สถานะ'] ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label>หมายเหตุร้าน<textarea id="odNote" rows="2" placeholder="เช่น ลูกค้าขอใบเสร็จ">${esc(o['หมายเหตุร้าน'])}</textarea></label>
        <label class="chk"><input type="checkbox" id="odDel" checked> ส่งลิงก์ทางอีเมลเมื่อเปลี่ยนเป็น “ชำระแล้ว”</label>
        <button class="outline" type="submit" id="odSave">บันทึกสถานะ</button>
      </form>
      <div class="btncol">
        <button type="button" class="outline" id="odSend">ส่งลิงก์ทางอีเมลอีกครั้ง</button>
        <button type="button" class="outline" id="odLine">คัดลอกข้อความส่ง LINE</button>
        ${o['รหัสรายการ Omise'] ? '<button type="button" class="outline" id="odVerify">ตรวจยอดกับธนาคาร</button>' : ''}
      </div>
      <div class="res" id="odRes" hidden></div>
    </div></div>`;
  const res = m => { $('odRes').hidden = false; $('odRes').textContent = m; };
  const after = () => { if (view === 'orders') LOADERS.orders(); if (view === 'confirm') LOADERS.confirm(); if (view === 'dash') LOADERS.dash(); refreshBadges(); };
  if ($('odConfirm')) bindConfirm($('odConfirm'), () => { after(); openOrder(no); });
  $('odf').onsubmit = e => { e.preventDefault(); run($('odSave'), async () => {
    const r2 = await call('setStatus', { no, status: $('odSt').value, shopNote: $('odNote').value, deliver: $('odDel').checked });
    const d = r2.delivered; toast('บันทึกแล้ว' + (d ? (d.sent ? ' · ส่งอีเมลให้ลูกค้าแล้ว' : ' · ยังไม่ได้ส่งไฟล์: ' + d.reason) : ''), d && !d.sent);
    after(); openOrder(no);
  }); };
  $('odSend').onclick = () => run($('odSend'), async () => { const r2 = await call('deliver', { no }); res(r2.result.sent ? 'ส่งอีเมลให้ลูกค้าแล้ว' : 'ยังไม่ได้ส่ง: ' + r2.result.reason); after(); });
  if ($('odVerify')) $('odVerify').onclick = () => run($('odVerify'), async () => { const r2 = await call('verify', { no }); res('สถานะที่ธนาคาร: ' + r2.result.status + ' · สถานะคำสั่งซื้อ: ' + r2.result.orderStatus); after(); });
  $('odLine').onclick = async () => { try { await navigator.clipboard.writeText(lineText(o, f)); toast('คัดลอกข้อความแล้ว'); } catch { res(lineText(o, f)); } };
  if (!$('od').open) $('od').showModal();
}

// ---------- แชท ----------
let curRoom = '';
const ava = n => esc(initial(n || 'ลูกค้า'));
async function loadChats(quiet) {
  const r = await call('chats').catch(e => (quiet || toast(e.message, true), null)); if (!r) return;
  $('rooms').innerHTML = r.rooms.map(x => `<button type="button" class="room${x.unread ? ' new' : ''}" data-room="${esc(x.room)}" aria-current="${x.room === curRoom}"><span class="ava">${ava(x.name)}</span><span class="rtxt"><span class="rh"><b>${esc(x.name || 'ลูกค้า ' + x.room.slice(-4))}</b><small>${esc(String(x.at).slice(5))}</small></span><span class="rl">${x.from === 'ร้าน' ? 'คุณ: ' : ''}${esc(x.last)}</span></span>${x.unread ? `<i>${x.unread}</i>` : ''}</button>`).join('') || '<div class="blank"><p>ยังไม่มีแชท</p></div>';
  if (curRoom) loadThread(curRoom, true);
}
LOADERS.chats = () => loadChats();
$('rooms').onclick = e => { const b = e.target.closest('[data-room]'); if (b) { curRoom = b.dataset.room; loadThread(curRoom); document.querySelector('.inbox').classList.add('open'); } };
const QUICK = ['ได้รับยอดแล้วค่ะ ส่งลิงก์ไฟล์ทางอีเมลแล้วนะคะ', 'รบกวนส่งสลิปที่หน้า “คำสั่งซื้อของฉัน” ได้เลยค่ะ', 'ขอบคุณที่อุดหนุนค่ะ 💗'];
async function loadThread(room, quiet) {
  const r = await call('thread', { room }).catch(e => (quiet || toast(e.message, true), null)); if (!r) return;
  const first = r.messages.find(m => m.from === 'ลูกค้า') || {};
  const keep = $('replyIn') ? $('replyIn').value : '';
  const box = $('tmsgs'), atEnd = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  $('thread').innerHTML = `<div class="thead2"><button type="button" class="ghost back2" id="backRooms">‹ กลับ</button><span class="ava">${ava(first.name)}</span><div><b>${esc(first.name || 'ลูกค้า')}</b><small>${first.contact ? esc(first.contact) + ' · ' : ''}ห้อง ${esc(room)}</small></div></div>
    <div class="tmsgs" id="tmsgs">${r.messages.map(m => `<div class="msg ${m.from === 'ร้าน' ? 'me' : 'bot'}"><p>${esc(m.text).replace(/\n/g, '<br>')}</p><time>${esc(m.at)}${m.by ? ' · ' + esc(m.by) : ''}</time></div>`).join('')}</div>
    <div class="quick2">${QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="reply" id="replyForm"><label class="sr" for="replyIn">ข้อความตอบลูกค้า</label><textarea id="replyIn" rows="1" placeholder="พิมพ์ตอบลูกค้า (Enter เพื่อส่ง)" maxlength="1000"></textarea><button class="primary" type="submit" id="replyBtn">ส่ง</button></form>`;
  $('replyIn').value = keep;
  if (atEnd || !quiet) $('tmsgs').scrollTop = $('tmsgs').scrollHeight;
  $('backRooms').onclick = () => document.querySelector('.inbox').classList.remove('open');
  $('thread').querySelector('.quick2').onclick = e => { const q = e.target.closest('[data-q]'); if (q) { $('replyIn').value = q.dataset.q; $('replyIn').focus(); } };
  $('replyIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('replyForm').requestSubmit(); } };
  $('replyForm').onsubmit = e => { e.preventDefault(); const text = $('replyIn').value.trim(); if (!text) return; run($('replyBtn'), async () => { await call('reply', { room, text }); $('replyIn').value = ''; await loadThread(room, true); $('tmsgs').scrollTop = $('tmsgs').scrollHeight; }); };
  if (!quiet) { $('replyIn').focus(); refreshBadges(); loadChats(true); }
}

// ---------- สินค้า ----------
let pCat = '', PL = [];
$('pfilter').innerHTML = [['', 'ทั้งหมด'], ...Object.entries(CATS), ['hidden', 'ซ่อนอยู่']].map(([k, l]) => `<button type="button" data-c="${k}" aria-pressed="${k === pCat}">${l}</button>`).join('');
$('pfilter').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; pCat = b.dataset.c; $('pfilter').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderProducts(); };
const priceOf = p => p.priceFrom ? 'เริ่ม ฿' + baht(p.priceFrom) : p.plans && p.plans.length ? 'เริ่ม ฿' + baht(Math.min(...p.plans.map(x => x.p))) : p.price ? '฿' + baht(p.price) : 'ฟรี';
function thumb(p) { return p.img ? `<img src="${esc(p.img)}" alt="">` : `<span class="sw" style="background:${esc(p.color || '#ff6b57')}">${esc(KINDS[p.kind] || '')}</span>`; }
function renderProducts() {
  const list = PL.filter(p => pCat === 'hidden' ? !p.active : (!pCat || p.cat === pCat));
  $('pgrid').innerHTML = list.map(p => `<article class="pcard${p.active ? '' : ' off'}"><div class="pthumb">${thumb(p)}${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}</div>
    <div class="pinfo"><small>${esc(CATS[p.cat])} · ${esc(p.subject || '')}</small><b>${esc(p.name)}</b><div class="prow"><span class="price">${priceOf(p)}</span><span class="hint">ขายแล้ว ${p.sold || 0}</span></div>
    <div class="ptags">${p.active ? '<span class="pill paid">แสดงที่หน้าร้าน</span>' : '<span class="pill">ซ่อนอยู่</span>'}${p.cat === 'material' ? (p.drive ? '<span class="pill done">มีลิงก์ Drive</span>' : '<span class="pill wait">ยังไม่มีลิงก์ Drive</span>') : ''}</div></div>
    <div class="pact"><button type="button" class="outline sm" data-edit="${esc(p.id)}">แก้ไข</button><button type="button" class="ghost sm" data-toggle="${esc(p.id)}">${p.active ? 'ซ่อน' : 'แสดง'}</button></div></article>`).join('') || '<div class="emptybig"><b>ไม่มีสินค้าในหมวดนี้</b></div>';
}
LOADERS.products = async () => { const r = await load('products'); if (!r) return; PL = r.products; renderProducts(); };
$('pgrid').onclick = e => {
  const ed = e.target.closest('[data-edit]'); if (ed) return editProduct(PL.find(p => p.id === ed.dataset.edit));
  const tg = e.target.closest('[data-toggle]'); if (tg) { const p = PL.find(x => x.id === tg.dataset.toggle); run(tg, async () => { await call('saveProduct', { product: { ...p, active: !p.active } }); toast(p.active ? 'ซ่อนสินค้าแล้ว' : 'แสดงสินค้าที่หน้าร้านแล้ว'); LOADERS.products(); }); }
};
$('newProduct').onclick = () => editProduct(null);
function planRow(pl = {}) { return `<div class="planrow"><input data-k="n" aria-label="ชื่อแพ็กเกจ" placeholder="ชื่อแพ็กเกจ เช่น ใช้เอง" value="${esc(pl.n || '')}"><input data-k="p" aria-label="ราคาแพ็กเกจ" type="number" min="0" step="1" placeholder="ราคา" value="${esc(pl.p ?? '')}"><input data-k="d" aria-label="รายละเอียดแพ็กเกจ" placeholder="รายละเอียดสั้น ๆ" value="${esc(pl.d || '')}"><button type="button" class="x" data-rm aria-label="ลบแพ็กเกจ">×</button></div>`; }
function editProduct(p) {
  const isNew = !p; p = p || { cat: 'material', kind: 'sheet', color: '#ff6b57', levels: ['p1'], active: true, details: [] };
  $('peTitle').textContent = isNew ? 'โพสสินค้าใหม่' : 'แก้ไขสินค้า';
  const opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
  $('peBody').innerHTML = `<form class="peform" id="peForm">
    <div class="pecols"><div class="form2">
      <h4>ข้อมูลหลัก</h4>
      <label>ชื่อสินค้า<input name="name" required maxlength="120" value="${esc(p.name || '')}"></label>
      <div class="row2"><label>รหัสสินค้า (ภาษาอังกฤษ)<input name="id" required pattern="[a-z0-9][a-z0-9\\-]{1,59}" value="${esc(p.id || '')}" ${isNew ? '' : 'readonly'} placeholder="thai-p2-sheets"></label><label>หมวด<select name="cat">${opt(CATS, p.cat)}</select></label></div>
      <div class="row2"><label>ประเภท (ใช้วาดภาพปก)<select name="kind">${opt(KINDS, p.kind)}</select></label><label>วิชา<input name="subject" maxlength="40" value="${esc(p.subject || '')}" placeholder="ภาษาไทย"></label></div>
      <fieldset class="lvls"><legend>ระดับชั้น</legend>${Object.entries(LV).map(([k, l]) => `<label class="chk"><input type="checkbox" name="lv" value="${k}" ${(p.levels || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
      <label>คำอธิบายสั้น<textarea name="short" rows="2" maxlength="300">${esc(p.short || '')}</textarea></label>
      <label>รายละเอียด (บรรทัดละข้อ)<textarea name="details" rows="4">${esc((p.details || []).join('\n'))}</textarea></label>
      <h4>ราคา</h4>
      <div class="row3"><label>ราคา (บาท)<input name="price" type="number" min="0" step="1" value="${esc(p.price ?? '')}"></label><label>ราคาเดิม (ขีดฆ่า)<input name="was" type="number" min="0" step="1" value="${esc(p.was ?? '')}"></label><label>ป้าย<input name="badge" maxlength="20" value="${esc(p.badge || '')}" placeholder="ขายดี / ใหม่ / ฟรี"></label></div>
      <label class="svc">ราคาเริ่มต้น (สำหรับบริการ ลูกค้าติดต่อก่อนสั่ง)<input name="priceFrom" type="number" min="0" value="${esc(p.priceFrom ?? '')}"></label>
      <div class="plans"><b>แพ็กเกจ (ไม่บังคับ ใช้กับระบบโรงเรียน)</b><div id="plans">${(p.plans || []).map(planRow).join('')}</div><button type="button" class="ghost sm" id="addPlan">+ เพิ่มแพ็กเกจ</button></div>
      <div class="row2"><label>รูปแบบไฟล์<input name="format" maxlength="80" value="${esc(p.format || '')}" placeholder="PDF + Word"></label><label>จำนวนหน้า<input name="pages" maxlength="40" value="${esc(p.pages || '')}" placeholder="40 หน้า"></label></div>
    </div>
    <div class="form2 peside">
      <h4>ภาพปก</h4>
      <div class="cover" id="peCover">${thumb(p)}</div>
      <input type="hidden" name="img" value="${esc(p.img || '')}">
      <div class="btns"><label class="outline sm filebtn">อัปโหลดรูป<input type="file" accept="image/jpeg,image/png,image/webp" id="peFile" hidden></label><button type="button" class="ghost sm" id="peNoImg">ใช้ภาพวาดอัตโนมัติ</button></div>
      <label>สีพื้นภาพวาด<input name="color" type="color" value="${esc(p.color || '#ff6b57')}"></label>
      <h4>ไฟล์สำหรับลูกค้า</h4>
      <label>ลิงก์ Google Drive<input name="drive" type="url" placeholder="https://drive.google.com/..." value="${esc(p.drive || '')}"></label>
      <p class="hint">ตั้งค่าแชร์เป็น “ทุกคนที่มีลิงก์ดูได้” ระบบส่งลิงก์นี้ให้ลูกค้าหลังยืนยันยอด</p>
      <label class="chk"><input type="checkbox" name="active" ${p.active !== false ? 'checked' : ''}> แสดงที่หน้าร้าน</label>
      <label>ลำดับการแสดง<input name="sort" type="number" value="${esc(p.sort ?? '')}" placeholder="น้อยขึ้นก่อน"></label>
    </div></div>
    <div class="mfoot">${!isNew && ME.role === 'owner' ? '<button type="button" class="ghost danger" id="peDel">ลบสินค้า</button>' : ''}<span></span><button type="button" class="ghost" data-close>ยกเลิก</button><button class="primary" type="submit" id="peSave">${isNew ? 'โพสสินค้า' : 'บันทึก'}</button></div>
  </form>`;
  const f = $('peForm');
  const svc = () => { f.querySelector('.svc').hidden = f.cat.value !== 'service'; };
  f.cat.onchange = svc; svc();
  $('addPlan').onclick = () => $('plans').insertAdjacentHTML('beforeend', planRow());
  $('plans').onclick = e => { if (e.target.closest('[data-rm]')) e.target.closest('.planrow').remove(); };
  $('peFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { const r = await call('upload', { image: await shrink(file, 1200) }); f.img.value = r.url; $('peCover').innerHTML = `<img src="${esc(r.url)}" alt="">`; } catch (err) { toast(err.message, true); } };
  const drawn = () => { if (!f.img.value) $('peCover').innerHTML = thumb({ color: f.color.value, kind: f.kind.value }); };
  $('peNoImg').onclick = () => { f.img.value = ''; drawn(); };
  f.color.oninput = drawn; f.kind.onchange = drawn;
  if ($('peDel')) $('peDel').onclick = () => { if (confirm('ลบสินค้านี้? ถ้ามีคำสั่งซื้อแล้ว ระบบจะซ่อนแทนการลบ')) run($('peDel'), async () => { const r = await call('deleteProduct', { id: p.id }); toast(r.hidden ? 'ซ่อนสินค้าแล้ว (มีคำสั่งซื้ออยู่)' : 'ลบสินค้าแล้ว'); $('pe').close(); LOADERS.products(); }); };
  f.onsubmit = e => { e.preventDefault(); run($('peSave'), async () => {
    const v = k => f[k].value.trim();
    const plans = [...$('plans').querySelectorAll('.planrow')].map(r => ({ n: r.querySelector('[data-k=n]').value.trim(), p: r.querySelector('[data-k=p]').value, d: r.querySelector('[data-k=d]').value.trim() })).filter(x => x.n || x.p);
    const product = { id: v('id'), name: v('name'), cat: v('cat'), kind: v('kind'), subject: v('subject'), levels: [...f.querySelectorAll('[name=lv]:checked')].map(x => x.value), short: v('short'), details: f.details.value.split('\n').map(s => s.trim()).filter(Boolean), price: v('price'), was: v('was'), badge: v('badge'), priceFrom: v('priceFrom'), plans, format: v('format'), pages: v('pages'), img: v('img'), color: f.color.value, drive: v('drive'), active: f.active.checked, sort: v('sort'), demo: p.demo };
    await call('saveProduct', { product, isNew });
    toast(isNew ? 'โพสสินค้าแล้ว แสดงที่หน้าร้านทันที' : 'บันทึกสินค้าแล้ว'); $('pe').close(); LOADERS.products(); refreshBadges();
  }); };
  $('pe').showModal();
}

// ---------- ลิงก์ Google Drive ----------
LOADERS.files = async () => {
  const r = await load('files'); if (!r) return;
  $('flist').innerHTML = r.files.map(f => `<div class="frow${f.link ? '' : ' miss'}"><div><b>${esc(f.name)}</b><small>${esc(f.id)}${f.active === false ? ' · ซ่อนอยู่' : ''}${f.link ? '' : ' · ยังไม่มีลิงก์'}</small></div><div class="fin"><label class="sr" for="f-${esc(f.id)}">ลิงก์ไฟล์ ${esc(f.name)}</label><input id="f-${esc(f.id)}" data-id="${esc(f.id)}" type="url" inputmode="url" placeholder="https://drive.google.com/..." value="${esc(f.link)}">${f.link ? `<a class="ghost sm" href="${esc(f.link)}" target="_blank" rel="noopener">ทดสอบ</a>` : ''}</div></div>`).join('') || '<div class="emptybig"><b>ยังไม่มีสินค้าที่ต้องใช้ไฟล์</b></div>';
  const miss = r.files.filter(f => !f.link && f.active !== false).length, b = $('bFiles'); if (b) { b.hidden = !miss; b.textContent = miss; }
};
$('saveFiles').onclick = () => run($('saveFiles'), async () => {
  const files = [...$('flist').querySelectorAll('input[data-id]')].map(i => ({ id: i.dataset.id, link: i.value.trim() }));
  if (files.find(f => f.link && !/^https:\/\/\S+$/.test(f.link))) throw new Error('ลิงก์ต้องขึ้นต้นด้วย https://');
  await call('saveFiles', { files }); toast('บันทึกลิงก์แล้ว'); LOADERS.files();
});

// ---------- โพส ----------
let POSTS = [];
const TAGS = ['ข่าว', 'โปรโมชัน', 'สินค้าใหม่', 'บทความ', 'ประกาศ'];
LOADERS.posts = async () => {
  const r = await load('posts'); if (!r) return; POSTS = r.posts;
  $('postlist').innerHTML = POSTS.map(p => `<article class="post${p.published ? '' : ' off'}">${p.image ? `<img src="${esc(p.image)}" alt="">` : `<div class="pimg">${esc(p.tag || 'ข่าว')}</div>`}
    <div class="ptxt"><div class="ptags">${p.pinned ? '<span class="pill wait">ปักหมุด</span>' : ''}${p.tag ? `<span class="pill">${esc(p.tag)}</span>` : ''}${p.published ? '<span class="pill paid">เผยแพร่</span>' : '<span class="pill">ฉบับร่าง</span>'}</div><b>${esc(p.title)}</b><p>${esc((p.body || '').slice(0, 160))}${(p.body || '').length > 160 ? '…' : ''}</p><small class="hint">${esc(p.at)}</small></div>
    <div class="pact"><button type="button" class="outline sm" data-pedit="${p.id}">แก้ไข</button><button type="button" class="ghost sm danger" data-pdel="${p.id}">ลบ</button></div></article>`).join('') || '<div class="emptybig"><b>ยังไม่มีโพส</b><p>เขียนโพสแรก เช่น แจ้งสินค้าใหม่ หรือโปรโมชันเปิดเทอม</p></div>';
};
$('newPost').onclick = () => editPost(null);
$('postlist').onclick = e => {
  const ed = e.target.closest('[data-pedit]'); if (ed) return editPost(POSTS.find(p => p.id == ed.dataset.pedit));
  const dl = e.target.closest('[data-pdel]'); if (dl && confirm('ลบโพสนี้?')) run(dl, async () => { await call('deletePost', { id: dl.dataset.pdel }); toast('ลบโพสแล้ว'); LOADERS.posts(); });
};
function editPost(p) {
  const isNew = !p; p = p || { published: true, tag: 'ข่าว' };
  $('psTitle').textContent = isNew ? 'เขียนโพส' : 'แก้ไขโพส';
  $('psBody').innerHTML = `<form class="peform" id="psForm"><div class="pecols"><div class="form2">
      <label>หัวข้อ<input name="title" required maxlength="140" value="${esc(p.title || '')}" placeholder="เช่น โปรเปิดเทอม ลด 20% ทุกชุดใบงาน"></label>
      <div class="row2"><label>ป้ายกำกับ<select name="tag">${TAGS.map(t => `<option ${t === p.tag ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>ปุ่มลิงก์ไปที่<select name="linkPick"><option value="">ไม่มีปุ่ม</option><option value="url" ${p.link && !p.link.startsWith('#') ? 'selected' : ''}>ลิงก์ภายนอก</option>${P.map(x => `<option value="#p-${esc(x.id)}" ${p.link === '#p-' + x.id ? 'selected' : ''}>สินค้า: ${esc(x.name)}</option>`).join('')}</select></label></div>
      <label class="lurl">ลิงก์<input name="link" type="url" value="${esc(p.link && !p.link.startsWith('#') ? p.link : '')}" placeholder="https://..."></label>
      <label class="ltext">ข้อความบนปุ่ม<input name="link_text" maxlength="40" value="${esc(p.link_text || '')}" placeholder="ดูรายละเอียด"></label>
      <label>เนื้อหา<textarea name="body" rows="9" maxlength="5000">${esc(p.body || '')}</textarea></label>
      <label class="chk"><input type="checkbox" name="pinned" ${p.pinned ? 'checked' : ''}> ปักหมุด: แสดงเป็นแถบประกาศด้านบนหน้าร้าน</label>
      <label class="chk"><input type="checkbox" name="published" ${p.published !== false ? 'checked' : ''}> เผยแพร่ที่หน้าร้าน (ไม่เลือก = เก็บเป็นฉบับร่าง)</label>
    </div><div class="form2 peside">
      <h4>รูปประกอบ</h4><div class="cover wide" id="psCover">${p.image ? `<img src="${esc(p.image)}" alt="">` : '<span class="sw">ไม่มีรูป</span>'}</div>
      <input type="hidden" name="image" value="${esc(p.image || '')}">
      <div class="btns"><label class="outline sm filebtn">อัปโหลดรูป<input type="file" accept="image/jpeg,image/png,image/webp" id="psFile" hidden></label><button type="button" class="ghost sm" id="psNoImg">ไม่ใช้รูป</button></div>
      <p class="hint">รูปแนวนอน 16:9 จะสวยที่สุด ระบบย่อขนาดให้อัตโนมัติ</p>
    </div></div>
    <div class="mfoot"><span></span><button type="button" class="ghost" data-close>ยกเลิก</button><button class="primary" type="submit" id="psSave">${isNew ? 'โพส' : 'บันทึก'}</button></div></form>`;
  const f = $('psForm');
  const lk = () => { const v = f.linkPick.value; f.querySelector('.lurl').hidden = v !== 'url'; f.querySelector('.ltext').hidden = !v; };
  f.linkPick.onchange = lk; lk();
  $('psFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { const r = await call('upload', { image: await shrink(file, 1600) }); f.image.value = r.url; $('psCover').innerHTML = `<img src="${esc(r.url)}" alt="">`; } catch (err) { toast(err.message, true); } };
  $('psNoImg').onclick = () => { f.image.value = ''; $('psCover').innerHTML = '<span class="sw">ไม่มีรูป</span>'; };
  f.onsubmit = e => { e.preventDefault(); run($('psSave'), async () => {
    const pick = f.linkPick.value, link = pick === 'url' ? f.link.value.trim() : pick;
    await call('savePost', { post: { id: p.id, title: f.title.value.trim(), tag: f.tag.value, body: f.body.value, image: f.image.value, link, link_text: pick ? f.link_text.value.trim() : '', pinned: f.pinned.checked, published: f.published.checked } });
    toast(isNew ? 'โพสแล้ว แสดงที่หน้าร้านทันที' : 'บันทึกโพสแล้ว'); $('ps').close(); LOADERS.posts();
  }); };
  $('ps').showModal();
}

// ---------- คูปอง ----------
let CP = [];
LOADERS.coupons = async () => {
  const r = await load('coupons'); if (!r) return; CP = r.coupons;
  const today = ymd(new Date()), owner = ME.role === 'owner';
  $('cpForm').querySelectorAll('input,button').forEach(x => { x.disabled = !owner; });
  $('cptbl').tBodies[0].innerHTML = CP.map(c => { const exp = c.expires && c.expires < today, full = c.max_uses && c.used >= c.max_uses; return `<tr><td data-l="รหัส"><b>${esc(c.code)}</b>${c.note ? `<br><small class="hint">${esc(c.note)}</small>` : ''}</td><td data-l="ส่วนลด" class="num">${c.pct}%</td><td data-l="ใช้ไปแล้ว">${c.used}${c.max_uses ? ' / ' + c.max_uses : ''}</td><td data-l="หมดอายุ">${c.expires ? thDate(c.expires) : 'ไม่หมดอายุ'}</td><td data-l="สถานะ">${!c.active ? '<span class="pill">ปิด</span>' : exp ? '<span class="pill bad">หมดอายุ</span>' : full ? '<span class="pill bad">ครบสิทธิ์</span>' : '<span class="pill paid">ใช้ได้</span>'}</td><td class="acts">${owner ? `<button type="button" class="ghost sm" data-cedit="${esc(c.code)}">แก้ไข</button><button type="button" class="ghost sm danger" data-cdel="${esc(c.code)}">ลบ</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">ยังไม่มีคูปอง</td></tr>';
};
$('cptbl').onclick = e => {
  const ed = e.target.closest('[data-cedit]'); if (ed) { const c = CP.find(x => x.code === ed.dataset.cedit), f = $('cpForm'); ['code', 'pct', 'max_uses', 'expires', 'note'].forEach(k => { f[k].value = c[k] ?? ''; }); f.active.checked = c.active; f.code.readOnly = true; $('cpTitle').textContent = 'แก้ไขคูปอง ' + c.code; f.pct.focus(); }
  const dl = e.target.closest('[data-cdel]'); if (dl && confirm('ลบคูปอง ' + dl.dataset.cdel + '?')) run(dl, async () => { await call('deleteCoupon', { code: dl.dataset.cdel }); toast('ลบคูปองแล้ว'); LOADERS.coupons(); });
};
const cpReset = () => { $('cpForm').code.readOnly = false; $('cpTitle').textContent = 'สร้างคูปอง'; };
$('cpReset').onclick = cpReset;
$('cpForm').onsubmit = e => { e.preventDefault(); const f = e.target; run(f.querySelector('[type=submit]'), async () => {
  await call('saveCoupon', { coupon: { code: f.code.value.trim(), pct: f.pct.value, max_uses: f.max_uses.value, expires: f.expires.value, note: f.note.value, active: f.active.checked } });
  toast('บันทึกคูปองแล้ว'); f.reset(); cpReset(); LOADERS.coupons();
}); };

// ---------- ตั้งค่า ----------
LOADERS.settings = async () => {
  const r = await load('settings'); if (!r) return;
  const f = $('setForm'), s = r.shop, owner = ME.role === 'owner';
  [...f.elements].forEach(el => { if (!el.name) return; if (el.type === 'checkbox') el.checked = el.name === 'bankPay' ? s.bankPay === 'live' : !!s[el.name]; else el.value = s[el.name] ?? ''; el.disabled = !owner; });
  $('setSave').hidden = !owner; $('setHint').textContent = owner ? 'แก้ไขแล้วกดบันทึก หน้าร้านจะเปลี่ยนทันที' : 'เฉพาะเจ้าของร้านแก้ไขการตั้งค่าได้';
  const sv = r.server || {}, li = (ok, t) => `<li class="${ok ? 'ok' : 'warn'}"><span>${ok ? '✓' : '!'}</span>${t}</li>`;
  $('srvInfo').innerHTML = li(sv.omise, 'คีย์ Opn Payments: ' + esc(sv.omise || 'ยังไม่ได้ใส่')) + li(sv.mail, 'อีเมลส่งลิงก์: ' + (sv.mail ? 'พร้อม' : 'ยังไม่ได้ตั้ง SMTP')) + li(sv.shopUrl, 'ที่อยู่เว็บ: ' + esc(sv.shopUrl || 'ยังไม่ได้ตั้ง SHOP_URL'));
};
$('setForm').onsubmit = e => { e.preventDefault(); const f = e.target; run($('setSave'), async () => {
  const shop = {}; [...f.elements].forEach(el => { if (!el.name) return; shop[el.name] = el.type === 'checkbox' ? (el.name === 'bankPay' ? (el.checked ? 'live' : 'off') : el.checked) : el.value.trim(); });
  await call('saveSettings', { shop }); toast('บันทึกการตั้งค่าแล้ว');
}); };
$('pwForm').onsubmit = e => { e.preventDefault(); const f = e.target; if (f.next.value !== f.again.value) return toast('รหัสผ่านใหม่สองช่องไม่ตรงกัน', true); run(f.querySelector('[type=submit]'), async () => {
  await call('password', { current: f.current.value, next: f.next.value }); f.reset(); toast('เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่'); stopTimers(); setTimeout(() => showLogin(), 900);
}); };

// ---------- ผู้ดูแล ----------
let AD = [];
LOADERS.admins = async () => {
  const r = await load('admins'); if (!r) return; AD = r.admins;
  $('adtbl').tBodies[0].innerHTML = AD.map(a => `<tr><td data-l="ชื่อ"><b>${esc(a.name)}</b><br><small class="hint">${esc(a.username)}</small></td><td data-l="สิทธิ์">${a.role === 'owner' ? 'เจ้าของร้าน' : 'พนักงาน'}</td><td data-l="เข้าใช้ล่าสุด">${esc(a.lastLogin || '-')}</td><td data-l="สถานะ">${a.active ? '<span class="pill paid">ใช้งาน</span>' : '<span class="pill">ปิด</span>'}</td><td class="acts"><button type="button" class="ghost sm" data-aedit="${a.id}">แก้ไข</button>${a.id !== ME.id ? `<button type="button" class="ghost sm danger" data-adel="${a.id}">ลบ</button>` : ''}</td></tr>`).join('');
};
const adReset = () => { const f = $('adForm'); f.id.value = ''; f.username.readOnly = false; f.password.required = true; $('adPwLbl').textContent = 'รหัสผ่าน'; $('adTitle').textContent = 'เพิ่มผู้ดูแล'; };
$('adtbl').onclick = e => {
  const ed = e.target.closest('[data-aedit]'); if (ed) { const a = AD.find(x => x.id == ed.dataset.aedit), f = $('adForm'); f.id.value = a.id; f.username.value = a.username; f.username.readOnly = true; f.name.value = a.name; f.role.value = a.role; f.active.checked = a.active; f.password.required = false; $('adPwLbl').textContent = 'รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)'; $('adTitle').textContent = 'แก้ไข ' + a.username; f.name.focus(); }
  const dl = e.target.closest('[data-adel]'); if (dl && confirm('ลบผู้ดูแลนี้?')) run(dl, async () => { await call('deleteAdmin', { id: dl.dataset.adel }); toast('ลบผู้ดูแลแล้ว'); LOADERS.admins(); });
};
$('adReset').onclick = adReset;
$('adForm').password.required = true;
$('adForm').onsubmit = e => { e.preventDefault(); const f = e.target; run(f.querySelector('[type=submit]'), async () => {
  await call('saveAdmin', { admin: { id: f.id.value ? Number(f.id.value) : undefined, username: f.username.value.trim(), name: f.name.value.trim(), role: f.role.value, password: f.password.value, active: f.active.checked } });
  toast('บันทึกผู้ดูแลแล้ว'); f.reset(); adReset(); LOADERS.admins();
}); };

// ---------- ระบบ ----------
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';
LOADERS.system = async () => {
  const h = await load('health'); if (!h) return;
  const item = (st, title, text, btn = '') => `<li class="${st}"><span>${st === 'ok' ? '✓' : '!'}</span><div><b>${title}</b><small>${text}</small></div>${btn}</li>`;
  const up = h.uptime ? (h.uptime > 86400 ? Math.floor(h.uptime / 86400) + ' วัน' : Math.max(1, Math.floor(h.uptime / 3600)) + ' ชั่วโมง') : '';
  const srv = h.server || DEMO;
  $('checks').innerHTML = [
    item('ok', 'เชื่อมต่อระบบหลังบ้าน', DEMO ? 'โหมดตัวอย่าง' : h.server ? `เซิร์ฟเวอร์ของร้าน · Node ${esc(h.node)} · ทำงานต่อเนื่อง ${up}` : 'Google Apps Script'),
    item(h.omise === 'ใช้จริง' ? 'ok' : h.omise ? 'warn' : 'no', 'ระบบตัดเงินผ่านแอปธนาคาร (Opn Payments)', h.omise ? 'ใช้คีย์' + esc(h.omise) + (h.omise === 'ทดสอบ' ? ' ยังไม่ตัดเงินจริง' : '') : 'ยังไม่ได้ใส่ OMISE_SECRET_KEY ลูกค้าจ่ายผ่าน QR พร้อมเพย์ได้ตามปกติ'),
    item(h.trigger ? 'ok' : 'no', `ตัวตรวจยอดอัตโนมัติทุก ${h.checkEvery || 10} นาที`, h.trigger ? 'ทำงานอยู่ ช่วยยืนยันยอดแอปธนาคารแม้ลูกค้าปิดหน้าเว็บ' : 'ยังไม่ได้ติดตั้ง', h.trigger ? '' : '<button type="button" class="outline" id="doSetup">ติดตั้งตอนนี้</button>'),
    item('ok', 'ที่อยู่ webhook สำหรับ Opn Payments', `นำไปใส่ใน Dashboard > Webhooks: <code>${esc(h.webhook || h.url || '')}</code>`),
    srv ? item(h.mail ? 'ok' : 'warn', 'อีเมลส่งลิงก์ Google Drive (SMTP)', h.mail ? 'พร้อมส่ง' : 'ยังไม่ได้ตั้งค่า SMTP ลูกค้ายังเปิดลิงก์ได้ที่หน้า “คำสั่งซื้อของฉัน”') : item(h.mailQuota > 20 ? 'ok' : 'warn', 'โควตาส่งอีเมลวันนี้', 'เหลือ ' + h.mailQuota + ' ฉบับ'),
    item(h.notify ? 'ok' : 'warn', 'อีเมลแจ้งเตือนร้าน', h.notify ? esc(h.notify) : 'ยังไม่ได้ตั้ง NOTIFY_EMAIL จะไม่ได้รับแจ้งคำสั่งซื้อ สลิป และแชทใหม่'),
    item(h.shopUrl ? 'ok' : 'warn', 'ที่อยู่หน้าร้าน (SHOP_URL)', h.shopUrl ? esc(h.shopUrl) : 'แนะนำให้ตั้ง เพื่อให้ธนาคารพากลับมาที่ร้านของคุณเท่านั้น'),
    srv ? item(h.lastBackup ? 'ok' : 'warn', 'สำรองข้อมูลอัตโนมัติทุกวัน', h.lastBackup ? `ล่าสุด ${esc(h.lastBackup)} · เก็บไว้ ${h.backups} ชุด · ฐานข้อมูล ${kb(h.dbSize)}` : 'ยังไม่มีไฟล์สำรอง') : '',
    item(h.missingFiles ? 'warn' : 'ok', 'ลิงก์ Google Drive ของสินค้า', h.missingFiles ? `ยังไม่มีลิงก์ ${h.missingFiles} รายการ ระบบจะยังส่งไฟล์รายการนั้นไม่ได้` : 'ครบทุกรายการ', h.missingFiles ? '<a class="outline" href="#files">ใส่ลิงก์</a>' : ''),
  ].join('');
  $('sysBtns').innerHTML = srv ? `<button type="button" class="outline" id="doCheck">ตรวจยอดที่ค้างตอนนี้</button>${ME.role === 'owner' ? `<button type="button" class="outline" id="doBackup">สำรองข้อมูลตอนนี้</button>${DEMO ? '' : `<a class="outline" href="${esc(fileUrl('/api/admin/backup'))}" download>ดาวน์โหลดไฟล์สำรอง</a>`}` : ''}` : '';
  if ($('doSetup')) $('doSetup').onclick = () => run($('doSetup'), async () => { await call('setup'); toast('ติดตั้งแล้ว'); LOADERS.system(); });
  if ($('doCheck')) $('doCheck').onclick = () => run($('doCheck'), async () => { const r = await call('checkPending'); toast(`ตรวจแล้ว ${r.checked} รายการ`); LOADERS.system(); });
  if ($('doBackup')) $('doBackup').onclick = () => run($('doBackup'), async () => { const r = await call('backup'); toast('สำรองข้อมูลแล้ว: ' + r.file); LOADERS.system(); });
  $('logs').tBodies[0].innerHTML = h.logs.map(l => `<tr><td data-l="เวลา">${esc(l.at)}</td><td data-l="ประเภท"><span class="pill">${esc(l.type)}</span></td><td data-l="รายละเอียด">${esc(l.text)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">ยังไม่มีบันทึก</td></tr>';
};

// ---------- โหมดตัวอย่าง (ข้อมูลสมมติในเบราว์เซอร์) ----------
let M = null;
function demoSlip(o) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420"><rect width="300" height="420" rx="16" fill="#fff"/><rect width="300" height="70" rx="16" fill="#138f2d"/><text x="150" y="44" font-family="sans-serif" font-size="20" fill="#fff" text-anchor="middle">โอนเงินสำเร็จ (ตัวอย่าง)</text><text x="24" y="120" font-family="sans-serif" font-size="15" fill="#666">จาก</text><text x="24" y="144" font-family="sans-serif" font-size="17" fill="#222">${esc(o['ชื่อ'])}</text><text x="24" y="190" font-family="sans-serif" font-size="15" fill="#666">ไปยัง</text><text x="24" y="214" font-family="sans-serif" font-size="17" fill="#222">${esc(S.name || 'ร้าน')} (พร้อมเพย์)</text><text x="24" y="270" font-family="sans-serif" font-size="15" fill="#666">จำนวนเงิน</text><text x="24" y="304" font-family="sans-serif" font-size="30" fill="#138f2d">${esc(baht(o['ยอดชำระ']))} บาท</text><text x="24" y="360" font-family="sans-serif" font-size="13" fill="#999">${esc(o['เวลา'])}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
function mockData() {
  const now = new Date();
  const d = (days, h) => { const t = new Date(now - days * 864e5); return `${ymd(t)} ${z(h)}:${z((days * 7 + h) % 60)}`; };
  const names = ['ครูสมใจ ใจดี', 'ครูวิไล รักเรียน', 'ครูประเสริฐ สอนสนุก', 'ครูมาลี ใจงาม', 'ครูสุดา ยิ้มแย้ม', 'ครูธนา ขยันดี', 'ครูนภา ใจเย็น', 'ครูอรุณ แสงทอง'];
  const pick = ['thai-p1-sheets', 'onet-p6-exam', 'math-p4-slides', 'coopone', 'bundle-p1', 'eng-game-cards', 'grades', 'class-decor', 'thai-k-trace', 'sci-m1-plan', 'attendance', 'onet-p6-exam', 'thai-p1-sheets', 'math-p4-slides', 'eng-game-cards', 'bundle-p1', 'onet-p6-exam', 'class-decor'];
  const sts = ['รอชำระเงิน', 'รอชำระเงิน', 'ส่งไฟล์แล้ว', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ตรวจสอบยอด', 'ส่งไฟล์แล้ว', 'ชำระไม่สำเร็จ', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ยกเลิก', 'ส่งไฟล์แล้ว'];
  const orders = pick.map((id, i) => {
    const p = P.find(x => x.id === id) || P[0], price = p.plans ? p.plans[0].p : (p.price || 0), bank = i % 4 === 3, day = Math.floor(i * 1.6);
    const st = price === 0 ? 'รอรับไฟล์' : bank && sts[i] !== 'ส่งไฟล์แล้ว' ? 'ส่งไฟล์แล้ว' : sts[i];
    return { 'เวลา': d(day, 9 + i % 9), 'เลขคำสั่งซื้อ': 'KJF69' + z(12) + z(30 - Math.min(day, 29)) + '-' + (204811 + i * 37), 'ชื่อ': names[i % names.length], 'โรงเรียน': i % 2 ? 'โรงเรียนบ้านตัวอย่าง' : '', 'อีเมล': i % 5 === 4 ? '' : 'teacher' + (i + 1) + '@example.com', 'LINE': i % 5 === 4 ? 'kru' + (i + 1) : '', 'โทร': '', 'รายการ': p.name + (p.plans ? ' (' + p.plans[0].n + ')' : ''), 'ส่วนลด': 0, 'คูปอง': '', 'ยอดชำระ': price, 'วิธีชำระ': price === 0 ? 'ฟรี' : bank ? 'แอป KBANK' : 'QR พร้อมเพย์', 'สถานะ': st, 'รหัสรายการ Omise': bank && price ? 'chrg_test_' + (5000 + i) : '', 'หมายเหตุ': '', 'อัปเดตล่าสุด': d(day, 10 + i % 9), 'ส่งไฟล์เมื่อ': st === 'ส่งไฟล์แล้ว' ? d(day, 11 + i % 9) : '', 'หมายเหตุร้าน': '', 'ชำระเมื่อ': '', 'ยืนยันโดย': '', 'ยอดที่ได้รับ': '', 'สลิป': i === 0 || i === 9, _items: [{ id: p.id, cat: p.cat, name: p.name, price }], _ev: [{ at: d(day, 9 + i % 9), by: 'ลูกค้า', text: 'สั่งซื้อ ยอด ฿' + price }] };
  }).reverse();
  orders.forEach(o => { if (['ส่งไฟล์แล้ว', 'ชำระแล้ว'].includes(o['สถานะ'])) { o['ชำระเมื่อ'] = o['อัปเดตล่าสุด']; o['ยืนยันโดย'] = o['วิธีชำระ'].startsWith('แอป') ? 'ธนาคาร' : 'ครูใจฟู'; o['ยอดที่ได้รับ'] = o['ยอดชำระ']; o._ev.push({ at: o['ชำระเมื่อ'], by: o['ยืนยันโดย'], text: 'ยืนยันยอด ฿' + o['ยอดชำระ'] }); } });
  const chats = [
    { room: 'RDEMO1A2B3C', name: 'ครูสมใจ ใจดี', contact: 'teacher1@example.com', msgs: [['ลูกค้า', 'โอนแล้วนะคะ ส่งสลิปในเว็บแล้วค่ะ', 0], ['ร้าน', 'ได้รับแล้วค่ะ กำลังตรวจยอดให้นะคะ', 1], ['ลูกค้า', 'ขอใบเสร็จในนามโรงเรียนด้วยได้ไหมคะ', 0]] },
    { room: 'RDEMO4D5E6F', name: 'ครูธนา ขยันดี', contact: 'kru6', msgs: [['ลูกค้า', 'ระบบบันทึกคะแนนใช้กับ ม.ต้น ได้ไหมครับ', 0]] },
    { room: 'RDEMO7G8H9J', name: '', contact: '', msgs: [['ลูกค้า', 'ชุดป้ายห้องเรียนมีโทนสีฟ้าไหมคะ', 1], ['ร้าน', 'ตอนนี้มีโทนพาสเทลชมพูค่ะ แก้สีใน Canva ได้เองนะคะ', 1]] },
  ];
  const products = P.map((p, i) => ({ ...p, active: true, sort: i * 10, drive: p.cat === 'material' && i % 3 ? 'https://drive.google.com/drive/folders/ตัวอย่าง-' + p.id : '', sold: (i * 7) % 13 }));
  const posts = [
    { id: 2, title: 'โปรเปิดเทอม ลด 15% ทุกชุดใบงาน', tag: 'โปรโมชัน', body: 'ใช้คูปอง NEWTEACHER ตอนชำระเงิน ถึงสิ้นเดือนนี้เท่านั้น', image: '', link: '#p-bundle-p1', link_text: 'ดูแพ็กรวม ป.1', pinned: true, published: true, at: d(1, 9) },
    { id: 1, title: 'ใหม่! ข้อสอบเตรียมสอบ ป.6 พร้อมเฉลยละเอียด', tag: 'สินค้าใหม่', body: 'ข้อสอบ 5 ชุด ตรงตามตัวชี้วัด มีเฉลยอธิบายทุกข้อ', image: '', link: '#p-onet-p6-exam', link_text: 'ดูรายละเอียด', pinned: false, published: true, at: d(6, 14) },
  ];
  const coupons = Object.entries(S.coupons || { 'ใจฟู10': 10 }).map(([code, pct], i) => ({ code, pct, used: 3 + i * 5, max_uses: i ? 50 : 0, expires: i ? ymd(new Date(now.getTime() + 20 * 864e5)) : '', active: true, note: i ? 'แจกครูบรรจุใหม่' : '' }));
  const admins = [{ id: 1, username: 'kru', name: 'ครูใจฟู', role: 'owner', active: true, lastLogin: d(0, 8) }, { id: 2, username: 'ann', name: 'แอดมินแอน', role: 'staff', active: true, lastLogin: d(1, 19) }];
  const logs = [['ยืนยันยอด', orders[3]['เลขคำสั่งซื้อ'] + ' ฿' + orders[3]['ยอดชำระ'] + ' โดย ครูใจฟู'], ['ส่งไฟล์', orders[4]['เลขคำสั่งซื้อ'] + ' ส่งอีเมลแล้ว (อัตโนมัติ)'], ['สลิป', orders[0]['เลขคำสั่งซื้อ'] + ' ลูกค้าส่งสลิป'], ['ผู้ดูแล', 'kru เข้าสู่ระบบ'], ['ระบบ', 'สำรองข้อมูลอัตโนมัติ']].map(([type, text], i) => ({ at: d(0, 15 - i), type, text }));
  const shop = Object.fromEntries(['name', 'tagline', 'promptpay', 'promptpayName', 'line', 'lineUrl', 'email', 'phone', 'ownerName', 'address', 'facebook', 'hours', 'sampleNote'].map(k => [k, S[k] ?? ''])); shop.bankPay = 'off';
  return { orders, chats, products, posts, coupons, admins, logs, shop };
}
const PAIDS = ['ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์'];
function mockFiles(o) { return o._items.map(i => { const p = M.products.find(x => x.id === i.id) || {}; return { name: i.name, cat: i.cat, link: p.drive || '' }; }); }
function mockDeliver(o) {
  const miss = mockFiles(o).filter(f => f.cat === 'material' && !f.link);
  if (!PAIDS.includes(o['สถานะ'])) throw new Error('คำสั่งซื้อนี้ยังไม่ได้ชำระเงิน');
  if (miss.length) return { sent: false, reason: 'ยังไม่มีลิงก์ Google Drive ของ ' + miss.map(f => f.name).join(', ') };
  if (!o['อีเมล']) return { sent: false, reason: 'ลูกค้าไม่ได้ให้อีเมล ลูกค้าเปิดลิงก์ได้ที่ “คำสั่งซื้อของฉัน” หรือส่งทาง LINE ' + o['LINE'] };
  o['สถานะ'] = 'ส่งไฟล์แล้ว'; o['ส่งไฟล์เมื่อ'] = 'เมื่อสักครู่'; o._ev.push({ at: 'เมื่อสักครู่', by: ME.name, text: 'ส่งลิงก์ Google Drive ทางอีเมล' });
  return { sent: true };
}
async function mock(op, b = {}) {
  M = M || mockData();
  await new Promise(r => setTimeout(r, 120));
  const strip = o => { const x = { ...o }; delete x._items; delete x._ev; return x; };
  const find = no => { const o = M.orders.find(x => x['เลขคำสั่งซื้อ'] === no); if (!o) throw new Error('ไม่พบคำสั่งซื้อ'); return o; };
  const paidAt = o => (o['ชำระเมื่อ'] || o['เวลา']).slice(0, 10);
  const waiting = () => M.orders.filter(o => ['รอชำระเงิน', 'ตรวจสอบยอด'].includes(o['สถานะ']) && !o['รหัสรายการ Omise'] && o['ยอดชำระ'] > 0);
  const ok = x => ({ ok: true, ...x });
  switch (op) {
    case 'login': return ok({ admin: { id: 1, username: 'kru', name: 'ครูใจฟู', role: 'owner' }, features: FEAT });
    case 'logout': case 'me': return ok({ admin: ME, features: FEAT });
    case 'dashboard': {
      const paid = M.orders.filter(o => PAIDS.includes(o['สถานะ'])), today = ymd(new Date());
      const sum = l => l.reduce((s, o) => s + o['ยอดชำระ'], 0), days = [];
      for (let i = 13; i >= 0; i--) { const k = ymd(new Date(Date.now() - i * 864e5)); days.push({ d: k, v: sum(paid.filter(o => paidAt(o) === k)) }); }
      const count = {}; M.orders.forEach(o => count[o['สถานะ']] = (count[o['สถานะ']] || 0) + 1);
      const top = {}; paid.forEach(o => top[o['รายการ']] = (top[o['รายการ']] || 0) + 1);
      return ok({ today: sum(paid.filter(o => paidAt(o) === today)), month: sum(paid.filter(o => paidAt(o).slice(0, 7) === today.slice(0, 7))), paidCount: paid.length, count, days, unread: M.chats.filter(c => c.msgs.some(m => m[0] === 'ลูกค้า' && !m[2])).length, top: Object.entries(top).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5), todo: M.orders.filter(o => ['รอชำระเงิน', 'ชำระแล้ว', 'ตรวจสอบยอด', 'รอรับไฟล์'].includes(o['สถานะ'])).length, waiting: waiting().map(strip), missingFiles: M.products.filter(p => p.cat === 'material' && p.active && !p.drive).length });
    }
    case 'report': {
      const inR = o => paidAt(o) >= b.from && paidAt(o) <= b.to, paid = M.orders.filter(o => PAIDS.includes(o['สถานะ']) && inR(o)), sold = paid.filter(o => o['ยอดชำระ'] > 0);
      const days = []; for (let t = new Date(b.from + 'T00:00'); ymd(t) <= b.to; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) { const k = ymd(t), l = sold.filter(o => paidAt(o) === k); days.push({ d: k, v: l.reduce((s, o) => s + o['ยอดชำระ'], 0), n: l.length }); }
      const rev = sold.reduce((s, o) => s + o['ยอดชำระ'], 0), prod = {}, cat = {}, meth = {};
      paid.forEach(o => o._items.forEach(i => { const p = prod[i.id] || (prod[i.id] = { name: i.name, n: 0, v: 0 }); p.n++; p.v += i.price; cat[CATS[i.cat]] = (cat[CATS[i.cat]] || 0) + i.price; }));
      sold.forEach(o => { const m = meth[o['วิธีชำระ']] || (meth[o['วิธีชำระ']] = { m: o['วิธีชำระ'], n: 0, v: 0 }); m.n++; m.v += o['ยอดชำระ']; });
      const pend = M.orders.filter(o => ['รอชำระเงิน', 'ตรวจสอบยอด'].includes(o['สถานะ']) && o['เวลา'].slice(0, 10) >= b.from && o['เวลา'].slice(0, 10) <= b.to);
      return ok({ from: b.from, to: b.to, revenue: rev, orders: sold.length, avg: sold.length ? Math.round(rev / sold.length) : 0, discount: 0, free: paid.length - sold.length, pending: { n: pend.length, v: pend.reduce((s, o) => s + o['ยอดชำระ'], 0) }, cancelled: M.orders.filter(o => ['ยกเลิก', 'ชำระไม่สำเร็จ'].includes(o['สถานะ']) && inR(o)).length, prev: Math.round(rev * 0.8), days, byProduct: Object.values(prod).sort((x, y) => y.v - x.v), byCat: Object.entries(cat).map(([c, v]) => ({ cat: c, v })).sort((x, y) => y.v - x.v), byMethod: Object.values(meth), byCoupon: M.coupons.slice(0, 1).map(c => ({ code: c.code, n: 2, disc: 79 })) });
    }
    case 'orders': { const q = (b.q || '').toLowerCase(); const l = (b.status === 'รอยืนยันยอด' ? waiting() : M.orders.filter(o => !b.status || o['สถานะ'] === b.status)).filter(o => !q || Object.values(o).join(' ').toLowerCase().includes(q)); return ok({ total: l.length, orders: l.map(strip) }); }
    case 'order': { const o = find(b.no); return ok({ order: strip(o), files: mockFiles(o), events: o._ev, canConfirm: UNPAID.includes(o['สถานะ']) }); }
    case 'confirm': { const o = find(b.no); if (!UNPAID.includes(o['สถานะ'])) throw new Error('ยืนยันยอดไปแล้ว'); Object.assign(o, { 'สถานะ': 'ชำระแล้ว', 'ชำระเมื่อ': ymd(new Date()) + ' 12:00', 'ยืนยันโดย': ME.name, 'ยอดที่ได้รับ': Number(b.amount) }); o._ev.push({ at: 'เมื่อสักครู่', by: ME.name, text: 'ยืนยันยอด ฿' + b.amount + (b.note ? ' · ' + b.note : '') }); M.logs.unshift({ at: 'เมื่อสักครู่', type: 'ยืนยันยอด', text: b.no + ' ฿' + b.amount }); return ok({ delivered: b.deliver ? mockDeliver(o) : null }); }
    case 'setStatus': { const o = find(b.no); o['สถานะ'] = b.status; o['หมายเหตุร้าน'] = b.shopNote || ''; o._ev.push({ at: 'เมื่อสักครู่', by: ME.name, text: 'เปลี่ยนสถานะเป็น ' + b.status }); return ok({ delivered: b.status === 'ชำระแล้ว' && b.deliver ? mockDeliver(o) : null }); }
    case 'deliver': return ok({ result: mockDeliver(find(b.no)) });
    case 'verify': { const o = find(b.no); return ok({ result: { status: PAIDS.includes(o['สถานะ']) ? 'successful' : 'pending', orderStatus: o['สถานะ'] } }); }
    case 'chats': return ok({ rooms: M.chats.map(c => { const l = c.msgs[c.msgs.length - 1]; return { room: c.room, name: c.name, contact: c.contact, last: l[1], from: l[0], at: ymd(new Date()) + ' 1' + (c.msgs.length) + ':05', unread: c.msgs.filter(m => m[0] === 'ลูกค้า' && !m[2]).length }; }) });
    case 'thread': { const c = M.chats.find(x => x.room === b.room); c.msgs.forEach(m => { if (m[0] === 'ลูกค้า') m[2] = 1; }); return ok({ messages: c.msgs.map((m, i) => ({ from: m[0], text: m[1], at: 'วันนี้ 1' + i + ':0' + i, name: c.name, contact: c.contact, by: m[0] === 'ร้าน' ? 'ครูใจฟู' : '' })) }); }
    case 'reply': { M.chats.find(x => x.room === b.room).msgs.push(['ร้าน', b.text, 1]); return ok(); }
    case 'files': return ok({ files: M.products.filter(p => p.cat === 'material').map(p => ({ id: p.id, name: p.name, link: p.drive, active: p.active })) });
    case 'saveFiles': b.files.forEach(f => { const p = M.products.find(x => x.id === f.id); if (p) p.drive = f.link; }); return ok();
    case 'products': return ok({ products: M.products });
    case 'saveProduct': { const x = b.product; if (!x.name) throw new Error('กรุณาใส่ชื่อสินค้า'); const i = M.products.findIndex(p => p.id === x.id); if (b.isNew && i >= 0) throw new Error('มีรหัสสินค้านี้แล้ว'); const plans = (x.plans || []).map(p => ({ ...p, p: Number(p.p) || 0 })); const v = { ...x, price: Number(x.price) || 0, plans: plans.length ? plans : undefined, sold: i >= 0 ? M.products[i].sold : 0 }; if (i >= 0) M.products[i] = v; else M.products.push(v); return ok({ id: x.id }); }
    case 'deleteProduct': { const p = M.products.find(x => x.id === b.id); if (p.sold) { p.active = false; return ok({ hidden: true }); } M.products = M.products.filter(x => x.id !== b.id); return ok({ hidden: false }); }
    case 'upload': return ok({ url: b.image });
    case 'posts': return ok({ posts: M.posts });
    case 'savePost': { const x = b.post; if (!x.title) throw new Error('กรุณาใส่หัวข้อโพส'); const i = M.posts.findIndex(p => p.id === x.id); if (i >= 0) M.posts[i] = { ...M.posts[i], ...x }; else M.posts.unshift({ ...x, id: Date.now(), at: 'เมื่อสักครู่' }); return ok(); }
    case 'deletePost': M.posts = M.posts.filter(p => p.id != b.id); return ok();
    case 'coupons': return ok({ coupons: M.coupons });
    case 'saveCoupon': { const x = b.coupon; if (!x.code || !(x.pct > 0)) throw new Error('กรอกรหัสและส่วนลด'); const i = M.coupons.findIndex(c => c.code === x.code), v = { ...x, pct: Number(x.pct), max_uses: Number(x.max_uses) || 0, used: i >= 0 ? M.coupons[i].used : 0 }; if (i >= 0) M.coupons[i] = v; else M.coupons.push(v); return ok(); }
    case 'deleteCoupon': M.coupons = M.coupons.filter(c => c.code !== b.code); return ok();
    case 'settings': return ok({ shop: M.shop, server: { omise: '', mail: false, shopUrl: '' } });
    case 'saveSettings': Object.assign(M.shop, b.shop); return ok();
    case 'password': throw new Error('โหมดตัวอย่าง เปลี่ยนรหัสผ่านไม่ได้');
    case 'admins': return ok({ admins: M.admins });
    case 'saveAdmin': { const x = b.admin; if (x.id) Object.assign(M.admins.find(a => a.id === x.id), { name: x.name, role: x.role, active: x.active }); else { if (!x.password || x.password.length < 10) throw new Error('รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร'); M.admins.push({ id: Date.now(), username: x.username, name: x.name || x.username, role: x.role, active: x.active, lastLogin: '' }); } return ok(); }
    case 'deleteAdmin': M.admins = M.admins.filter(a => a.id != b.id); return ok();
    case 'health': return ok({ server: true, node: 'v22', uptime: 3 * 86400, omise: '', trigger: true, checkEvery: 10, notify: '', shopUrl: '', mail: false, webhook: 'https://โดเมนของคุณ/api/omise', lastBackup: 'shop-' + ymd(new Date()) + '.db', backups: 14, dbSize: 380000, missingFiles: M.products.filter(p => p.cat === 'material' && p.active && !p.drive).length, logs: M.logs });
    case 'checkPending': return ok({ checked: 0 });
    case 'backup': return ok({ file: 'shop-' + ymd(new Date()) + '.db' });
  }
  throw new Error('ไม่รู้จักคำสั่ง');
}

// ---------- เริ่ม ----------
if (DEMO) { $('demoBar').hidden = false; $('user').value = 'kru'; }
if (SERVER) call('me').then(r => { ME = r.admin; FEAT = r.features || []; start(); }).catch(e => { if ($('login').hidden) showLogin(e.message); });
else if (DEMO || token) start(); else showLogin();
}
