/* CoopOne ระบบสหกรณ์ร้านค้าโรงเรียน — ทำงานออฟไลน์ เก็บข้อมูลใน IndexedDB ของเบราว์เซอร์ */
'use strict';

// ---------- ฐานข้อมูล ----------
const STORES = ['kv', 'users', 'members', 'shares', 'sales', 'expenses', 'history', 'shifts'];
let idb, dbBlocked = false;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('school-coop', 3);
    r.onupgradeneeded = () => STORES.forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
    r.onsuccess = () => {
      const db = r.result;
      // มีรุ่นใหม่เปิดในอีกหน้าต่าง: ปิดฐานข้อมูลของหน้านี้แล้วโหลดใหม่ ไม่ให้รุ่นใหม่ค้าง
      db.onversionchange = () => { db.close(); location.reload(); };
      res(db);
    };
    r.onerror = () => rej(r.error);
    r.onblocked = () => (dbBlocked = true, bootMsg('กำลังอัปเดตฐานข้อมูล แต่ยังมีหน้าต่าง CoopOne รุ่นเก่าเปิดค้างอยู่',
      'ปิดหน้าต่างหรือแท็บ CoopOne อื่นทั้งหมด (รวมถึงหน้าเว็บที่เปิดไว้) แล้วหน้านี้จะเปิดต่อเอง ถ้ายังค้าง ให้ปิด Edge/Chrome ทั้งหมดแล้วเปิดใหม่'));
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = idb.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}
const dbAll = s => tx(s, 'readonly', st => st.getAll());
const dbPut = (s, v) => tx(s, 'readwrite', st => st.put(v));
const dbClear = s => tx(s, 'readwrite', st => st.clear());

// ข้อมูลทั้งหมดอยู่ในหน่วยความจำ (ขนาดโรงเรียนเดียวรับได้สบาย)
const D = { users: [], members: [], shares: [], sales: [], expenses: [], shifts: [] };
let S = {}; // settings
const DEFAULTS = {
  school: 'โรงเรียน', shareValue: 10, entryFee: 5,
  yearName: '2569', yearStart: '2026-05-16', yearEnd: '2027-03-31',
  categories: ['อาหาร/ขนม', 'เครื่องดื่ม', 'เครื่องเขียน', 'อื่นๆ'],
  lastBackup: null,
  org: { director: '', coopTeacher: '', auditor: '', affiliation: '', district: '', province: '' },
  setupDone: {}
};
async function loadAll() {
  for (const s of Object.keys(D)) D[s] = await dbAll(s);
  const kv = await dbAll('kv');
  const st = kv.find(x => x.id === 'settings');
  const cc = kv.find(x => x.id === 'collector'); C = cc ? cc.value : null;
  S = Object.assign({}, DEFAULTS, st ? st.value : {});
  S.org = Object.assign({}, DEFAULTS.org, S.org || {}); S.setupDone = S.setupDone || {};
}
async function saveSettings() { await dbPut('kv', { id: 'settings', value: S }); markDirty(); }
async function save(store, obj) {
  await dbPut(store, obj); markDirty();
  const arr = D[store]; const i = arr.findIndex(x => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
}

// ---------- เครื่องมือ ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const money = (n, d = 2) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d });
const baht = (n, d = 0) => '฿' + money(n, d);
const todayISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const isoOf = ts => { const d = new Date(ts); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const thDate = (iso, o = { day: 'numeric', month: 'short', year: 'numeric' }) => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('th-TH', o) : '–';
const thTime = ts => new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
const inYear = iso => iso >= S.yearStart && iso <= S.yearEnd;
async function hashPin(pin) {
  const data = new TextEncoder().encode('coop:' + pin);
  if (crypto.subtle) {
    const h = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; for (const b of data) { h ^= b; h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
}
function toast(msg) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
function modal(html, onMount) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="card">${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  onMount && onMount(m, () => m.remove());
  return m;
}
function ask(msg, okText = 'ยืนยัน', danger = false) {
  return new Promise(res => {
    modal(`<h3>${esc(msg)}</h3><div class="row" style="justify-content:flex-end;margin-top:16px">
      <button class="btn" data-x>ยกเลิก</button><button class="btn ${danger ? 'dan' : 'pri'}" data-ok>${esc(okText)}</button></div>`,
      (m, close) => {
        $('[data-x]', m).onclick = () => { close(); res(false); };
        $('[data-ok]', m).onclick = () => { close(); res(true); };
      });
  });
}
function download(name, text, type = 'application/json') {
  saveBlob(name, new Blob([text], { type }));
}
// แอป Android (android/) ใส่ window.CoopNative ให้: บันทึก/แชร์ไฟล์ พิมพ์ และบลูทูธทำผ่านตัวแอป
const NATIVE = window.CoopNative || null;
const blobB64 = async blob => b64enc(new Uint8Array(await blob.arrayBuffer()));
async function saveBlob(name, blob) {
  if (NATIVE) return NATIVE.saveFile(name, blob.type || 'application/octet-stream', await blobB64(blob));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- ข้อมูลสรุปสมาชิก ----------
const memberById = id => D.members.find(m => m.id === id);
function sharesOf(id) { return D.shares.filter(s => s.memberId === id).reduce((a, s) => a + (s.kind === 'buy' ? s.qty : -s.qty), 0); }
const liveSales = () => D.sales.filter(s => !s.voided);
function purchasesOf(id) { return liveSales().filter(s => s.memberId === id && inYear(isoOf(s.ts))).reduce((a, s) => a + s.amount, 0); }
const memberLabel = m => `${m.id} ${m.name}`;
const typeTag = t => t === 'teacher' ? '<span class="tag g">ครู</span>' : '<span class="tag b">นักเรียน</span>';
const statusTag = s => ({ active: '<span class="tag g">ปกติ</span>', left: '<span class="tag x">ลาออก</span>', graduated: '<span class="tag x">จบการศึกษา</span>' }[s] || '');

// ---------- สถานะการใช้งาน ----------
let me = null; // ผู้ใช้ที่เข้าสู่ระบบ
const isTeacher = () => me && me.role === 'teacher';
// โลโก้ CoopOne (กันสาดร้านค้า + เหรียญเลข 1) ใช้บนพื้นเขียว
const LOGO = '<svg viewBox="96 96 320 320" width="72%" height="72%" aria-hidden="true"><path d="M116 116H396V166A35 35 0 0 1 326 166A35 35 0 0 1 256 166A35 35 0 0 1 186 166A35 35 0 0 1 116 166Z" fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round"/><path d="M140 222V384H372V222" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/><circle cx="256" cy="310" r="64" fill="#FACC15"/><path d="M243 288L262 275L277 275L277 344L258 344L258 297L243 304Z" fill="#15803D" stroke="#15803D" stroke-width="5" stroke-linejoin="round"/></svg>';
// ไอคอนเส้น (วาดเอง ไม่ต้องโหลดจากอินเทอร์เน็ต)
const ICONS = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  pos: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2.5l2.6 12.4a2 2 0 0 0 2 1.6h9.6a2 2 0 0 0 2-1.6L22 7H5.2"/>',
  exp: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  members: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  dividend: '<circle cx="8" cy="8" r="6"/><path d="M18.1 10.4A6 6 0 1 1 10.3 18"/><path d="M7 6h1v4"/><path d="m16.7 13.9.7.7-2.8 2.8"/>',
  reports: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  settings: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  pie: '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16a3 3 0 0 1 6 0"/><path d="M14 10h5M14 14h3"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="7" width="4" height="4"/><path d="M14 7h3v3M14 14h3v3h-3zM7 14h4v3"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
// ธีมสว่าง / มืด (จำไว้ในเครื่อง)
const applyTheme = () => { document.documentElement.dataset.theme = localStorage.getItem('coop-theme') === 'dark' ? 'dark' : 'light'; };
applyTheme();
const NAV = [
  ['dash', 'แดชบอร์ด', true], ['pos', 'ขายสินค้า (POS)', false], ['exp', 'รายจ่าย / ซื้อสินค้า', true],
  ['members', 'สมาชิกและหุ้น', true], ['dividend', 'ปันผล / เฉลี่ยคืน', true], ['reports', 'รายงาน', true], ['settings', 'ตั้งค่า', true]
];
const MOBILE = [['dash', 'หน้าหลัก'], ['pos', 'ขาย'], ['exp', 'รายจ่าย'], ['members', 'สมาชิก'], ['more', 'เพิ่มเติม']];

const MORE = ['dividend', 'reports', 'settings'];
function moreMenu() {
  modal(`<h3>เพิ่มเติม</h3><div class="grid">${NAV.filter(n => MORE.includes(n[0])).map(n => `<button class="btn block" data-go="${n[0]}">${ic(n[0])} ${n[1]}</button>`).join('')}
    <button class="btn block" data-out>${ic('logout')} ออกจากระบบ</button><button class="btn" data-x>ปิด</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    $('[data-out]', m).onclick = () => { close(); logout(); };
    m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { close(); go(b.dataset.go); });
  });
}
function route() { return (location.hash.replace('#/', '') || (isTeacher() ? 'dash' : 'pos')).split('?')[0]; }
function go(r) { location.hash = '#/' + r; }

function shell(title, sub, body) {
  const r = route();
  const nav = NAV.filter(n => isTeacher() || !n[2]).map(n => `<a class="nav ${r === n[0] ? 'on' : ''}" href="#/${n[0]}">${ic(n[0])}<span>${n[1]}</span></a>`).join('');
  const tabs = (isTeacher() ? MOBILE : [['pos', 'ขาย']]).map(n => `<a class="${r === n[0] || (n[0] === 'more' && MORE.includes(r)) ? 'on' : ''}" ${n[0] === 'more' ? 'id="more" href="#"' : `href="#/${n[0]}"`}>${ic(n[0])}<span>${n[1]}</span></a>`).join('');
  const role = isTeacher() ? 'ครูที่ปรึกษา' : 'แคชเชียร์';
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<div class="app">
    <aside class="side"><div class="brand"><div class="logo">${LOGO}</div><div><b>CoopOne</b><small>สหกรณ์ร้านค้า${esc(S.school)}</small></div></div>
      <div class="navh">เมนู</div>${nav}<div class="spacer"></div>
      <div class="tip"><b>ข้อมูลอยู่ในเครื่องนี้</b>ใช้งานได้แม้ไม่มีอินเทอร์เน็ต อย่าลืมสำรองข้อมูลทุกสัปดาห์</div>
      <a class="nav" id="logout">${ic('logout')}<span>ออกจากระบบ</span></a></aside>
    <main class="main"><div class="head"><div><h1>${title}</h1><p>${sub}</p></div>
      <div class="chips"><span class="off ${navigator.onLine ? '' : 'offline'}">${navigator.onLine ? 'ออนไลน์' : 'ออฟไลน์'} · บันทึกในเครื่องแล้ว</span>
      <button class="iconbtn" id="theme" title="${dark ? 'โหมดสว่าง' : 'โหมดมืด'}">${ic(dark ? 'sun' : 'moon')}</button>
      <span class="who" id="who" title="ออกจากระบบ"><i>${esc((me.name || '?').replace(/^ครู/, '').trim().charAt(0) || '?')}</i>${role}: ${esc(me.name)}</span></div></div>
      ${body}</main></div><nav class="tabs-m">${tabs}</nav>`;
}
function render() {
  const root = $('#root');
  if (C) return renderCollector(root);
  if (!D.users.length) return renderSetup(root);
  if (!me) return renderLogin(root);
  let r = route();
  if (!isTeacher() && r !== 'pos') { go('pos'); return; }
  const page = PAGES[r] || PAGES.dash;
  page(root);
}
// ปุ่มบนแถบหัว/เมนู ผูกครั้งเดียวแบบ delegation (หน้าที่วาดใหม่เองก็ยังกดได้)
const logout = () => { me = null; sessionStorage.removeItem('me'); go(''); render(); };
document.addEventListener('click', async e => {
  const t = e.target.closest('#logout, #who, #theme, #more');
  if (!t) return;
  e.preventDefault();
  if (t.id === 'more') moreMenu();
  else if (t.id === 'logout') logout();
  else if (t.id === 'who') { if (await ask('ออกจากระบบ?', 'ออกจากระบบ')) logout(); }
  else { localStorage.setItem('coop-theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); applyTheme(); render(); }
});

// ---------- ตั้งค่าครั้งแรก ----------
function renderSetup(root) {
  root.innerHTML = `<div class="login"><div class="card">
    <div class="brand"><div class="logo">${LOGO}</div><div><b>ยินดีต้อนรับสู่ CoopOne</b><small>ระบบสหกรณ์ร้านค้าโรงเรียน · ตั้งค่าครั้งแรก</small></div></div>
    <label class="f">ชื่อโรงเรียน</label><input class="inp" id="sc" placeholder="เช่น โรงเรียนบ้านหนองบัว">
    <label class="f">ชื่อครูที่ปรึกษา (ผู้ดูแลระบบ)</label><input class="inp" id="tn" placeholder="เช่น ครูสมศรี">
    <label class="f">ตั้งรหัส PIN 4–6 หลัก</label><input class="inp" id="pin" inputmode="numeric" type="password" maxlength="6">
    <label class="f">ยืนยัน PIN</label><input class="inp" id="pin2" inputmode="numeric" type="password" maxlength="6">
    <p class="muted" style="font-size:13px">ข้อมูลทั้งหมดจะเก็บในเครื่องนี้ ควรใช้คอมพิวเตอร์หน้าร้านเป็นเครื่องหลัก</p>
    <button class="btn pri block" id="go">เริ่มใช้งาน</button>
    <button class="btn block" id="restore" style="margin-top:8px">กู้คืนจากไฟล์สำรอง</button>
    <div class="orline">หรือ</div>
    <button class="btn out block" id="collector">${ic('scan')} ใช้มือถือเครื่องนี้เก็บเงิน (ส่งเข้าเครื่องแม่)</button>
    <input type="file" id="rf" accept=".json,application/json" hidden></div></div>`;
  $('#go').onclick = async () => {
    const sc = $('#sc').value.trim(), tn = $('#tn').value.trim(), p = $('#pin').value, p2 = $('#pin2').value;
    if (!sc || !tn) return toast('กรอกชื่อโรงเรียนและชื่อครู');
    if (!/^\d{4,6}$/.test(p)) return toast('PIN ต้องเป็นตัวเลข 4–6 หลัก');
    if (p !== p2) return toast('PIN ไม่ตรงกัน');
    S.school = sc; await saveSettings();
    const u = { id: uid(), name: tn, role: 'teacher', pin: await hashPin(p), active: true };
    await save('users', u); me = u; sessionStorage.setItem('me', u.id); go('dash'); render();
  };
  $('#restore').onclick = () => $('#rf').click();
  $('#rf').onchange = e => restoreFile(e.target.files[0]);
  $('#collector').onclick = collectorStart;
}

// ---------- เข้าสู่ระบบ ----------
function renderLogin(root) {
  const users = D.users.filter(u => u.active);
  let sel = users.length === 1 ? users[0] : null, pin = '';
  const draw = () => {
    root.innerHTML = `<div class="login"><div class="card">
      <div class="brand"><div class="logo">${LOGO}</div><div><b>CoopOne</b><small>สหกรณ์ร้านค้า${esc(S.school)}</small></div></div>
      <label class="f">เลือกผู้ใช้</label><div class="row">${users.map(u => `<button class="pill ${sel && sel.id === u.id ? 'on' : ''}" data-u="${u.id}">${esc(u.name)} · ${u.role === 'teacher' ? 'ครู' : 'นักเรียน'}</button>`).join('')}</div>
      ${sel ? `<label class="f">กรอก PIN ของ ${esc(sel.name)}</label><div class="pinrow">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div>
      <div class="kp">${[7, 8, 9, 4, 5, 6, 1, 2, 3].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="c">ล้าง</button><button data-k="0">0</button><button data-k="ok" style="background:var(--green);border-color:var(--green);color:#fff">เข้า</button></div>` : ''}
    </div></div>`;
    $$('[data-u]').forEach(b => b.onclick = () => { sel = users.find(u => u.id === b.dataset.u); pin = ''; draw(); });
    $$('[data-k]').forEach(b => b.onclick = () => key(b.dataset.k));
  };
  const key = async k => {
    if (k === 'c') pin = ''; else if (k === 'ok') return tryLogin(); else if (pin.length < 6) pin += k;
    draw();
  };
  const tryLogin = async () => {
    if (!sel) return;
    if (await hashPin(pin) === sel.pin) { me = sel; sessionStorage.setItem('me', sel.id); location.hash = ''; render(); }
    else { pin = ''; draw(); toast('PIN ไม่ถูกต้อง'); }
  };
  document.onkeydown = e => {
    if (me || !sel) return;
    if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') { pin = pin.slice(0, -1); draw(); } else if (e.key === 'Enter') tryLogin();
  };
  draw();
}

// ---------- แดชบอร์ด ----------
function renderDash(root) {
  const t = todayISO();
  const sales = liveSales();
  const todayS = sales.filter(s => isoOf(s.ts) === t);
  const byDay = {};
  sales.forEach(s => { const d = isoOf(s.ts); byDay[d] = (byDay[d] || 0) + s.amount; });
  const dayKeys = Object.keys(byDay).sort().slice(-5);
  if (!dayKeys.includes(t)) { dayKeys.push(t); if (dayKeys.length > 5) dayKeys.shift(); }
  const max = Math.max(1, ...dayKeys.map(d => byDay[d] || 0));
  const month = t.slice(0, 7);
  const monthSales = sales.filter(s => isoOf(s.ts).slice(0, 7) === month).reduce((a, s) => a + s.amount, 0);
  const monthExp = D.expenses.filter(e => e.billDate.slice(0, 7) === month).reduce((a, e) => a + e.amount, 0);
  const active = D.members.filter(m => m.status === 'active');
  const byCat = {};
  todayS.forEach(s => { const c = s.cat || 'ไม่ระบุ'; byCat[c] = byCat[c] || { n: 0, a: 0 }; byCat[c].n++; byCat[c].a += s.amount; });
  const alerts = [];
  const daysSinceBk = S.lastBackup ? (Date.now() - S.lastBackup) / 864e5 : Infinity;
  if (daysSinceBk > 7) alerts.push(['r', 'ควรสำรองข้อมูล', S.lastBackup ? `สำรองครั้งล่าสุด ${Math.floor(daysSinceBk)} วันก่อน` : 'ยังไม่เคยสำรองข้อมูล กดที่ ตั้งค่า > สำรองข้อมูล']);
  D.expenses.filter(e => !e.photo).slice(-3).forEach(e => alerts.push(['a', 'รอแนบบิล', `บิล ${e.billNo || '–'} ${e.vendor} ${baht(e.amount)} ยังไม่ได้แนบรูปบิล`]));
  const lastSaleDay = [...new Set(sales.map(s => isoOf(s.ts)))].filter(d => d < t).sort().pop();
  if (lastSaleDay && !shiftsOn(lastSaleDay).length) alerts.push(['a', 'ยังไม่ปิดยอด', `วันที่ ${thDate(lastSaleDay)} มียอดขายแต่ยังไม่ได้นับเงินและปิดยอด`]);
  const lastExp = [...D.expenses].sort((a, b) => b.ts - a.ts)[0];
  if (lastExp) alerts.push(['g', 'รายจ่ายล่าสุด', `${esc(lastExp.desc || lastExp.vendor)} จาก ${esc(lastExp.vendor)} ${baht(lastExp.amount)}`]);

  const todaySum = todayS.reduce((a, s) => a + s.amount, 0);
  const yd = new Date(t + 'T00:00:00'); yd.setDate(yd.getDate() - 1);
  const ySum = byDay[isoOf(yd.getTime())] || 0;
  const pct = ySum ? Math.round((todaySum - ySum) / ySum * 100) : null;
  const delta = pct == null ? '' : `<span class="delta ${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}%</span>`;
  const hr = new Date().getHours();
  const hello = hr < 12 ? 'สวัสดีตอนเช้า' : hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
  root.innerHTML = shell('แดชบอร์ด', 'ภาพรวมการขายและสมาชิก', `
    <div class="hero"><div style="position:relative;z-index:1"><h2>${hello}, ${esc(me.name)}</h2><p>${thDate(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ยอดขายวันนี้</p><div class="big">${baht(todaySum)}</div></div>
      <div class="acts"><a class="btn w" href="#/pos">${ic('pos')} ขายสินค้า</a><a class="btn" href="#/exp">${ic('exp')} บันทึกรายจ่าย</a><a class="btn" href="#/reports">${ic('reports')} รายงาน</a><a class="btn" href="#/settings">${ic('scan')} รับข้อมูลจากมือถือ</a></div></div>
    ${setupChecklist()}
    <div class="grid stats">
      <div class="card stat"><div class="l"><span class="bdg">${ic('trend')}</span>ยอดขายวันนี้</div><div class="v">${baht(todaySum)}</div><div class="s">${delta}${todayS.length} รายการ${pct != null ? ' · เทียบเมื่อวาน' : ''}</div></div>
      <div class="card stat c2"><div class="l"><span class="bdg">${ic('cal')}</span>ยอดขายเดือนนี้</div><div class="v">${baht(monthSales)}</div><div class="s">${thDate(t, { month: 'long', year: 'numeric' })}</div></div>
      <div class="card stat c3"><div class="l"><span class="bdg">${ic('exp')}</span>รายจ่ายเดือนนี้</div><div class="v">${baht(monthExp)}</div><div class="s">ตามบิล · คงเหลือ ${baht(monthSales - monthExp)}</div></div>
      <div class="card stat c4"><div class="l"><span class="bdg">${ic('members')}</span>สมาชิก</div><div class="v">${active.length.toLocaleString()} คน</div><div class="s">${D.members.reduce((a, m) => a + sharesOf(m.id), 0).toLocaleString()} หุ้น</div></div>
    </div>
    <div class="grid two" style="grid-template-columns:1.4fr 1fr">
      <div class="card"><h3>${ic('chart')} ยอดขายล่าสุด (บาท)</h3><div class="bars">${dayKeys.map(d => `<div class="b ${d === t ? 'today' : ''}"><span>${money(byDay[d] || 0, 0)}</span><i style="height:${Math.max(2, (byDay[d] || 0) / max * 150)}px"></i><span>${thDate(d, { weekday: 'short', day: 'numeric' })}</span></div>`).join('')}</div></div>
      <div class="card"><h3>${ic('pie')} ยอดขายวันนี้ตามประเภท</h3>${Object.keys(byCat).length ? `<table class="t"><tr><th>ประเภท</th><th class="n">รายการ</th><th class="n">ยอดเงิน</th></tr>${Object.entries(byCat).sort((a, b) => b[1].a - a[1].a).map(([c, v]) => `<tr><td>${esc(c)}</td><td class="n">${v.n}</td><td class="n">${baht(v.a)}</td></tr>`).join('')}</table>` : '<p class="muted">ยังไม่มียอดขายวันนี้</p>'}</div>
    </div>
    <div class="card" style="margin-top:18px"><h3>${ic('bell')} แจ้งเตือน</h3>${alerts.length ? alerts.map(a => `<div class="alert"><span class="tag ${a[0]}">${a[1]}</span><span>${a[2]}</span></div>`).join('') : '<p class="muted">ไม่มีแจ้งเตือน</p>'}</div>`);
  $('#hideck') && ($('#hideck').onclick = async e => { e.preventDefault(); S.setupDone.hideChecklist = true; await saveSettings(); render(); });
}

// ---------- ขายสินค้า (POS) ----------
let pos = { memberId: null, general: false, amt: '', cat: null, note: '', recv: null };
function renderPOS(root) {
  const t = todayISO();
  const mine = liveSales().filter(s => isoOf(s.ts) === t).sort((a, b) => b.ts - a.ts);
  const m = pos.memberId ? memberById(pos.memberId) : null;
  const amount = Number(pos.amt || 0) / 100;
  const change = pos.recv != null ? pos.recv - amount : null;
  const sub = 'กรอกเลขสมาชิกและยอดเงินที่ซื้อ ไม่ต้องเลือกสินค้าทีละรายการ';
  root.innerHTML = shell('บันทึกยอดขาย', sub, `
  <div class="pos">
    <div class="grid">
      <div class="card"><h3><span class="step">1</span> สมาชิกผู้ซื้อ</h3>
        <div class="row"><input class="mid" id="mid" placeholder="เลขสมาชิก" value="${esc(pos.memberId || '')}" ${pos.general ? 'disabled' : ''}>
          <div class="mfound ${m ? '' : pos.general ? 'none' : (pos.typed ? 'bad' : 'none')}" id="mf">${m ? `<b>✓ ${esc(m.name)}${m.cls ? ` (${esc(m.cls)})` : ''}</b><small>${sharesOf(m.id)} หุ้น · ยอดซื้อสะสมปีนี้ ${baht(purchasesOf(m.id))}${m.status !== 'active' ? ' · <span class="red">สถานะ: ไม่ใช่สมาชิกปกติ</span>' : ''}</small>` : pos.general ? '<b>ลูกค้าทั่วไป</b><small>ยอดนี้ไม่นับเฉลี่ยคืน</small>' : (pos.typed ? '<b class="red">ไม่พบเลขสมาชิกนี้</b>' : '<small>พิมพ์เลขสมาชิก หรือเลือกลูกค้าทั่วไป</small>')}</div></div>
        <div class="row" style="margin-top:12px"><span class="muted">หรือ</span><button class="pill ${pos.general ? 'on' : ''}" id="gen">ลูกค้าทั่วไป (ไม่ใช่สมาชิก)</button><button class="pill" id="find">ค้นหาจากชื่อ</button><button class="pill scanbtn" id="scan">${ic('scan')} สแกนบัตร</button></div>
      </div>
      <div class="card"><h3><span class="step">2</span> ยอดเงินที่ซื้อ</h3>
        <div class="amt">฿${money(amount)}</div>
        <div class="grid two" style="grid-template-columns:1fr 1fr">
          <div class="kp">${[7, 8, 9, 4, 5, 6, 1, 2, 3, 0].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="00">00</button><button data-k="bk">⌫</button></div>
          <div><div class="muted" style="font-size:13px;margin-bottom:8px">ประเภทการซื้อ (ไม่บังคับ)</div>
            <div class="row">${S.categories.map(c => `<button class="pill ${pos.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
            <label class="f">หมายเหตุ</label><input class="inp" id="note" placeholder="เช่น ซื้อแทนผู้ปกครอง" value="${esc(pos.note)}"></div>
        </div>
      </div>
    </div>
    <div class="grid" style="align-content:start">
      <div class="card pay"><h3><span class="step">3</span> รับเงินและทอน</h3>
        <div class="kv"><b>ยอดชำระ</b><span class="big">${baht(amount, 2)}</span></div>
        <div class="row" style="margin:12px 0">${[20, 50, 100, 500].map(v => `<button class="pill ${pos.recv === v ? 'on' : ''}" data-r="${v}">฿${v}</button>`).join('')}<button class="pill ${pos.recv === amount && amount ? 'on' : ''}" data-r="exact">พอดี</button></div>
        <div class="kv muted"><span>รับเงิน</span><b style="color:var(--text)">${pos.recv != null ? baht(pos.recv, 2) : '–'}</b></div>
        <div class="kv muted"><span>เงินทอน</span><b style="color:${change < 0 ? 'var(--red)' : 'var(--text)'}">${change != null ? baht(change, 2) : '–'}</b></div>
        <button class="btn pri block" id="save" style="margin-top:10px">บันทึกยอดขาย (Enter)</button>
        <button class="btn dan block" id="clr" style="margin-top:8px">ล้างข้อมูล</button>
      </div>
      <div class="card recent"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>รายการล่าสุดวันนี้</b><span class="gt" style="font-size:13px">${mine.length} รายการ · ${baht(mine.reduce((a, s) => a + s.amount, 0))}</span></div>
        ${mine.slice(0, 8).map(s => { const mm = s.memberId && memberById(s.memberId); return `<div><span class="muted">${thTime(s.ts)}</span><span>${mm ? esc(mm.id + ' ' + mm.name) : 'ลูกค้าทั่วไป'}</span><span>${baht(s.amount, s.amount % 1 ? 2 : 0)}</span>${isTeacher() ? `<a href="#" data-void="${s.id}" class="red" style="font-size:12px">ยกเลิก</a>` : ''}</div>`; }).join('') || '<p class="muted">ยังไม่มีรายการ</p>'}
      </div>
      ${shiftCardHTML()}
    </div>
  </div>
  <button class="btn pri msave" id="save2">บันทึก ${baht(amount, 2)}${change != null && change >= 0 ? ' · ทอน ' + baht(change, 2) : ''}</button>`);
  const mid = $('#mid');
  mid.oninput = () => { const v = mid.value.trim(); const f = D.members.find(x => x.id.toLowerCase() === v.toLowerCase()); pos.memberId = f ? f.id : null; pos.typed = v; pos._mid = v; renderPOSKeep(); };
  if (pos._mid != null && !pos.memberId) mid.value = pos._mid;
  $('#gen').onclick = () => { pos.general = !pos.general; pos.memberId = null; pos.typed = ''; pos._mid = ''; renderPOS(root); };
  $('#find').onclick = () => findMember(id => { pos.memberId = id; pos.general = false; pos._mid = id; renderPOS(root); });
  $('#scan').onclick = () => scanMember(id => { pos.memberId = id; pos.general = false; pos._mid = id; pos.typed = id; renderPOS(root); toast('พบสมาชิก ' + id); });
  $('#shift').onclick = shiftDialog;
  $$('[data-k]').forEach(b => b.onclick = () => keyAmt(b.dataset.k));
  $$('[data-cat]').forEach(b => b.onclick = () => { pos.cat = pos.cat === b.dataset.cat ? null : b.dataset.cat; renderPOS(root); });
  $('#note').oninput = e => pos.note = e.target.value;
  $$('[data-r]').forEach(b => b.onclick = () => { pos.recv = b.dataset.r === 'exact' ? amount : Number(b.dataset.r); renderPOS(root); });
  $('#save').onclick = saveSale; $('#save2').onclick = saveSale;
  $('#clr').onclick = () => { pos = { memberId: null, general: false, amt: '', cat: null, note: '', recv: null }; renderPOS(root); };
  $$('[data-void]').forEach(a => a.onclick = e => { e.preventDefault(); voidSale(a.dataset.void); });
  document.onkeydown = e => {
    if (route() !== 'pos' || $('.modal')) return;
    const inField = e.target.tagName === 'INPUT';
    if (e.key === 'Enter') { e.preventDefault(); if (e.target.id === 'mid' && !Number(pos.amt)) { e.target.blur(); return; } saveSale(); return; }
    if (inField) return;
    if (/^\d$/.test(e.key)) keyAmt(e.key); else if (e.key === 'Backspace') keyAmt('bk'); else if (e.key === '.') { /* ทศนิยมใช้ 00 */ }
  };
  function renderPOSKeep() { const pos0 = mid.selectionStart; renderPOS(root); const n = $('#mid'); n.focus(); n.setSelectionRange(pos0, pos0); }
}
function keyAmt(k) {
  // กรอกเป็นบาท: กด 3 9 = 39.00 (เก็บภายในเป็นสตางค์)
  let b = pos.amt ? String(Number(pos.amt) / 100) : '';
  if (k === 'bk') b = b.slice(0, -1);
  else if (b.length < 6) b = (b === '0' ? '' : b) + k;
  pos.amt = b ? String(Math.round(Number(b) * 100)) : '';
  pos.recv = null;
  renderPOS($('#root'));
}
async function saveSale() {
  const amount = Number(pos.amt || 0) / 100;
  if (!amount) return toast('กรอกยอดเงินก่อน');
  if (!pos.memberId && !pos.general) return toast('กรอกเลขสมาชิก หรือเลือกลูกค้าทั่วไป');
  if (pos.recv != null && pos.recv < amount) return toast('รับเงินไม่พอ');
  await save('sales', { id: uid(), ts: Date.now(), amount, memberId: pos.memberId, cat: pos.cat, note: pos.note.trim(), by: me.id, byName: me.name, voided: false });
  toast(`บันทึกแล้ว ${baht(amount, 2)}${pos.recv != null ? ' · ทอน ' + baht(pos.recv - amount, 2) : ''}`);
  pos = { memberId: null, general: false, amt: '', cat: null, note: '', recv: null };
  renderPOS($('#root'));
  $('#mid') && $('#mid').focus();
}
function voidSale(id) {
  const s = D.sales.find(x => x.id === id);
  modal(`<h3>ยกเลิกรายการขาย ${baht(s.amount, 2)}</h3><p class="muted">${thTime(s.ts)} · รายการจะไม่ถูกลบ แต่จะไม่นับในยอดขาย</p>
    <label class="f">เหตุผล</label><input class="inp" id="why" placeholder="เช่น กรอกยอดผิด">
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ปิด</button><button class="btn dan" data-ok>ยกเลิกรายการ</button></div>`,
    (m, close) => {
      $('[data-x]', m).onclick = close;
      $('[data-ok]', m).onclick = async () => {
        const why = $('#why', m).value.trim(); if (!why) return toast('กรอกเหตุผล');
        await save('sales', Object.assign({}, s, { voided: true, voidReason: why, voidBy: me.name, voidTs: Date.now() }));
        close(); toast('ยกเลิกรายการแล้ว'); render();
      };
    });
}
function findMember(cb) {
  modal(`<h3>ค้นหาสมาชิก</h3><input class="inp" id="q" placeholder="พิมพ์ชื่อ เลขสมาชิก หรือชั้น"><div id="res" style="margin-top:10px;max-height:50vh;overflow:auto"></div>`, (m, close) => {
    const q = $('#q', m), res = $('#res', m);
    const draw = () => {
      const v = q.value.trim().toLowerCase();
      const list = D.members.filter(x => x.status === 'active' && (!v || (x.id + ' ' + x.name + ' ' + (x.cls || '')).toLowerCase().includes(v))).slice(0, 30);
      res.innerHTML = list.map(x => `<div class="alert" style="cursor:pointer" data-id="${esc(x.id)}"><b>${esc(x.id)}</b><span>${esc(x.name)}</span><span class="muted">${esc(x.cls || '')}</span></div>`).join('') || '<p class="muted">ไม่พบ</p>';
      $$('[data-id]', res).forEach(d => d.onclick = () => { close(); cb(d.dataset.id); });
    };
    q.oninput = draw; draw(); q.focus();
  });
}

// ---------- รายจ่าย / ซื้อสินค้า ----------
let expUI = { filter: 'all', month: null, type: 'goods', photo: null };
function renderExp(root) {
  const months = [...new Set(D.expenses.map(e => e.billDate.slice(0, 7)).concat([todayISO().slice(0, 7)]))].sort().reverse();
  expUI.month = expUI.month || months[0];
  const inMonth = D.expenses.filter(e => e.billDate.slice(0, 7) === expUI.month);
  const list = inMonth.filter(e => expUI.filter === 'all' || e.type === expUI.filter).sort((a, b) => b.billDate.localeCompare(a.billDate) || b.ts - a.ts);
  const sum = a => a.reduce((x, e) => x + e.amount, 0);
  const goods = inMonth.filter(e => e.type === 'goods'), other = inMonth.filter(e => e.type === 'other'), noPhoto = inMonth.filter(e => !e.photo);
  const vendors = [...new Set(D.expenses.map(e => e.vendor))];
  const mLabel = mo => thDate(mo + '-01', { month: 'long', year: 'numeric' });
  root.innerHTML = shell('รายจ่ายและการซื้อสินค้า', 'บันทึกทุกครั้งที่จ่ายเงิน โดยอ้างอิงเลขที่และรูปบิลจากร้านค้า', `
    <div class="grid stats">
      <div class="card stat"><div class="l">รายจ่ายเดือนนี้</div><div class="v">${baht(sum(inMonth))}</div><div class="s">${inMonth.length} บิล · ${mLabel(expUI.month)}</div></div>
      <div class="card stat"><div class="l">ซื้อสินค้าเข้าร้าน</div><div class="v">${baht(sum(goods))}</div><div class="s">${goods.length} บิล</div></div>
      <div class="card stat"><div class="l">ค่าใช้จ่ายดำเนินงาน</div><div class="v">${baht(sum(other))}</div><div class="s">${other.length} บิล</div></div>
      <div class="card stat"><div class="l">ยังไม่แนบรูปบิล</div><div class="v">${noPhoto.length} บิล</div><div class="s ${noPhoto.length ? 'red' : ''}">${noPhoto.length ? 'ควรแนบก่อนปิดเดือน' : 'ครบแล้ว'}</div></div>
    </div>
    <div class="grid two" style="grid-template-columns:1fr 340px;align-items:start">
      <div><div class="row" style="margin-bottom:12px">
        ${[['all', 'ทั้งหมด'], ['goods', 'ซื้อสินค้า'], ['other', 'ค่าใช้จ่ายอื่น']].map(f => `<button class="pill ${expUI.filter === f[0] ? 'on' : ''}" data-f="${f[0]}">${f[1]}</button>`).join('')}
        <span class="grow"></span><select class="inp" id="mon" style="width:auto">${months.map(mo => `<option value="${mo}" ${mo === expUI.month ? 'selected' : ''}>${mLabel(mo)}</option>`).join('')}</select></div>
        <div class="tw"><table class="t"><tr><th>วันที่</th><th>เลขที่บิล</th><th>ร้านค้า / รายการ</th><th>ประเภท</th><th class="n">ยอดเงิน</th><th>บิล</th></tr>
        ${list.map(e => `<tr class="click" data-e="${e.id}"><td>${thDate(e.billDate, { day: 'numeric', month: 'short' })}</td><td>${esc(e.billNo || '–')}</td><td>${esc(e.vendor)}${e.desc ? ' · ' + esc(e.desc) : ''}</td><td>${e.type === 'goods' ? 'ซื้อสินค้า' : 'ค่าใช้จ่าย'}</td><td class="n">${money(e.amount, e.amount % 1 ? 2 : 0)}</td><td>${e.photo ? '<span class="tag g">มีรูปบิล</span>' : '<span class="tag a">ยังไม่แนบ</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">ยังไม่มีรายการในเดือนนี้</td></tr>'}
        ${list.length ? `<tr class="sum"><td></td><td></td><td>รวม ${list.length} บิล</td><td></td><td class="n">${money(sum(list), 0)}</td><td></td></tr>` : ''}</table></div></div>
      <div class="card"><h3>บันทึกบิลใหม่</h3>
        <div class="row"><div class="grow"><label class="f">วันที่ในบิล</label><input class="inp" type="date" id="bd" value="${todayISO()}"></div>
          <div class="grow"><label class="f">เลขที่บิล</label><input class="inp" id="bn" placeholder="เช่น IV-0001"></div></div>
        <label class="f">ร้านค้า / ผู้ขาย</label><input class="inp" id="vd" list="vlist" placeholder="เลือกหรือพิมพ์ชื่อร้าน"><datalist id="vlist">${vendors.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
        <label class="f">ประเภทรายจ่าย</label><div class="row"><button class="pill ${expUI.type === 'goods' ? 'on' : ''}" data-t="goods">ซื้อสินค้าเข้าร้าน</button><button class="pill ${expUI.type === 'other' ? 'on' : ''}" data-t="other">ค่าใช้จ่ายอื่น</button></div>
        <div class="row"><div class="grow"><label class="f">รายการโดยย่อ</label><input class="inp" id="ds" placeholder="เช่น นมจืด 10 ลัง"></div>
          <div class="grow"><label class="f">ยอดเงิน (บาท)</label><input class="inp" id="am" inputmode="decimal" placeholder="0.00"></div></div>
        <div class="drop" id="ph">${expUI.photo ? `<img class="bill" src="${expUI.photo}"><small>แตะเพื่อเปลี่ยนรูป</small>` : '<b>ถ่ายรูป / แนบรูปบิล</b><small>ใช้กล้องมือถือได้ เก็บไว้ในเครื่อง</small>'}</div>
        <input type="file" id="phf" accept="image/*" capture="environment" hidden>
        <button class="btn pri block" id="sv" style="margin-top:14px">บันทึกรายจ่าย</button>
        <button class="btn block" id="impx" style="margin-top:8px">นำเข้าหลายบิลจาก Excel</button><input type="file" id="impf" accept=".xlsx,.csv" hidden></div>
    </div>`);
  $$('[data-f]').forEach(b => b.onclick = () => { expUI.filter = b.dataset.f; renderExp(root); });
  $('#mon').onchange = e => { expUI.month = e.target.value; renderExp(root); };
  const keep = () => ({ bd: $('#bd').value, bn: $('#bn').value, vd: $('#vd').value, ds: $('#ds').value, am: $('#am').value });
  const restore = v => Object.entries(v).forEach(([k, x]) => $('#' + k).value = x);
  $$('[data-t]').forEach(b => b.onclick = () => { const v = keep(); expUI.type = b.dataset.t; renderExp(root); restore(v); });
  $('#ph').onclick = () => $('#phf').click();
  $('#phf').onchange = async e => { const v = keep(); expUI.photo = await shrinkImage(e.target.files[0]); renderExp(root); restore(v); };
  $('#sv').onclick = async () => {
    const v = keep(); const amount = Number(String(v.am).replace(/,/g, ''));
    if (!v.bd || !v.vd.trim()) return toast('กรอกวันที่และชื่อร้านค้า');
    if (!(amount > 0)) return toast('กรอกยอดเงินให้ถูกต้อง');
    if (v.bn.trim() && D.expenses.some(e => e.billNo === v.bn.trim() && e.vendor === v.vd.trim()) && !(await ask('มีบิลเลขนี้จากร้านนี้แล้ว บันทึกซ้ำหรือไม่?', 'บันทึกซ้ำ'))) return;
    await save('expenses', { id: uid(), ts: Date.now(), billDate: v.bd, billNo: v.bn.trim(), vendor: v.vd.trim(), type: expUI.type, desc: v.ds.trim(), amount, photo: expUI.photo, by: me.name });
    expUI.photo = null; expUI.month = v.bd.slice(0, 7); toast('บันทึกรายจ่ายแล้ว'); renderExp(root);
  };
  $$('[data-e]').forEach(r => r.onclick = () => expenseDetail(r.dataset.e));
  $('#impx').onclick = () => $('#impf').click(); $('#impf').onchange = e => importExpenses(e.target.files[0]);
}
function expenseDetail(id) {
  const e = D.expenses.find(x => x.id === id);
  modal(`<h3>บิล ${esc(e.billNo || '(ไม่มีเลขที่)')}</h3>
    <div class="kv"><span class="muted">วันที่ในบิล</span><b>${thDate(e.billDate)}</b></div>
    <div class="kv"><span class="muted">ร้านค้า</span><b>${esc(e.vendor)}</b></div>
    <div class="kv"><span class="muted">รายการ</span><b>${esc(e.desc || '–')}</b></div>
    <div class="kv"><span class="muted">ประเภท</span><b>${e.type === 'goods' ? 'ซื้อสินค้าเข้าร้าน' : 'ค่าใช้จ่ายอื่น'}</b></div>
    <div class="kv"><span class="muted">ยอดเงิน</span><b>${baht(e.amount, 2)}</b></div>
    <div class="kv"><span class="muted">ผู้บันทึก</span><b>${esc(e.by)}</b></div>
    ${e.photo ? `<img class="bill" src="${e.photo}">` : '<div class="drop" id="ph"><b>แนบรูปบิล</b></div><input type="file" id="phf" accept="image/*" capture="environment" hidden>'}
    <div class="row" style="justify-content:space-between;margin-top:16px"><button class="btn dan" data-del>ลบรายการ</button><button class="btn" data-x>ปิด</button></div>`,
    (m, close) => {
      $('[data-x]', m).onclick = close;
      if ($('#ph', m)) { $('#ph', m).onclick = () => $('#phf', m).click(); $('#phf', m).onchange = async ev => { e.photo = await shrinkImage(ev.target.files[0]); await save('expenses', e); close(); toast('แนบรูปบิลแล้ว'); render(); }; }
      $('[data-del]', m).onclick = async () => { close(); if (await ask('ลบรายจ่ายนี้?', 'ลบ', true)) { await tx('expenses', 'readwrite', st => st.delete(id)); D.expenses = D.expenses.filter(x => x.id !== id); toast('ลบแล้ว'); render(); } };
    });
}
function shrinkImage(file) {
  // ย่อรูปบิลให้เหลือด้านยาวไม่เกิน 1280px เพื่อประหยัดพื้นที่
  return new Promise(res => {
    if (!file) return res(null);
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => res(null); img.src = url;
  });
}

// ---------- สมาชิกและหุ้น ----------
let memUI = { q: '', type: 'all' };
function renderMembers(root) {
  const all = D.members;
  const active = all.filter(m => m.status === 'active');
  const totalShares = all.reduce((a, m) => a + sharesOf(m.id), 0);
  const month = todayISO().slice(0, 7);
  const prevMonth = (() => { const d = new Date(month + '-01T00:00:00'); d.setMonth(d.getMonth() - 1); return isoOf(d).slice(0, 7); })();
  const newThis = all.filter(m => (m.joined || '').slice(0, 7) === month).length;
  const newPrev = all.filter(m => (m.joined || '').slice(0, 7) === prevMonth).length;
  const q = memUI.q.toLowerCase();
  const list = all.filter(m => (memUI.type === 'all' || m.type === memUI.type) && (!q || (m.id + ' ' + m.name + ' ' + (m.cls || '')).toLowerCase().includes(q)))
    .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.id.localeCompare(b.id));
  root.innerHTML = shell('ทะเบียนสมาชิกและหุ้น', `หุ้นละ ${S.shareValue} บาท · สมาชิกเป็นนักเรียนและครู/บุคลากร`, `
    <div class="grid stats">
      <div class="card stat"><div class="l">สมาชิกทั้งหมด</div><div class="v">${active.length.toLocaleString()} คน</div><div class="s">นักเรียน ${active.filter(m => m.type === 'student').length.toLocaleString()} · ครู ${active.filter(m => m.type === 'teacher').length}</div></div>
      <div class="card stat"><div class="l">หุ้นทั้งหมด</div><div class="v">${totalShares.toLocaleString()} หุ้น</div><div class="s">เฉลี่ย ${active.length ? (totalShares / active.length).toFixed(1) : 0} หุ้นต่อคน</div></div>
      <div class="card stat"><div class="l">มูลค่าหุ้นรวม</div><div class="v">${baht(totalShares * S.shareValue)}</div><div class="s">หุ้นละ ${S.shareValue} บาท</div></div>
      <div class="card stat"><div class="l">สมัครใหม่เดือนนี้</div><div class="v">${newThis} คน</div><div class="s gt">เดือนก่อน ${newPrev} คน</div></div>
    </div>
    <div class="row" style="margin-bottom:14px"><input class="inp grow" id="q" placeholder="ค้นหาชื่อ เลขสมาชิก หรือชั้นเรียน" value="${esc(memUI.q)}" style="max-width:420px">
      ${[['all', 'ทั้งหมด'], ['student', 'นักเรียน'], ['teacher', 'ครู']].map(f => `<button class="pill ${memUI.type === f[0] ? 'on' : ''}" data-ty="${f[0]}">${f[1]}</button>`).join('')}
      <span class="grow"></span><button class="btn" id="cards">${ic('card')} พิมพ์บัตรสมาชิก</button><button class="btn out" id="buy">ซื้อ/ถอนหุ้น</button><button class="btn pri" id="add">+ สมัครสมาชิก</button></div>
    <div class="tw"><table class="t"><tr><th>เลขสมาชิก</th><th>ชื่อ-สกุล</th><th>ประเภท</th><th>ชั้น</th><th class="n">หุ้น</th><th class="n">มูลค่าหุ้น</th><th class="n">ยอดซื้อปีนี้</th><th>สถานะ</th></tr>
    ${list.slice(0, 300).map(m => { const sh = sharesOf(m.id); return `<tr class="click" data-m="${esc(m.id)}"><td><b>${esc(m.id)}</b></td><td>${esc(m.name)}</td><td>${typeTag(m.type)}</td><td>${esc(m.cls || '–')}</td><td class="n">${sh}</td><td class="n">${baht(sh * S.shareValue)}</td><td class="n">${baht(purchasesOf(m.id))}</td><td>${statusTag(m.status)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">ยังไม่มีสมาชิก กด "+ สมัครสมาชิก" หรือนำเข้าจากไฟล์ในหน้าตั้งค่า</td></tr>'}
    </table></div>${list.length > 300 ? `<p class="muted">แสดง 300 จาก ${list.length} คน ใช้ช่องค้นหาเพื่อหาคนที่ต้องการ</p>` : ''}`);
  $('#q').oninput = e => { memUI.q = e.target.value; const p = e.target.selectionStart; renderMembers(root); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); };
  $$('[data-ty]').forEach(b => b.onclick = () => { memUI.type = b.dataset.ty; renderMembers(root); });
  $('#add').onclick = () => memberForm();
  $('#buy').onclick = () => findMember(id => shareForm(id));
  $('#cards').onclick = () => cardsDialog();
  $$('[data-m]').forEach(r => r.onclick = () => memberDetail(r.dataset.m));
}
function nextMemberNo() {
  const nums = D.members.map(m => parseInt(m.id, 10)).filter(n => !isNaN(n));
  return String(nums.length ? Math.max(...nums) + 1 : 10001);
}
function memberForm(m) {
  const edit = !!m; m = m || { id: nextMemberNo(), name: '', type: 'student', cls: '', joined: todayISO(), status: 'active' };
  modal(`<h3>${edit ? 'แก้ไขข้อมูลสมาชิก' : 'สมัครสมาชิกใหม่'}</h3>
    <label class="f">เลขสมาชิก</label><input class="inp" id="mi" value="${esc(m.id)}" ${edit ? 'disabled' : ''}>
    <label class="f">ชื่อ-สกุล</label><input class="inp" id="mn" value="${esc(m.name)}" placeholder="เช่น ด.ช.ธนพล ใจดี">
    <div class="row"><div class="grow"><label class="f">ประเภท</label><select class="inp" id="mt"><option value="student" ${m.type === 'student' ? 'selected' : ''}>นักเรียน</option><option value="teacher" ${m.type === 'teacher' ? 'selected' : ''}>ครู/บุคลากร</option></select></div>
      <div class="grow"><label class="f">ชั้น/ห้อง</label><input class="inp" id="mc" value="${esc(m.cls || '')}" placeholder="เช่น ม.2/3"></div></div>
    ${edit ? `<label class="f">สถานะ</label><select class="inp" id="ms"><option value="active" ${m.status === 'active' ? 'selected' : ''}>ปกติ</option><option value="left" ${m.status === 'left' ? 'selected' : ''}>ลาออก</option><option value="graduated" ${m.status === 'graduated' ? 'selected' : ''}>จบการศึกษา</option></select>`
      : `<div class="row"><div class="grow"><label class="f">ซื้อหุ้นแรกเข้า (หุ้น)</label><input class="inp" id="mq" inputmode="numeric" value="1"></div>
      <div class="grow"><label class="f">ค่าธรรมเนียมแรกเข้า (บาท)</label><input class="inp" id="mf" inputmode="decimal" value="${S.entryFee}"></div></div>`}
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok>บันทึก</button></div>`,
    (md, close) => {
      $('[data-x]', md).onclick = close;
      $('[data-ok]', md).onclick = async () => {
        const id = $('#mi', md).value.trim(), name = $('#mn', md).value.trim();
        if (!id || !name) return toast('กรอกเลขสมาชิกและชื่อ');
        if (!edit && memberById(id)) return toast('เลขสมาชิกนี้มีแล้ว');
        const rec = Object.assign({}, m, { id, name, type: $('#mt', md).value, cls: $('#mc', md).value.trim() });
        if (edit) {
          const ns = $('#ms', md).value;
          if (ns !== 'active' && m.status === 'active' && sharesOf(id) > 0) {
            close();
            if (await ask(`${name} ยังถือหุ้น ${sharesOf(id)} หุ้น (${baht(sharesOf(id) * S.shareValue)}) ถอนหุ้นคืนทั้งหมดพร้อมเปลี่ยนสถานะหรือไม่?`, 'ถอนหุ้นคืนทั้งหมด')) {
              const q = sharesOf(id);
              await save('shares', { id: uid(), memberId: id, date: todayISO(), kind: 'withdraw', qty: q, amount: q * S.shareValue, by: me.name, ts: Date.now() });
            }
            rec.status = ns; await save('members', rec); toast('บันทึกแล้ว'); render(); return;
          }
          rec.status = ns;
        } else {
          rec.entryFee = Number($('#mf', md).value) || 0;
          const q = parseInt($('#mq', md).value, 10) || 0;
          await save('members', rec);
          if (q > 0) await save('shares', { id: uid(), memberId: id, date: todayISO(), kind: 'buy', qty: q, amount: q * S.shareValue, by: me.name, ts: Date.now() });
          close(); toast(`สมัครสมาชิก ${id} แล้ว รับเงิน ${baht(q * S.shareValue + rec.entryFee)}`); render(); return;
        }
        await save('members', rec); close(); toast('บันทึกแล้ว'); render();
      };
    });
}
function shareForm(id) {
  const m = memberById(id); const held = sharesOf(id);
  modal(`<h3>ซื้อ/ถอนหุ้น: ${esc(m.id)} ${esc(m.name)}</h3><p class="muted">ถืออยู่ ${held} หุ้น (${baht(held * S.shareValue)})</p>
    <div class="row"><button class="pill on" data-k="buy">ซื้อหุ้นเพิ่ม</button><button class="pill" data-k="withdraw">ถอนหุ้น</button></div>
    <label class="f">จำนวนหุ้น</label><input class="inp" id="sq" inputmode="numeric" value="1">
    <p id="sv" class="muted"></p>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok>บันทึก</button></div>`,
    (md, close) => {
      let kind = 'buy';
      const upd = () => { const q = parseInt($('#sq', md).value, 10) || 0; $('#sv', md).textContent = `${kind === 'buy' ? 'รับเงิน' : 'จ่ายคืน'} ${baht(q * S.shareValue)}`; };
      $$('[data-k]', md).forEach(b => b.onclick = () => { kind = b.dataset.k; $$('[data-k]', md).forEach(x => x.classList.toggle('on', x === b)); upd(); });
      $('#sq', md).oninput = upd; upd();
      $('[data-x]', md).onclick = close;
      $('[data-ok]', md).onclick = async () => {
        const q = parseInt($('#sq', md).value, 10) || 0;
        if (q <= 0) return toast('กรอกจำนวนหุ้น');
        if (kind === 'withdraw' && q > held) return toast('ถอนเกินจำนวนที่ถือ');
        await save('shares', { id: uid(), memberId: id, date: todayISO(), kind, qty: q, amount: q * S.shareValue, by: me.name, ts: Date.now() });
        close(); toast('บันทึกรายการหุ้นแล้ว'); render();
      };
    });
}
function memberDetail(id) {
  const m = memberById(id);
  const sh = D.shares.filter(s => s.memberId === id).sort((a, b) => b.ts - a.ts);
  const sales = liveSales().filter(s => s.memberId === id && inYear(isoOf(s.ts))).sort((a, b) => b.ts - a.ts);
  modal(`<h3>${esc(m.id)} ${esc(m.name)}</h3>
    <div class="row">${typeTag(m.type)} ${statusTag(m.status)} <span class="muted">${esc(m.cls || '')} · สมัคร ${thDate(m.joined)}</span></div>
    <div class="kv" style="margin-top:12px"><span class="muted">หุ้นที่ถือ</span><b>${sharesOf(id)} หุ้น (${baht(sharesOf(id) * S.shareValue)})</b></div>
    <div class="kv"><span class="muted">ยอดซื้อปีการศึกษา ${esc(S.yearName)}</span><b>${baht(purchasesOf(id), 2)} (${sales.length} ครั้ง)</b></div>
    <h3 style="margin-top:16px">ประวัติหุ้น</h3>
    ${sh.map(s => `<div class="kv"><span>${thDate(s.date)} · ${s.kind === 'buy' ? 'ซื้อ' : 'ถอน'} ${s.qty} หุ้น</span><span>${s.kind === 'buy' ? '+' : '−'}${baht(s.amount)}</span></div>`).join('') || '<p class="muted">ไม่มี</p>'}
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ปิด</button><button class="btn" data-card>${ic('card')} พิมพ์บัตร</button><button class="btn out" data-sh>ซื้อ/ถอนหุ้น</button><button class="btn pri" data-ed>แก้ไข</button></div>`,
    (md, close) => {
      $('[data-x]', md).onclick = close;
      $('[data-sh]', md).onclick = () => { close(); shareForm(id); };
      $('[data-card]', md).onclick = () => { close(); cardsDialog(id); };
      $('[data-ed]', md).onclick = () => { close(); memberForm(m); };
    });
}

// ---------- ขั้นที่ 3: ปิดปี ปันผล เฉลี่ยคืน และรายงาน ----------
const ALLOC_DEFAULT = { reservePct: 10, divRate: 5, refundRate: 3, welfare: 0, committee: 0 };
const alloc = () => Object.assign({}, ALLOC_DEFAULT, S.alloc || {});
const r2 = n => Math.round(n * 100) / 100;
const closeKey = () => 'close-' + S.yearName;
let closing = null; // ผลปิดปีที่ล็อกแล้วของปีปัจจุบัน (เก็บใน kv)
async function loadClosing() { const kv = await dbAll('kv'); const c = kv.find(x => x.id === closeKey()); closing = c ? c.value : null; }

// งบกำไรขาดทุนของปีการศึกษาปัจจุบัน
function yearPL() {
  const sales = liveSales().filter(s => inYear(isoOf(s.ts)));
  const memberSales = sales.filter(s => s.memberId).reduce((a, s) => a + s.amount, 0);
  const generalSales = sales.filter(s => !s.memberId).reduce((a, s) => a + s.amount, 0);
  const exp = D.expenses.filter(e => inYear(e.billDate));
  const goods = exp.filter(e => e.type === 'goods').reduce((a, e) => a + e.amount, 0);
  const other = exp.filter(e => e.type === 'other').reduce((a, e) => a + e.amount, 0);
  const fees = D.members.filter(m => inYear(m.joined || '')).reduce((a, m) => a + (m.entryFee || 0), 0);
  const totalSales = memberSales + generalSales;
  const gross = totalSales - goods;
  const net = r2(gross - other + fees);
  return { sales, memberSales, generalSales, totalSales, goods, gross, other, fees, net };
}
// หุ้นที่ถือ ณ วันสิ้นปีการศึกษา
function sharesAt(id, iso) { return D.shares.filter(s => s.memberId === id && s.date <= iso).reduce((a, s) => a + (s.kind === 'buy' ? s.qty : -s.qty), 0); }

function computeDividend() {
  const a = alloc(), pl = yearPL();
  const rows = D.members.map(m => {
    const sh = sharesAt(m.id, S.yearEnd), buy = purchasesOf(m.id);
    const div = r2(sh * S.shareValue * a.divRate / 100), ref = r2(buy * a.refundRate / 100);
    return { id: m.id, name: m.name, cls: m.cls || '', shares: sh, div, buy, ref, total: r2(div + ref) };
  }).filter(r => r.total > 0).sort((x, y) => x.id.localeCompare(y.id));
  const sum = k => r2(rows.reduce((t, r) => t + r[k], 0));
  const reserve = r2(pl.net * a.reservePct / 100);
  const items = [
    ['ทุนสำรอง', `${a.reservePct}%`, reserve],
    ['เงินปันผลตามหุ้น', `${a.divRate}% ของมูลค่าหุ้น`, sum('div')],
    ['เงินเฉลี่ยคืนตามยอดซื้อ', `${a.refundRate}% ของยอดซื้อ`, sum('ref')],
    ['ทุนสวัสดิการนักเรียน', '–', r2(a.welfare)],
    ['ค่าตอบแทนกรรมการ', '–', r2(a.committee)]
  ];
  const used = r2(items.reduce((t, i) => t + i[2], 0));
  items.push(['ทุนสาธารณประโยชน์ (ส่วนที่เหลือ)', '–', r2(pl.net - used)]);
  return { pl, a, rows, items, totals: { shares: rows.reduce((t, r) => t + r.shares, 0), div: sum('div'), buy: sum('buy'), ref: sum('ref'), total: sum('total') }, ok: pl.net > 0 && pl.net - used >= 0, yearName: S.yearName, yearStart: S.yearStart, yearEnd: S.yearEnd, shareValue: S.shareValue };
}

function renderDividend(root) {
  const c = closing || computeDividend();
  const locked = !!closing, a = c.a;
  const allMembers = D.members.filter(m => m.status === 'active').length;
  const paidCount = locked ? c.rows.filter(r => r.paid).length : 0;
  root.innerHTML = shell('ปันผลและเฉลี่ยคืน', `ปีการศึกษา ${esc(c.yearName)} · ${thDate(c.yearStart)} ถึง ${thDate(c.yearEnd)} · ${locked ? '<b class="gt">ล็อกผลแล้ว</b>' : 'ฉบับร่าง ยังแก้อัตราได้'}`, `
    <div class="row noprint" style="justify-content:flex-end;margin:-8px 0 14px"><button class="btn out" id="xls">ส่งออก Excel</button><button class="btn pri" id="prt">พิมพ์บัญชีรายชื่อรับเงิน</button><button class="btn" id="slip">พิมพ์ใบแจ้งรายบุคคล</button></div>
    ${!c.ok && !locked ? `<div class="alert" style="background:var(--red-l)"><span class="tag r">ตรวจสอบ</span><span>${c.pl.net <= 0 ? 'ปีนี้ยังไม่มีกำไรสุทธิ จึงยังจ่ายปันผลและเฉลี่ยคืนไม่ได้' : 'ยอดจัดสรรรวมเกินกำไรสุทธิ ให้ลดอัตราปันผล เฉลี่ยคืน หรือยอดทุนอื่น'}</span></div>` : ''}
    <div class="grid two" style="grid-template-columns:1fr 1fr;margin-bottom:16px">
      <div class="card"><h3>จัดสรรกำไรสุทธิ ${baht(c.pl.net)}</h3>
        ${c.items.map(i => `<div class="kv"><span class="muted">${i[0]}${i[1] !== '–' ? ` (${i[1]})` : ''}</span><b class="${i[2] < 0 ? 'red' : ''}">${baht(i[2], 2)}</b></div>`).join('')}</div>
      <div class="card"><h3>อัตราที่ใช้คำนวณ ${locked ? '' : '(แก้ไขได้)'}</h3>
        ${locked ? `<div class="kv"><span class="muted">ทุนสำรอง</span><b>${a.reservePct}%</b></div><div class="kv"><span class="muted">อัตราปันผลตามหุ้น</span><b class="gt">${a.divRate}%</b></div><div class="kv"><span class="muted">อัตราเฉลี่ยคืน</span><b class="gt">${a.refundRate}%</b></div>`
        : `<div class="row"><div class="grow"><label class="f">ทุนสำรอง (%) ไม่น้อยกว่า 10</label><input class="inp" id="a_res" inputmode="decimal" value="${a.reservePct}"></div>
           <div class="grow"><label class="f">ปันผล (% ของมูลค่าหุ้น)</label><input class="inp" id="a_div" inputmode="decimal" value="${a.divRate}"></div>
           <div class="grow"><label class="f">เฉลี่ยคืน (% ของยอดซื้อ)</label><input class="inp" id="a_ref" inputmode="decimal" value="${a.refundRate}"></div></div>
           <div class="row"><div class="grow"><label class="f">ทุนสวัสดิการนักเรียน (บาท)</label><input class="inp" id="a_wel" inputmode="decimal" value="${a.welfare}"></div>
           <div class="grow"><label class="f">ค่าตอบแทนกรรมการ (บาท)</label><input class="inp" id="a_com" inputmode="decimal" value="${a.committee}"></div></div>`}
        <div class="kv" style="margin-top:10px"><span class="muted">มูลค่าหุ้นรวม (${c.totals.shares.toLocaleString()} หุ้น)</span><b>${baht(c.totals.shares * c.shareValue)}</b></div>
        <div class="kv"><span class="muted">ยอดซื้อรวมของสมาชิก</span><b>${baht(c.totals.buy)}</b></div>
        <div class="row" style="margin-top:12px">${locked
          ? `<span class="muted">ล็อกเมื่อ ${new Date(c.lockedAt).toLocaleString('th-TH')} · จ่ายแล้ว ${paidCount}/${c.rows.length} คน</span><span class="grow"></span><button class="btn" id="unlock">ปลดล็อก</button><button class="btn pri" id="newyear">เริ่มปีการศึกษาใหม่</button>`
          : `<button class="btn out" id="calc">คำนวณใหม่</button><button class="btn pri" id="lock" ${c.ok ? '' : 'disabled'}>ล็อกผลและอนุมัติ</button>`}</div>
      </div>
    </div>
    <div class="row noprint" style="margin-bottom:10px"><input class="inp" id="dq" placeholder="ค้นหาชื่อหรือเลขสมาชิก" style="max-width:360px"><span class="muted">${locked ? 'แตะที่แถวเพื่อเปลี่ยนสถานะ รอจ่าย/จ่ายแล้ว' : 'ล็อกผลก่อนจึงบันทึกการจ่ายเงินได้'}</span></div>
    <div class="tw"><table class="t" id="dt"><tr><th>เลขสมาชิก</th><th>ชื่อ-สกุล</th><th class="n">หุ้น</th><th class="n">ปันผล</th><th class="n">ยอดซื้อ</th><th class="n">เฉลี่ยคืน</th><th class="n">รวมได้รับ</th><th>สถานะ</th></tr>
      ${c.rows.map(r => `<tr class="${locked ? 'click' : ''}" data-pay="${esc(r.id)}" data-s="${esc((r.id + ' ' + r.name).toLowerCase())}"><td><b>${esc(r.id)}</b></td><td>${esc(r.name)}</td><td class="n">${r.shares}</td><td class="n">${money(r.div)}</td><td class="n">${money(r.buy, 0)}</td><td class="n">${money(r.ref)}</td><td class="n"><b>${money(r.total)}</b></td><td>${locked ? (r.paid ? '<span class="tag g">จ่ายแล้ว</span>' : '<span class="tag a">รอจ่าย</span>') : '<span class="tag x">ร่าง</span>'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">ยังไม่มีสมาชิกที่ได้รับปันผลหรือเฉลี่ยคืน</td></tr>'}
      <tr class="sum"><td>รวม</td><td>${c.rows.length.toLocaleString()} คน (สมาชิกทั้งหมด ${allMembers.toLocaleString()} คน)</td><td class="n">${c.totals.shares.toLocaleString()}</td><td class="n">${money(c.totals.div)}</td><td class="n">${money(c.totals.buy, 0)}</td><td class="n">${money(c.totals.ref)}</td><td class="n">${money(c.totals.total)}</td><td></td></tr></table></div>`);
  $('#dq').oninput = e => { const v = e.target.value.trim().toLowerCase(); $$('#dt [data-s]').forEach(tr => tr.style.display = !v || tr.dataset.s.includes(v) ? '' : 'none'); };
  $('#xls').onclick = () => exportDividendCSV(c);
  $('#prt').onclick = () => printDoc(payoutListHTML(c));
  $('#slip').onclick = () => printDoc(slipsHTML(c));
  if (!locked) {
    const readRates = () => {
      const v = id => Number($(id).value);
      const n = { reservePct: v('#a_res'), divRate: v('#a_div'), refundRate: v('#a_ref'), welfare: v('#a_wel') || 0, committee: v('#a_com') || 0 };
      if (!(n.reservePct >= 10)) { toast('ทุนสำรองต้องไม่น้อยกว่า 10%'); return false; }
      if ([n.divRate, n.refundRate, n.welfare, n.committee].some(x => isNaN(x) || x < 0)) { toast('ตัวเลขไม่ถูกต้อง'); return false; }
      S.alloc = n; return true;
    };
    $('#calc').onclick = async () => { if (readRates()) { await saveSettings(); toast('คำนวณใหม่แล้ว'); renderDividend(root); } };
    $('#lock').onclick = async () => {
      if (!readRates()) return; await saveSettings();
      const fresh = computeDividend(); if (!fresh.ok) { toast('ยอดจัดสรรเกินกำไรสุทธิ'); return renderDividend(root); }
      if (!(await ask(`ล็อกผลปีการศึกษา ${S.yearName}? กำไรสุทธิ ${baht(fresh.pl.net, 2)} จ่ายสมาชิก ${fresh.rows.length} คน รวม ${baht(fresh.totals.total, 2)}`, 'ล็อกผล'))) return;
      fresh.lockedAt = Date.now(); fresh.lockedBy = me.name; fresh.rows.forEach(r => r.paid = false); delete fresh.pl.sales;
      closing = fresh; await dbPut('kv', { id: closeKey(), value: fresh }); toast('ล็อกผลแล้ว'); renderDividend(root);
    };
  } else {
    $$('[data-pay]').forEach(tr => tr.onclick = async () => {
      const r = closing.rows.find(x => x.id === tr.dataset.pay); r.paid = !r.paid; r.paidAt = r.paid ? Date.now() : null;
      await dbPut('kv', { id: closeKey(), value: closing }); renderDividend(root);
    });
    $('#unlock').onclick = async () => {
      if (closing.rows.some(r => r.paid)) return toast('มีการจ่ายเงินแล้ว ปลดล็อกไม่ได้');
      if (!(await ask('ปลดล็อกเพื่อคำนวณใหม่?', 'ปลดล็อก'))) return;
      await tx('kv', 'readwrite', st => st.delete(closeKey())); closing = null; renderDividend(root);
    };
    $('#newyear').onclick = async () => {
      const ny = String(Number(S.yearName) + 1);
      const shift = iso => { const d = new Date(iso + 'T00:00:00'); d.setFullYear(d.getFullYear() + 1); return isoOf(d); };
      if (!(await ask(`เริ่มปีการศึกษา ${ny} (${thDate(shift(S.yearStart))} ถึง ${thDate(shift(S.yearEnd))})? ข้อมูลปีเก่ายังเก็บไว้ และควรสำรองข้อมูลก่อน`, 'เริ่มปีใหม่'))) return;
      Object.assign(S, { yearName: ny, yearStart: shift(S.yearStart), yearEnd: shift(S.yearEnd), sem2Start: shift(sem2()) });
      await saveSettings(); await loadClosing(); toast(`เริ่มปีการศึกษา ${ny} แล้ว`); render();
    };
  }
}
function exportDividendCSV(c) {
  const rows = [['เลขสมาชิก', 'ชื่อ-สกุล', 'ชั้น', 'หุ้น', 'ปันผล', 'ยอดซื้อ', 'เฉลี่ยคืน', 'รวมได้รับ', 'สถานะ']];
  c.rows.forEach(r => rows.push([r.id, r.name, r.cls, r.shares, r.div.toFixed(2), r.buy.toFixed(2), r.ref.toFixed(2), r.total.toFixed(2), closing ? (r.paid ? 'จ่ายแล้ว' : 'รอจ่าย') : 'ร่าง']));
  downloadXlsx(`ปันผลเฉลี่ยคืน-${c.yearName}.xlsx`, 'ปันผลเฉลี่ยคืน', rows.map((r, i) => i ? r.map((x, j) => j >= 3 && j <= 7 ? Number(x) : x) : r));
}

// ---------- พิมพ์ ----------
function printDoc(html) {
  let p = $('#printArea'); if (!p) { p = document.createElement('div'); p.id = 'printArea'; document.body.appendChild(p); }
  p.innerHTML = html; document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); p.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  if (NATIVE) { window.coopPrintDone = done; setTimeout(() => NATIVE.print(document.title), 300); }
  else setTimeout(() => window.print(), 50);
}
const paperHead = (title, sub) => `<div class="ph"><div class="muted">สหกรณ์ร้านค้า${esc(S.school)}${S.org.affiliation ? ' · ' + esc(S.org.affiliation) : ''}${S.org.province ? ' · จังหวัด' + esc(S.org.province) : ''}</div><h2>${title}</h2><div class="muted">${sub}</div></div>`;
const signs = (list = [['ผู้จัดทำ (ครูที่ปรึกษาสหกรณ์)', 'coopTeacher'], ['ผู้ตรวจสอบ', 'auditor'], ['ผู้อำนวยการโรงเรียน', 'director']]) => `<div class="signs">${list.map(s => `<div>ลงชื่อ ..............................<br>(${s[1] && S.org[s[1]] ? esc(S.org[s[1]]) : '..............................'})<br><b>${s[0]}</b></div>`).join('')}</div>`;
const foot = () => `<div class="pfoot">พิมพ์จาก CoopOne ระบบสหกรณ์ร้านค้าโรงเรียน · ${new Date().toLocaleString('th-TH')} · โดย ${esc(me.name)}</div>`;
const yearRange = () => `ตั้งแต่ ${thDate(S.yearStart, { day: 'numeric', month: 'long', year: 'numeric' })} ถึง ${thDate(S.yearEnd, { day: 'numeric', month: 'long', year: 'numeric' })}`;

function sem2() { return S.sem2Start || (Number(S.yearStart.slice(0, 4)) + '-11-01'); }
function yearReportHTML() {
  const c = closing || computeDividend(), pl = yearPL();
  const s2 = sem2();
  const sem = [[`ภาคเรียนที่ 1/${S.yearName}`, s => isoOf(s.ts) < s2], [`ภาคเรียนที่ 2/${S.yearName}`, s => isoOf(s.ts) >= s2]].map(([n, f]) => { const x = pl.sales.filter(f); return [n, x.length, x.reduce((a, s) => a + s.amount, 0)]; });
  const months = {};
  pl.sales.forEach(s => { const k = isoOf(s.ts).slice(0, 7); months[k] = months[k] || { s: 0, e: 0 }; months[k].s += s.amount; });
  D.expenses.filter(e => inYear(e.billDate)).forEach(e => { const k = e.billDate.slice(0, 7); months[k] = months[k] || { s: 0, e: 0 }; months[k].e += e.amount; });
  const row = (l, v, cls = '') => `<tr class="${cls}"><td>${l}</td><td class="n">${money(v)}</td></tr>`;
  return `<div class="paper">${paperHead(`รายงานสรุปรายได้ประจำปีการศึกษา ${esc(S.yearName)}`, yearRange())}
    <h4>1. งบกำไรขาดทุนโดยย่อ</h4><table class="t pt"><tr><th>รายการ</th><th class="n">จำนวนเงิน (บาท)</th></tr>
      ${row('ยอดขายให้สมาชิก', pl.memberSales)}${row('ยอดขายให้บุคคลทั่วไป', pl.generalSales)}${row('รวมยอดขาย', pl.totalSales, 'sum')}
      ${row('หัก ค่าซื้อสินค้าเข้าร้าน (ตามบิล)', pl.goods)}${row('กำไรขั้นต้น', pl.gross, 'sum')}
      ${row('หัก ค่าใช้จ่ายอื่น (ตามบิล)', pl.other)}${pl.fees ? row('บวก รายได้ค่าธรรมเนียมแรกเข้า', pl.fees) : ''}${row('กำไรสุทธิ', pl.net, 'sum')}</table>
    <h4>2. ยอดขายแยกตามภาคเรียน</h4><table class="t pt"><tr><th>ภาคเรียน</th><th class="n">จำนวนบิล</th><th class="n">ยอดขาย (บาท)</th></tr>
      ${sem.map(s => `<tr><td>${s[0]}</td><td class="n">${s[1].toLocaleString()}</td><td class="n">${money(s[2])}</td></tr>`).join('')}
      <tr class="sum"><td>รวม</td><td class="n">${pl.sales.length.toLocaleString()}</td><td class="n">${money(pl.totalSales)}</td></tr></table>
    <h4>3. การจัดสรรกำไรสุทธิ ${closing ? '' : '<span class="tag a">ฉบับร่าง ยังไม่ล็อกผล</span>'}</h4><table class="t pt"><tr><th>รายการ</th><th class="n">อัตรา</th><th class="n">จำนวนเงิน (บาท)</th></tr>
      ${c.items.map(i => `<tr><td>${i[0]}</td><td class="n">${i[1]}</td><td class="n">${money(i[2])}</td></tr>`).join('')}
      <tr class="sum"><td>รวม</td><td></td><td class="n">${money(c.items.reduce((a, i) => a + i[2], 0))}</td></tr></table>
    ${signs()}${foot()}</div>
    <div class="paper"><div class="ph"><h2>ภาคผนวก: รายรับ-รายจ่ายรายเดือน ปีการศึกษา ${esc(S.yearName)}</h2></div>
    <table class="t pt"><tr><th>เดือน</th><th class="n">ยอดขาย (บาท)</th><th class="n">รายจ่ายตามบิล (บาท)</th><th class="n">ส่วนต่าง (บาท)</th></tr>
      ${Object.keys(months).sort().map(k => `<tr><td>${thDate(k + '-01', { month: 'long', year: 'numeric' })}</td><td class="n">${money(months[k].s)}</td><td class="n">${money(months[k].e)}</td><td class="n">${money(months[k].s - months[k].e)}</td></tr>`).join('')}
      <tr class="sum"><td>รวม</td><td class="n">${money(pl.totalSales)}</td><td class="n">${money(pl.goods + pl.other)}</td><td class="n">${money(pl.totalSales - pl.goods - pl.other)}</td></tr></table>${foot()}</div>`;
}
function payoutListHTML(c) {
  return `<div class="paper">${paperHead(`บัญชีรายชื่อรับเงินปันผลและเฉลี่ยคืน ปีการศึกษา ${esc(c.yearName)}`, `ปันผล ${c.a.divRate}% ของมูลค่าหุ้น · เฉลี่ยคืน ${c.a.refundRate}% ของยอดซื้อ${closing ? '' : ' · ฉบับร่าง'}`)}
    <table class="t pt"><tr><th>ที่</th><th>เลขสมาชิก</th><th>ชื่อ-สกุล</th><th>ชั้น</th><th class="n">ปันผล</th><th class="n">เฉลี่ยคืน</th><th class="n">รวม (บาท)</th><th style="width:22%">ลายมือชื่อผู้รับเงิน</th></tr>
    ${c.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.id)}</td><td>${esc(r.name)}</td><td>${esc(r.cls)}</td><td class="n">${money(r.div)}</td><td class="n">${money(r.ref)}</td><td class="n"><b>${money(r.total)}</b></td><td></td></tr>`).join('')}
    <tr class="sum"><td colspan="4">รวม ${c.rows.length} คน</td><td class="n">${money(c.totals.div)}</td><td class="n">${money(c.totals.ref)}</td><td class="n">${money(c.totals.total)}</td><td></td></tr></table>
    ${signs([['ผู้จ่ายเงิน'], ['ผู้ตรวจสอบ', 'auditor'], ['ครูที่ปรึกษาสหกรณ์', 'coopTeacher']])}${foot()}</div>`;
}
function slipsHTML(c) {
  return `<div class="paper slips">${c.rows.map(r => `<div class="slip"><b>ใบแจ้งเงินปันผลและเฉลี่ยคืน</b><div class="muted">สหกรณ์ร้านค้า${esc(S.school)} · ปีการศึกษา ${esc(c.yearName)}</div>
    <div class="kv"><span>${esc(r.id)} ${esc(r.name)}</span><span>${esc(r.cls)}</span></div>
    <div class="kv"><span>หุ้น ${r.shares} หุ้น × ${c.shareValue} บาท × ${c.a.divRate}%</span><span>${money(r.div)}</span></div>
    <div class="kv"><span>ยอดซื้อ ${money(r.buy, 0)} บาท × ${c.a.refundRate}%</span><span>${money(r.ref)}</span></div>
    <div class="kv"><b>รวมได้รับ</b><b>${money(r.total)} บาท</b></div></div>`).join('')}</div>`;
}
function dailyHTML(iso) {
  const all = D.sales.filter(s => isoOf(s.ts) === iso).sort((a, b) => a.ts - b.ts);
  const live = all.filter(s => !s.voided), voided = all.filter(s => s.voided);
  const sum = a => a.reduce((t, s) => t + s.amount, 0);
  const byCashier = {}; live.forEach(s => { const k = s.byName || '–'; byCashier[k] = byCashier[k] || []; byCashier[k].push(s); });
  return `<div class="paper">${paperHead('ใบสรุปยอดรายรับประจำวัน', thDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}
    <table class="t pt"><tr><th>รายการ</th><th class="n">จำนวนบิล</th><th class="n">จำนวนเงิน (บาท)</th></tr>
      <tr><td>ขายให้สมาชิก</td><td class="n">${live.filter(s => s.memberId).length}</td><td class="n">${money(sum(live.filter(s => s.memberId)))}</td></tr>
      <tr><td>ขายให้บุคคลทั่วไป</td><td class="n">${live.filter(s => !s.memberId).length}</td><td class="n">${money(sum(live.filter(s => !s.memberId)))}</td></tr>
      <tr class="sum"><td>รวมรับเงินสด</td><td class="n">${live.length}</td><td class="n">${money(sum(live))}</td></tr>
      ${live.some(s => s.mobile) ? `<tr><td class="muted">ในจำนวนนี้ รับผ่านเครื่องเก็บเงินมือถือ</td><td class="n">${live.filter(s => s.mobile).length}</td><td class="n">${money(sum(live.filter(s => s.mobile)))}</td></tr>` : ''}
      ${voided.length ? `<tr><td class="red">รายการที่ยกเลิก (ไม่นับ)</td><td class="n">${voided.length}</td><td class="n">${money(sum(voided))}</td></tr>` : ''}</table>
    <h4>แยกตามผู้บันทึก</h4><table class="t pt"><tr><th>ผู้บันทึก</th><th class="n">จำนวนบิล</th><th class="n">จำนวนเงิน (บาท)</th></tr>
      ${Object.entries(byCashier).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.length}</td><td class="n">${money(sum(v))}</td></tr>`).join('') || '<tr><td colspan="3">ไม่มีรายการ</td></tr>'}</table>
    ${voided.length ? `<h4>รายการที่ยกเลิก</h4><table class="t pt"><tr><th>เวลา</th><th>ยอด</th><th>เหตุผล</th><th>ผู้ยกเลิก</th></tr>${voided.map(s => `<tr><td>${thTime(s.ts)}</td><td>${money(s.amount)}</td><td>${esc(s.voidReason)}</td><td>${esc(s.voidBy)}</td></tr>`).join('')}</table>` : ''}
    ${shiftsTableHTML(iso)}
    ${signs([['ผู้ส่งเงิน (แคชเชียร์)'], ['ผู้รับเงิน'], ['ครูที่ปรึกษาสหกรณ์', 'coopTeacher']])}${foot()}</div>`;
}
function membersHTML() {
  const list = [...D.members].sort((a, b) => a.id.localeCompare(b.id));
  return `<div class="paper">${paperHead('ทะเบียนสมาชิกและหุ้น', `ณ วันที่ ${thDate(todayISO(), { day: 'numeric', month: 'long', year: 'numeric' })} · หุ้นละ ${S.shareValue} บาท`)}
    <table class="t pt"><tr><th>ที่</th><th>เลขสมาชิก</th><th>ชื่อ-สกุล</th><th>ประเภท</th><th>ชั้น</th><th class="n">หุ้น</th><th class="n">มูลค่าหุ้น</th><th>สถานะ</th></tr>
    ${list.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.id)}</td><td>${esc(m.name)}</td><td>${m.type === 'teacher' ? 'ครู' : 'นักเรียน'}</td><td>${esc(m.cls || '')}</td><td class="n">${sharesOf(m.id)}</td><td class="n">${money(sharesOf(m.id) * S.shareValue)}</td><td>${{ active: 'ปกติ', left: 'ลาออก', graduated: 'จบการศึกษา' }[m.status]}</td></tr>`).join('')}
    <tr class="sum"><td colspan="5">รวม ${list.length} คน</td><td class="n">${list.reduce((a, m) => a + sharesOf(m.id), 0).toLocaleString()}</td><td class="n">${money(list.reduce((a, m) => a + sharesOf(m.id), 0) * S.shareValue)}</td><td></td></tr></table>${foot()}</div>`;
}

let repUI = { tab: 'year', day: null };
function renderReports(root) {
  repUI.day = repUI.day || todayISO();
  const tabs = [['year', 'สรุปรายได้สิ้นปี'], ['daily', 'สรุปยอดรายวัน'], ['members', 'ทะเบียนสมาชิกและหุ้น']];
  const html = repUI.tab === 'year' ? yearReportHTML() : repUI.tab === 'daily' ? dailyHTML(repUI.day) : membersHTML();
  root.innerHTML = shell('รายงาน', 'ดูตัวอย่างก่อนพิมพ์ กระดาษ A4 · บันทึกเป็น PDF ได้จากหน้าต่างพิมพ์', `
    <div class="row noprint" style="margin-bottom:14px">${tabs.map(t => `<button class="pill ${repUI.tab === t[0] ? 'on' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}
      ${repUI.tab === 'daily' ? `<input class="inp" type="date" id="rd" value="${repUI.day}" style="width:auto">` : ''}
      ${repUI.tab === 'year' ? `<label class="muted" style="font-size:13px">ภาคเรียนที่ 2 เริ่ม <input class="inp" type="date" id="s2" value="${sem2()}" style="width:auto"></label>` : ''}
      <span class="grow"></span><button class="btn pri" id="pr">พิมพ์ / บันทึก PDF</button></div>
    <div class="preview">${html}</div>`);
  $$('[data-tab]').forEach(b => b.onclick = () => { repUI.tab = b.dataset.tab; renderReports(root); });
  $('#rd') && ($('#rd').onchange = e => { repUI.day = e.target.value; renderReports(root); });
  $('#s2') && ($('#s2').onchange = async e => { S.sem2Start = e.target.value; await saveSettings(); renderReports(root); });
  $('#pr').onclick = () => printDoc(html);
}

// ---------- ตั้งค่า ----------
function renderSettings(root) {
  root.innerHTML = shell('ตั้งค่า', 'ข้อมูลสหกรณ์ ผู้ใช้ และการสำรองข้อมูล', `
    <div class="grid two" style="grid-template-columns:1fr 1fr;align-items:start">
      <div class="card"><h3>ข้อมูลสหกรณ์</h3>
        <label class="f">ชื่อโรงเรียน</label><input class="inp" id="s_school" value="${esc(S.school)}">
        <div class="row"><div class="grow"><label class="f">มูลค่าหุ้นละ (บาท)</label><input class="inp" id="s_share" inputmode="decimal" value="${S.shareValue}"></div>
          <div class="grow"><label class="f">ค่าธรรมเนียมแรกเข้า (บาท)</label><input class="inp" id="s_fee" inputmode="decimal" value="${S.entryFee}"></div></div>
        <label class="f">ปีการศึกษา (พ.ศ.)</label><input class="inp" id="s_year" value="${esc(S.yearName)}">
        <div class="row"><div class="grow"><label class="f">วันเริ่มปีการศึกษา</label><input class="inp" type="date" id="s_ys" value="${S.yearStart}"></div>
          <div class="grow"><label class="f">วันสิ้นปีการศึกษา</label><input class="inp" type="date" id="s_ye" value="${S.yearEnd}"></div></div>
        <label class="f">ประเภทการซื้อ (คั่นด้วยจุลภาค)</label><input class="inp" id="s_cat" value="${esc(S.categories.join(', '))}">
        <h3 style="margin-top:20px">ข้อมูลโรงเรียนและผู้ลงนามในเอกสาร</h3>
        <div class="row"><div class="grow"><label class="f">ผู้อำนวยการโรงเรียน</label><input class="inp" id="o_director" value="${esc(S.org.director)}"></div>
          <div class="grow"><label class="f">ครูที่ปรึกษาสหกรณ์</label><input class="inp" id="o_coopTeacher" value="${esc(S.org.coopTeacher)}"></div></div>
        <div class="row"><div class="grow"><label class="f">ผู้ตรวจสอบ</label><input class="inp" id="o_auditor" value="${esc(S.org.auditor)}"></div>
          <div class="grow"><label class="f">หน่วยงานต้นสังกัด (สพป./สพม.)</label><input class="inp" id="o_affiliation" value="${esc(S.org.affiliation)}"></div></div>
        <div class="row"><div class="grow"><label class="f">อำเภอ</label><input class="inp" id="o_district" value="${esc(S.org.district)}"></div>
          <div class="grow"><label class="f">จังหวัด</label><input class="inp" id="o_province" value="${esc(S.org.province)}"></div></div>
        <p class="muted" style="font-size:13px">ชื่อผู้ลงนามจะพิมพ์ใต้เส้นลงชื่อในรายงาน ถ้าเว้นว่างจะพิมพ์เป็นเส้นจุด</p>
        <button class="btn pri" id="s_save" style="margin-top:6px">บันทึกการตั้งค่า</button></div>
      <div class="grid">
        ${mobileCard()}
        <div class="card"><h3>สำรองและกู้คืนข้อมูล</h3>
          <p class="muted">สำรองล่าสุด: ${S.lastBackup ? new Date(S.lastBackup).toLocaleString('th-TH') : 'ยังไม่เคย'}. ควรสำรองทุกสัปดาห์ เก็บไฟล์ไว้ในแฟลชไดรฟ์หรือ Google Drive</p>
          <div class="row"><button class="btn pri" id="bk">สำรองข้อมูล (ดาวน์โหลดไฟล์)</button><button class="btn" id="rs">กู้คืนจากไฟล์</button><button class="btn" id="hist">ดูประวัติและคืนข้อมูล</button></div>
          <p class="muted" style="font-size:13px;margin-bottom:0">ระบบเก็บประวัติในเครื่องให้อัตโนมัติทุก 10 นาทีที่มีการแก้ไข สูงสุด ${HIST_MAX} ชุด</p>
          <input type="file" id="rf" accept=".json,application/json" hidden></div>
        <div class="card"><h3>นำเข้า/ส่งออก</h3>
          <p class="muted" style="font-size:13px">นำเข้าสมาชิกจากไฟล์ Excel (.xlsx) หรือ CSV คอลัมน์: เลขสมาชิก, ชื่อ-สกุล, ประเภท (นักเรียน/ครู), ชั้น, จำนวนหุ้น</p>
          <div class="row"><button class="btn" id="imp">นำเข้าสมาชิก (Excel)</button><button class="btn" id="tpl">แม่แบบ Excel</button></div>
          <p class="muted" style="font-size:13px;margin:14px 0 6px">นำเข้ารายรับ (ยอดขาย) และรายจ่ายตามบิลจาก Excel/CSV เช่น ข้อมูลจากสมุดหรือโปรแกรมเดิม ระบบข้ามรายการที่ซ้ำให้</p>
          <div class="row"><button class="btn" id="ims">นำเข้ารายรับ</button><button class="btn" id="ime">นำเข้ารายจ่าย</button><a href="#" id="tps" style="font-size:13px">แม่แบบรายรับ</a><a href="#" id="tpe" style="font-size:13px">แม่แบบรายจ่าย</a></div>
          <input type="file" id="sf" accept=".xlsx,.csv" hidden><input type="file" id="ef" accept=".xlsx,.csv" hidden>
          <div class="row" style="margin-top:14px"><button class="btn" id="exs">ส่งออกยอดขาย</button><button class="btn" id="exm">ส่งออกสมาชิกและหุ้น</button><button class="btn" id="exe">ส่งออกรายจ่าย</button></div>
          <input type="file" id="cf" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div>
        <div class="card"><h3>เกี่ยวกับโปรแกรม</h3><p class="muted" style="margin:0"><b>CoopOne</b> ระบบสหกรณ์ร้านค้าโรงเรียน รุ่น ${APP_VERSION} · ทำงานออฟไลน์ ข้อมูลอยู่ในเครื่องนี้เท่านั้น</p></div>
        <div class="card"><h3>ผู้ใช้</h3>
          ${D.users.map(u => `<div class="kv"><span>${esc(u.name)} · ${u.role === 'teacher' ? 'ครู' : 'นักเรียน'} ${u.active ? '' : '<span class="tag x">ปิดใช้</span>'}</span><span><a href="#" data-pin="${u.id}">เปลี่ยน PIN</a>${u.id !== me.id ? ` · <a href="#" data-tog="${u.id}">${u.active ? 'ปิดใช้' : 'เปิดใช้'}</a>` : ''}</span></div>`).join('')}
          <button class="btn out" id="nu" style="margin-top:10px">+ เพิ่มผู้ใช้</button></div>
      </div>
    </div>`);
  $('#s_save').onclick = async () => {
    const sv = Number($('#s_share').value), fee = Number($('#s_fee').value);
    if (!(sv > 0)) return toast('มูลค่าหุ้นไม่ถูกต้อง');
    if (sv !== S.shareValue && D.shares.length && !(await ask('เปลี่ยนมูลค่าหุ้นจะคิดมูลค่าหุ้นเดิมทั้งหมดตามราคาใหม่ ยืนยันหรือไม่?'))) return;
    const oldYear = S.yearName;
    Object.keys(S.org).forEach(k => S.org[k] = $('#o_' + k).value.trim()); S.setupDone.settings = true;
    Object.assign(S, { school: $('#s_school').value.trim() || S.school, shareValue: sv, entryFee: fee || 0, yearName: $('#s_year').value.trim(), yearStart: $('#s_ys').value, yearEnd: $('#s_ye').value, categories: $('#s_cat').value.split(',').map(x => x.trim()).filter(Boolean) });
    await saveSettings(); if (oldYear !== S.yearName) await loadClosing(); toast('บันทึกการตั้งค่าแล้ว'); render();
  };
  $('#bk').onclick = backup;
  $('#rs').onclick = () => $('#rf').click();
  $('#rf').onchange = e => restoreFile(e.target.files[0]);
  $('#imp').onclick = () => $('#cf').click();
  $('#cf').onchange = e => importMembers(e.target.files[0]);
  $('#tpl').onclick = () => downloadXlsx('แม่แบบนำเข้าสมาชิก.xlsx', 'สมาชิก', [['เลขสมาชิก', 'ชื่อ-สกุล', 'ประเภท', 'ชั้น', 'จำนวนหุ้น'], ['10452', 'ด.ช.ธนพล ใจดี', 'นักเรียน', 'ม.2/3', 20], ['T0015', 'ครูสมศรี วงศ์ไทย', 'ครู', '', 100]]);
  $('#exs').onclick = () => {
    const rows = [['วันที่', 'เวลา', 'เลขสมาชิก', 'ชื่อ', 'ยอดเงิน', 'ประเภท', 'หมายเหตุ', 'ผู้บันทึก', 'ยกเลิก', 'เหตุผลยกเลิก']];
    [...D.sales].sort((a, b) => a.ts - b.ts).forEach(s => { const m = s.memberId && memberById(s.memberId); rows.push([isoOf(s.ts), thTime(s.ts), s.memberId || '', m ? m.name : 'ลูกค้าทั่วไป', s.amount, s.cat || '', s.note || '', s.byName || '', s.voided ? 'ใช่' : '', s.voidReason || '']); });
    downloadXlsx(`ยอดขาย-${todayISO()}.xlsx`, 'ยอดขาย', rows);
  };
  $('#exm').onclick = () => downloadXlsx(`สมาชิกและหุ้น-${todayISO()}.xlsx`, 'สมาชิก', [['เลขสมาชิก', 'ชื่อ-สกุล', 'ประเภท', 'ชั้น', 'วันที่สมัคร', 'สถานะ', 'จำนวนหุ้น', 'มูลค่าหุ้น', `ยอดซื้อปี ${S.yearName}`]].concat([...D.members].sort((a, b) => a.id.localeCompare(b.id)).map(m => [m.id, m.name, m.type === 'teacher' ? 'ครู' : 'นักเรียน', m.cls || '', m.joined || '', { active: 'ปกติ', left: 'ลาออก', graduated: 'จบการศึกษา' }[m.status], sharesOf(m.id), sharesOf(m.id) * S.shareValue, purchasesOf(m.id)])));
  $('#exe').onclick = () => downloadXlsx(`รายจ่าย-${todayISO()}.xlsx`, 'รายจ่าย', [['วันที่ในบิล', 'เลขที่บิล', 'ร้านค้า', 'ประเภท', 'รายการ', 'ยอดเงิน', 'มีรูปบิล', 'ผู้บันทึก']].concat([...D.expenses].sort((a, b) => a.billDate.localeCompare(b.billDate)).map(e => [e.billDate, e.billNo, e.vendor, e.type === 'goods' ? 'ซื้อสินค้า' : 'ค่าใช้จ่ายอื่น', e.desc || '', e.amount, e.photo ? 'มี' : 'ไม่มี', e.by])));
  $('#hist').onclick = historyDialog;
  bindMobileCard();
  $('#ims').onclick = () => $('#sf').click(); $('#sf').onchange = e => { importSales(e.target.files[0]); e.target.value = ''; };
  $('#ime').onclick = () => $('#ef').click(); $('#ef').onchange = e => { importExpenses(e.target.files[0]); e.target.value = ''; };
  $('#tps').onclick = e => { e.preventDefault(); downloadXlsx('แม่แบบนำเข้ารายรับ.xlsx', 'รายรับ', SALES_TPL); };
  $('#tpe').onclick = e => { e.preventDefault(); downloadXlsx('แม่แบบนำเข้ารายจ่าย.xlsx', 'รายจ่าย', EXP_TPL); };
  $('#nu').onclick = () => userForm();
  $$('[data-pin]').forEach(a => a.onclick = e => { e.preventDefault(); userForm(D.users.find(u => u.id === a.dataset.pin)); });
  $$('[data-tog]').forEach(a => a.onclick = async e => { e.preventDefault(); const u = D.users.find(x => x.id === a.dataset.tog); u.active = !u.active; await save('users', u); render(); });
}
function userForm(u) {
  const edit = !!u;
  modal(`<h3>${edit ? 'เปลี่ยน PIN: ' + esc(u.name) : 'เพิ่มผู้ใช้'}</h3>
    ${edit ? '' : `<label class="f">ชื่อ</label><input class="inp" id="un" placeholder="เช่น ด.ญ.มานี (ม.5/1)">
    <label class="f">บทบาท</label><select class="inp" id="ur"><option value="student">นักเรียน (บันทึกยอดขายได้อย่างเดียว)</option><option value="teacher">ครู (ใช้ได้ทุกหน้า)</option></select>`}
    <label class="f">PIN 4–6 หลัก</label><input class="inp" id="up" inputmode="numeric" type="password" maxlength="6">
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok>บันทึก</button></div>`,
    (md, close) => {
      $('[data-x]', md).onclick = close;
      $('[data-ok]', md).onclick = async () => {
        const p = $('#up', md).value; if (!/^\d{4,6}$/.test(p)) return toast('PIN ต้องเป็นตัวเลข 4–6 หลัก');
        if (edit) { u.pin = await hashPin(p); await save('users', u); }
        else { const n = $('#un', md).value.trim(); if (!n) return toast('กรอกชื่อ'); await save('users', { id: uid(), name: n, role: $('#ur', md).value, pin: await hashPin(p), active: true }); }
        close(); toast('บันทึกแล้ว'); render();
      };
    });
}
async function backup() {
  const data = { app: 'school-coop', version: 1, exportedAt: new Date().toISOString(), settings: S };
  for (const s of Object.keys(D)) data[s] = D[s];
  S.lastBackup = Date.now(); data.settings = S; await saveSettings();
  download(`CoopOne-สำรอง-${todayISO()}.json`, JSON.stringify(data));
  toast('ดาวน์โหลดไฟล์สำรองแล้ว'); render();
}
async function restoreFile(file) {
  if (!file) return;
  let data; try { data = JSON.parse(await file.text()); } catch { return toast('ไฟล์ไม่ถูกต้อง'); }
  if (data.app !== 'school-coop') return toast('ไม่ใช่ไฟล์สำรองของระบบนี้');
  if (D.users.length && !(await ask(`กู้คืนข้อมูลจากไฟล์วันที่ ${new Date(data.exportedAt).toLocaleString('th-TH')}? ข้อมูลในเครื่องนี้ทั้งหมดจะถูกแทนที่`, 'กู้คืน', true))) return;
  for (const s of Object.keys(D)) { await dbClear(s); for (const r of data[s] || []) await dbPut(s, r); }
  await dbPut('kv', { id: 'settings', value: data.settings || {} });
  await loadAll(); await loadClosing(); me = null; sessionStorage.removeItem('me'); toast('กู้คืนข้อมูลแล้ว กรุณาเข้าสู่ระบบ'); go(''); render();
}
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
async function importMembers(file) {
  if (!file) return;
  let rows;
  try { rows = /\.xlsx$/i.test(file.name) ? await readXlsx(file) : parseCSV((await file.text()).replace(/^\ufeff/, '')); }
  catch (e) { return toast('อ่านไฟล์ไม่ได้: ' + e.message); }
  rows = rows.map(r => r.map(x => String(x ?? '')));
  if (rows.length && !/^\d/.test(rows[0][0].trim()) && !/^T\d/i.test(rows[0][0].trim())) rows.shift(); // หัวตาราง
  let add = 0, skip = 0;
  for (const r of rows) {
    const [id, name, type, cls, q] = r.map(x => (x || '').trim());
    if (!id || !name || memberById(id)) { skip++; continue; }
    S.setupDone.members = true; await save('members', { id, name, type: /ครู|บุคลากร|teacher/i.test(type) ? 'teacher' : 'student', cls, joined: todayISO(), status: 'active', entryFee: 0 });
    const n = parseInt(q, 10); if (n > 0) await save('shares', { id: uid(), memberId: id, date: todayISO(), kind: 'buy', qty: n, amount: n * S.shareValue, by: me.name, ts: Date.now(), imported: true });
    add++;
  }
  toast(`นำเข้า ${add} คน${skip ? ` · ข้าม ${skip} แถว (ซ้ำหรือข้อมูลไม่ครบ)` : ''}`); render();
}

// ---------- ประวัติข้อมูลอัตโนมัติ ----------
const APP_VERSION = '1.5.0';
const HIST_MAX = 80, HIST_EVERY = 10 * 60e3;
let dirty = false, lastSnap = 0;
function markDirty() { dirty = true; }
function snapshotData() {
  const data = { app: 'school-coop', version: 1, exportedAt: new Date().toISOString(), settings: S };
  for (const s of Object.keys(D)) data[s] = D[s];
  // รูปบิลไม่เก็บซ้ำในประวัติ (ใหญ่) คืนข้อมูลแล้วใช้รูปเดิมในเครื่อง
  data.expenses = D.expenses.map(e => Object.assign({}, e, { photo: e.photo ? '@keep' : null }));
  return data;
}
async function autoSnapshot(force) {
  if (!dirty || !D.users.length) return;
  if (!force && Date.now() - lastSnap < HIST_EVERY) return;
  dirty = false; lastSnap = Date.now();
  const data = snapshotData();
  await dbPut('history', { id: 'h' + String(Date.now()).padStart(15, '0'), ts: Date.now(), sales: D.sales.length, members: D.members.length, expenses: D.expenses.length, data });
  const all = await dbAll('history');
  if (all.length > HIST_MAX) { const old = all.sort((a, b) => a.ts - b.ts).slice(0, all.length - HIST_MAX); await tx('history', 'readwrite', st => old.forEach(h => st.delete(h.id))); }
}
async function historyDialog() {
  await autoSnapshot(true);
  const list = (await dbAll('history')).sort((a, b) => b.ts - a.ts);
  modal(`<h3>ประวัติข้อมูล (${list.length} ชุด)</h3><p class="muted" style="font-size:13px">เลือกจุดเวลาที่ต้องการคืนข้อมูล ระบบจะเก็บข้อมูลปัจจุบันเป็นประวัติก่อนคืนเสมอ</p>
    <div style="max-height:55vh;overflow:auto">${list.map(h => `<div class="alert" style="align-items:center"><span><b>${new Date(h.ts).toLocaleString('th-TH')}</b><br><span class="muted" style="font-size:13px">ขาย ${h.sales.toLocaleString()} รายการ · สมาชิก ${h.members} คน · บิล ${h.expenses} ใบ</span></span><span class="grow"></span><button class="btn sm" data-h="${h.id}">คืนข้อมูลจุดนี้</button></div>`).join('') || '<p class="muted">ยังไม่มีประวัติ</p>'}</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x>ปิด</button></div>`,
    (m, close) => {
      $('[data-x]', m).onclick = close;
      $$('[data-h]', m).forEach(b => b.onclick = async () => {
        const h = list.find(x => x.id === b.dataset.h); close();
        if (!(await ask(`คืนข้อมูลเป็น ณ ${new Date(h.ts).toLocaleString('th-TH')}? ข้อมูลที่บันทึกหลังจากนั้นจะหายไป (ยังกลับมาได้จากประวัติ)`, 'คืนข้อมูล', true))) return;
        dirty = true; await autoSnapshot(true);
        const photos = Object.fromEntries(D.expenses.filter(e => e.photo).map(e => [e.id, e.photo]));
        const data = h.data;
        data.expenses = (data.expenses || []).map(e => Object.assign({}, e, { photo: e.photo === '@keep' ? (photos[e.id] || null) : e.photo }));
        for (const s of Object.keys(D)) { await dbClear(s); for (const r of data[s] || []) await dbPut(s, r); }
        await dbPut('kv', { id: 'settings', value: data.settings || {} });
        await loadAll(); await loadClosing(); me = D.users.find(u => u.id === me.id && u.active) || null;
        if (!me) sessionStorage.removeItem('me');
        toast('คืนข้อมูลแล้ว'); render();
      });
    });
}

// ---------- ไฟล์ Excel (.xlsx) แบบไม่ใช้ไลบรารีภายนอก ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) { // files: [[name, Uint8Array]] → zip (ไม่บีบอัด)
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const [name, data] of files) {
    const nb = enc.encode(name), crc = crc32(data);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)];
    parts.push(new Uint8Array(head), nb, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += head.length + nb.length + data.length;
  }
  const csize = central.reduce((a, p) => a + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xesc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function makeXlsx(sheetName, rows) {
  const enc = new TextEncoder();
  const widths = rows[0].map((_, j) => Math.min(50, Math.max(8, ...rows.map(r => String(r[j] ?? '').length + 2))));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => {
    const ref = colName(j) + (i + 1), st = i === 0 ? ' s="1"' : '';
    return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${i ? ' s="2"' : st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xesc(v ?? '')}</t></is></c>`;
  }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="11"/><name val="Tahoma"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3F6E8"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`;
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xesc(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheet], ['xl/styles.xml', styles]
  ].map(([n, t]) => [n, enc.encode(t)]);
  return zipStore(files);
}
function downloadXlsx(name, sheetName, rows) {
  saveBlob(name, makeXlsx(sheetName, rows));
}
async function unzipEntries(buf) { // อ่าน zip (รองรับ store และ deflate)
  const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ไม่ใช่ไฟล์ Excel (.xlsx)');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {};
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u8.subarray(start, start + csz);
    out[name] = async () => method === 0 ? dec.decode(raw) : dec.decode(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    p += 46 + nl + xl + cl;
  }
  return out;
}
async function readXlsx(file) {
  const z = await unzipEntries(await file.arrayBuffer());
  const xml = async n => z[n] ? new DOMParser().parseFromString(await z[n](), 'application/xml') : null;
  const ss = await xml('xl/sharedStrings.xml');
  const strings = ss ? [...ss.getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheetName = Object.keys(z).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('ไม่พบแผ่นงาน');
  const doc = await xml(sheetName), rows = [];
  for (const r of doc.getElementsByTagName('row')) {
    const row = [];
    for (const c of r.getElementsByTagName('c')) {
      const ref = c.getAttribute('r') || '', col = ref.replace(/\d+/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      let val = t === 's' ? strings[+v.textContent] : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : v ? v.textContent : '';
      row[col >= 0 ? col : row.length] = val;
    }
    rows.push([...row].map(x => x ?? ''));
  }
  return rows.filter(r => r.some(x => String(x).trim()));
}

// ---------- รายการตั้งค่าครั้งแรก ----------
function setupChecklist() {
  const items = [
    [!!S.setupDone.settings, 'ตรวจข้อมูลสหกรณ์และใส่ชื่อผู้ลงนาม', 'settings'],
    [D.users.some(u => u.role === 'student' && u.active), 'เพิ่มผู้ใช้สำหรับนักเรียนที่ช่วยขาย', 'settings'],
    [D.users.filter(u => u.role === 'teacher' && u.active).length >= 2, 'เพิ่มครูอีก 1 คน (ไว้เปลี่ยน PIN ให้กันเมื่อลืม)', 'settings'],
    [D.members.length > 0, 'สมัครสมาชิกหรือนำเข้ารายชื่อจาก Excel', 'members'],
    [!!S.lastBackup, 'สำรองข้อมูลครั้งแรก', 'settings']
  ];
  const done = items.filter(i => i[0]).length;
  if (done === items.length || S.setupDone.hideChecklist) return '';
  return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">เริ่มต้นใช้งาน (${done}/${items.length})</h3><a href="#" id="hideck" class="muted" style="font-size:13px">ซ่อน</a></div>
    ${items.map(i => `<a class="alert" href="#/${i[2]}" style="text-decoration:none;color:inherit;margin:10px 0 0"><span class="tag ${i[0] ? 'g' : 'x'}">${i[0] ? '✓ เสร็จแล้ว' : 'ยังไม่ทำ'}</span><span>${i[1]}</span></a>`).join('')}</div>`;
}

// ---------- นำเข้ารายรับ (ยอดขาย) และรายจ่ายจาก Excel/CSV ----------
function parseDateCell(v) {
  // รองรับ 2026-12-05, 5/12/2569, 5/12/2026, เลขวันที่ของ Excel
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5); return d.toISOString().slice(0, 10); }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) { let y = +m[1]; if (y > 2400) y -= 543; return `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; }
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += y > 50 ? 2500 : 2000; if (y > 2400) y -= 543; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
function parseTimeCell(v) {
  const s = String(v ?? '').trim();
  if (/^0?\.\d+$/.test(s)) { const mins = Math.round(Number(s) * 1440); return [Math.floor(mins / 60), mins % 60]; }
  const m = s.match(/(\d{1,2})[:.](\d{2})/); return m ? [+m[1], +m[2]] : [12, 0];
}
const numCell = v => { const n = Number(String(v ?? '').replace(/[,฿\s]/g, '')); return isFinite(n) ? n : NaN; };
function colIndex(header, names) { return header.findIndex(h => names.some(n => String(h).replace(/\s/g, '').includes(n))); }

async function readSheetFile(file) {
  const rows = /\.xlsx$/i.test(file.name) ? await readXlsx(file) : parseCSV((await file.text()).replace(/^﻿/, ''));
  return rows.map(r => r.map(x => String(x ?? '').trim()));
}
function importPreview(title, ok, bad, dup, onGo) {
  modal(`<h3>${title}</h3>
    <div class="kv"><span>พร้อมนำเข้า</span><b class="gt">${ok.length.toLocaleString()} รายการ · ${baht(ok.reduce((a, r) => a + r.amount, 0), 2)}</b></div>
    <div class="kv"><span class="muted">ซ้ำกับที่มีอยู่แล้ว (ข้าม)</span><b>${dup}</b></div>
    <div class="kv"><span class="muted">ข้อมูลไม่ครบหรือผิดรูปแบบ (ข้าม)</span><b class="${bad.length ? 'red' : ''}">${bad.length}</b></div>
    ${bad.length ? `<div class="muted" style="font-size:13px;max-height:120px;overflow:auto">${bad.slice(0, 20).map(b => `แถว ${b[0]}: ${esc(b[1])}`).join('<br>')}</div>` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok ${ok.length ? '' : 'disabled'}>นำเข้า ${ok.length.toLocaleString()} รายการ</button></div>`,
    (m, close) => { $('[data-x]', m).onclick = close; $('[data-ok]', m).onclick = async () => { close(); await onGo(); }; });
}
async function importSales(file) {
  if (!file) return;
  let rows; try { rows = await readSheetFile(file); } catch (e) { return toast('อ่านไฟล์ไม่ได้: ' + e.message); }
  const h = rows.shift() || [];
  const ci = { d: colIndex(h, ['วันที่']), t: colIndex(h, ['เวลา']), m: colIndex(h, ['เลขสมาชิก', 'รหัสสมาชิก']), a: colIndex(h, ['ยอดเงิน', 'จำนวนเงิน', 'ยอดขาย', 'รายรับ']), c: colIndex(h, ['ประเภท']), n: colIndex(h, ['หมายเหตุ']), b: colIndex(h, ['ผู้บันทึก']), v: colIndex(h, ['ยกเลิก']) };
  if (ci.d < 0 || ci.a < 0) return toast('ไม่พบคอลัมน์ "วันที่" และ "ยอดเงิน" ในแถวแรก ดาวน์โหลดแม่แบบเพื่อดูรูปแบบ');
  const seen = new Set(D.sales.map(s => `${s.ts}|${s.amount}|${s.memberId || ''}`));
  const ok = [], bad = []; let dup = 0;
  rows.forEach((r, i) => {
    const line = i + 2, d = parseDateCell(r[ci.d]), amount = numCell(r[ci.a]);
    if (ci.v >= 0 && /ใช่|yes|1/i.test(r[ci.v] || '')) return;
    if (!d) return bad.push([line, 'วันที่ไม่ถูกต้อง']);
    if (!(amount > 0)) return bad.push([line, 'ยอดเงินไม่ถูกต้อง']);
    let memberId = ci.m >= 0 ? r[ci.m] : '';
    if (memberId && !memberById(memberId)) return bad.push([line, `ไม่พบเลขสมาชิก ${memberId}`]);
    const [hh, mm] = ci.t >= 0 ? parseTimeCell(r[ci.t]) : [12, 0];
    const ts = new Date(`${d}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`).getTime() + (i % 60) * 1000;
    const key = `${ts}|${amount}|${memberId || ''}`, keyMin = `${ts - (i % 60) * 1000}|${amount}|${memberId || ''}`;
    if (seen.has(key) || seen.has(keyMin)) { dup++; return; }
    seen.add(key);
    ok.push({ id: uid(), ts, amount, memberId: memberId || null, cat: ci.c >= 0 && r[ci.c] ? r[ci.c] : null, note: ci.n >= 0 ? r[ci.n] : '', by: me.id, byName: (ci.b >= 0 && r[ci.b]) || 'นำเข้าจากไฟล์', voided: false, imported: true });
  });
  importPreview('นำเข้ารายรับ (ยอดขาย)', ok, bad, dup, async () => {
    for (const s of ok) await dbPut('sales', s);
    D.sales.push(...ok); markDirty(); toast(`นำเข้ารายรับ ${ok.length.toLocaleString()} รายการแล้ว`); render();
  });
}
async function importExpenses(file) {
  if (!file) return;
  let rows; try { rows = await readSheetFile(file); } catch (e) { return toast('อ่านไฟล์ไม่ได้: ' + e.message); }
  const h = rows.shift() || [];
  const ci = { d: colIndex(h, ['วันที่']), no: colIndex(h, ['เลขที่บิล', 'เลขที่', 'เลขบิล']), v: colIndex(h, ['ร้านค้า', 'ผู้ขาย']), ty: colIndex(h, ['ประเภท']), ds: colIndex(h, ['รายการ']), a: colIndex(h, ['ยอดเงิน', 'จำนวนเงิน', 'รายจ่าย']), by: colIndex(h, ['ผู้บันทึก']) };
  if (ci.d < 0 || ci.a < 0 || ci.v < 0) return toast('ไม่พบคอลัมน์ "วันที่ในบิล", "ร้านค้า" และ "ยอดเงิน" ในแถวแรก ดาวน์โหลดแม่แบบเพื่อดูรูปแบบ');
  const seen = new Set(D.expenses.map(e => `${e.billDate}|${e.billNo}|${e.vendor}|${e.amount}`));
  const ok = [], bad = []; let dup = 0;
  rows.forEach((r, i) => {
    const line = i + 2, d = parseDateCell(r[ci.d]), amount = numCell(r[ci.a]), vendor = r[ci.v] || '';
    if (!d) return bad.push([line, 'วันที่ไม่ถูกต้อง']);
    if (!vendor) return bad.push([line, 'ไม่มีชื่อร้านค้า']);
    if (!(amount > 0)) return bad.push([line, 'ยอดเงินไม่ถูกต้อง']);
    const billNo = ci.no >= 0 ? (r[ci.no] === '–' ? '' : r[ci.no]) : '';
    const key = `${d}|${billNo}|${vendor}|${amount}`;
    if (seen.has(key)) { dup++; return; } seen.add(key);
    const type = ci.ty >= 0 && /อื่น|ค่าใช้จ่าย|ดำเนินงาน|other/i.test(r[ci.ty]) ? 'other' : 'goods';
    ok.push({ id: uid(), ts: Date.now() + i, billDate: d, billNo, vendor, type, desc: ci.ds >= 0 ? r[ci.ds] : '', amount, photo: null, by: (ci.by >= 0 && r[ci.by]) || me.name, imported: true });
  });
  importPreview('นำเข้ารายจ่ายตามบิล', ok, bad, dup, async () => {
    for (const e of ok) await dbPut('expenses', e);
    D.expenses.push(...ok); markDirty(); toast(`นำเข้ารายจ่าย ${ok.length.toLocaleString()} บิลแล้ว`); render();
  });
}
const SALES_TPL = [['วันที่', 'เวลา', 'เลขสมาชิก', 'ยอดเงิน', 'ประเภท', 'หมายเหตุ'], ['2026-12-01', '10:30', '10452', 39, 'อาหาร/ขนม', ''], ['01/12/2569', '10:35', '', 12, 'เครื่องดื่ม', 'ลูกค้าทั่วไป: เว้นเลขสมาชิกว่าง']];
const EXP_TPL = [['วันที่ในบิล', 'เลขที่บิล', 'ร้านค้า', 'ประเภท', 'รายการ', 'ยอดเงิน'], ['2026-12-05', 'IV-88213', 'บ.นมไทย', 'ซื้อสินค้า', 'นมจืด UHT 10 ลัง', 4560], ['01/12/2569', '', 'ร้านวัสดุ', 'ค่าใช้จ่ายอื่น', 'ถุงพลาสติก', 450]];

// ---------- เริ่มต้น ----------
// ---------- บัตรสมาชิก QR ----------
function qrSVG(text) {
  const q = qrcode(0, 'M'); q.addData(String(text)); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
function cardHTML(m) {
  return `<div class="mcard"><div class="mc-top"><span class="mc-lg">${LOGO}</span><span><b>บัตรสมาชิกสหกรณ์ร้านค้า</b><small>${esc(S.school)}</small></span></div>
    <div class="mc-body"><div class="mc-info"><div class="mc-nm">${esc(m.name)}</div><div class="mc-cl">${m.type === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน'}${m.cls ? ' · ชั้น ' + esc(m.cls) : ''}</div>
      <div class="mc-no">เลขสมาชิก<b>${esc(m.id)}</b></div></div><div class="mc-qr">${qrSVG(m.id)}</div></div>
    <div class="mc-ft">ยื่นบัตรนี้ทุกครั้งที่ซื้อสินค้า เพื่อสะสมยอดเฉลี่ยคืน</div></div>`;
}
const CARDS_PER_PAGE = 8;
function cardsHTML(list) {
  const pages = [];
  for (let i = 0; i < list.length; i += CARDS_PER_PAGE) pages.push(list.slice(i, i + CARDS_PER_PAGE));
  return pages.map((p, i) => `<div class="paper cards"><div class="cards-h">บัตรสมาชิก ${esc(S.school)} · หน้า ${i + 1}/${pages.length} · ตัดตามขอบบัตร</div><div class="cards-g">${p.map(cardHTML).join('')}</div></div>`).join('');
}
function cardsDialog(preset) {
  const classes = [...new Set(D.members.filter(m => m.status === 'active' && m.cls).map(m => m.cls))].sort((a, b) => a.localeCompare(b, 'th'));
  let mode = preset ? 'one' : 'all', cls = classes[0] || '', from = '', to = '';
  const pick = () => {
    const act = D.members.filter(m => m.status === 'active').sort((a, b) => a.id.localeCompare(b.id, 'th', { numeric: true }));
    if (mode === 'one') return [memberById(preset)].filter(Boolean);
    if (mode === 'cls') return act.filter(m => m.cls === cls);
    if (mode === 'teacher') return act.filter(m => m.type === 'teacher');
    if (mode === 'range') return act.filter(m => (!from || m.id.localeCompare(from, 'th', { numeric: true }) >= 0) && (!to || m.id.localeCompare(to, 'th', { numeric: true }) <= 0));
    return act;
  };
  modal(`<h3>${ic('card')} พิมพ์บัตรสมาชิก</h3>
    <p class="muted" style="font-size:13px;margin-top:-6px">กระดาษ A4 หน้าละ ${CARDS_PER_PAGE} ใบ ขนาดบัตร ATM (8.6 × 5.4 ซม.) ควรติ๊ก "กราฟิกพื้นหลัง" ในหน้าต่างพิมพ์ให้สีออก</p>
    <div class="row" id="modes">${(preset ? [['one', 'คนนี้']] : []).concat([['all', 'สมาชิกทุกคน'], ['cls', 'ตามชั้นเรียน'], ['teacher', 'ครู/บุคลากร'], ['range', 'ช่วงเลขสมาชิก']]).map(x => `<button class="pill" data-md="${x[0]}">${x[1]}</button>`).join('')}</div>
    <div id="opt" style="margin-top:12px"></div>
    <div class="card" style="margin-top:14px;padding:12px;background:var(--soft);box-shadow:none"><div id="pv" class="mcard-pv"></div></div>
    <div class="row" style="justify-content:space-between;margin-top:16px"><span class="muted" id="cnt"></span><span class="row"><button class="btn" data-x>ปิด</button><button class="btn pri" data-pr>${ic('print')} พิมพ์บัตร</button></span></div>`,
    (md, close) => {
      const draw = () => {
        $$('[data-md]', md).forEach(b => b.classList.toggle('on', b.dataset.md === mode));
        $('#opt', md).innerHTML = mode === 'cls' ? `<select class="inp" id="cl">${classes.map(c => `<option ${c === cls ? 'selected' : ''}>${esc(c)}</option>`).join('') || '<option value="">ยังไม่มีข้อมูลชั้นเรียน</option>'}</select>`
          : mode === 'range' ? `<div class="row"><input class="inp grow" id="fr" placeholder="ตั้งแต่เลข" value="${esc(from)}"><span>ถึง</span><input class="inp grow" id="to" placeholder="ถึงเลข" value="${esc(to)}"></div>` : '';
        $('#cl', md) && ($('#cl', md).onchange = e => { cls = e.target.value; draw(); });
        $('#fr', md) && ($('#fr', md).onchange = e => { from = e.target.value.trim(); draw(); });
        $('#to', md) && ($('#to', md).onchange = e => { to = e.target.value.trim(); draw(); });
        const list = pick();
        $('#cnt', md).textContent = `${list.length} ใบ · ${Math.ceil(list.length / CARDS_PER_PAGE)} หน้า`;
        $('#pv', md).innerHTML = list.length ? cardHTML(list[0]) : '<p class="muted">ไม่มีสมาชิกในกลุ่มนี้</p>';
      };
      $$('[data-md]', md).forEach(b => b.onclick = () => { mode = b.dataset.md; draw(); });
      $('[data-x]', md).onclick = close;
      $('[data-pr]', md).onclick = () => { const list = pick(); if (!list.length) return toast('ไม่มีสมาชิกที่จะพิมพ์'); close(); printDoc(cardsHTML(list)); };
      draw();
    });
}

// ---------- สแกนบัตรด้วยกล้อง ----------
let jsQRLoading = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  return jsQRLoading = jsQRLoading || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/jsQR.min.js'; s.onload = res; s.onerror = () => { jsQRLoading = null; rej(new Error('โหลดตัวอ่าน QR ไม่ได้')); }; document.head.appendChild(s); });
}
function beep() {
  try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 1200; g.gain.value = .08; o.connect(g); g.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, 120); } catch { }
}
// สแกน QR ทั่วไป: onText คืน true = เสร็จ (ปิดกล้อง), คืนข้อความ = แสดงใต้ภาพ, อื่นๆ = สแกนต่อ
function scanCamera({ title, hint, onText, extra = '' }) {
  let stream = null, stopped = false, detector = null, detFail = 0, timer = null;
  const md = modal(`<h3>${ic('scan')} ${title}</h3>
    <div class="scan"><video id="sv" playsinline muted></video><div class="scan-box"></div></div>
    <p class="muted" id="sm" style="text-align:center;margin:10px 0 0">กำลังเปิดกล้อง...</p>${extra}
    <div class="row" style="justify-content:space-between;margin-top:14px"><select class="inp" id="cam" style="width:auto;max-width:60%;display:none"></select><span class="grow"></span><button class="btn" data-x>ปิด</button></div>`,
    (m, close) => { $('[data-x]', m).onclick = () => { stop(); close(); }; });
  const msg = t => { const e = $('#sm', md); if (e) e.innerHTML = t; };
  const stop = () => { stopped = true; clearTimeout(timer); stream && stream.getTracks().forEach(t => t.stop()); };
  md.addEventListener('click', e => { if (e.target === md) stop(); });
  const video = $('#sv', md), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  let last = '';
  const found = text => {
    const v = String(text || '').trim();
    const r = onText(v);
    if (r === true) { beep(); stop(); md.remove(); return true; }
    if (typeof r === 'string' && v !== last) msg(r);
    last = v;
    return false;
  };
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        if (detector) { const r = await detector.detect(video); if (r.length && found(r[0].rawValue)) return; }
        else if (window.jsQR) {
          const w = Math.min(720, video.videoWidth), h = Math.round(video.videoHeight * w / video.videoWidth);
          canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
          const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (r && r.data && found(r.data)) return;
        }
      } catch {
        // บางเครื่องมี BarcodeDetector แต่ใช้จริงไม่ได้ ให้เปลี่ยนไปใช้ jsQR
        if (detector && ++detFail >= 3) { detector = null; await loadJsQR().catch(() => msg('<span class="red">โหลดตัวอ่าน QR ไม่ได้</span>')); }
      }
    }
    timer = setTimeout(tick, 120);
  };
  const start = async deviceId => {
    stream && stream.getTracks().forEach(t => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    if (stopped) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream; await video.play();
    msg(hint);
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const sel = $('#cam', md);
    if (sel && cams.length > 1) {
      const cur = stream.getVideoTracks()[0].getSettings().deviceId;
      sel.innerHTML = cams.map((c, i) => `<option value="${esc(c.deviceId)}" ${c.deviceId === cur ? 'selected' : ''}>${esc(c.label || 'กล้อง ' + (i + 1))}</option>`).join('');
      sel.style.display = ''; sel.onchange = () => start(sel.value).catch(e => msg('<span class="red">เปิดกล้องไม่ได้: ' + esc(e.message) + '</span>'));
    }
  };
  (async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return msg('<span class="red">เครื่องหรือเบราว์เซอร์นี้ใช้กล้องไม่ได้</span> ใช้วิธีพิมพ์เลขสมาชิก หรือเครื่องสแกนแบบ USB แทน');
    try {
      if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] });
      else await loadJsQR();
      await start();
      tick();
    } catch (e) {
      msg(`<span class="red">เปิดกล้องไม่ได้</span><br><small>${e && e.name === 'NotAllowedError' ? 'กรุณากดอนุญาตให้ใช้กล้อง' : e && e.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้' : esc(e && e.message || e)}</small>`);
    }
  })();
  return { md, msg, stop };
}
// lookup: ค้นเลขสมาชิก คืน id ที่ถูกต้อง หรือ null
function scanMember(cb, lookup) {
  lookup = lookup || (v => { const m = D.members.find(x => x.id.toLowerCase() === v.toLowerCase()); return m ? m.id : null; });
  let id = null;
  scanCamera({
    title: 'สแกนบัตรสมาชิก', hint: 'หันบัตรให้ QR อยู่ในกรอบ ระบบจะอ่านเลขสมาชิกเอง',
    onText: v => { if (v.startsWith('COOP1|')) return '<span class="red">นี่คือ QR ส่งข้อมูล ไม่ใช่บัตรสมาชิก</span>'; id = lookup(v); if (id) { setTimeout(() => cb(id)); return true; } return `<span class="red">ไม่พบเลขสมาชิก "${esc(v.slice(0, 30))}"</span>`; }
  });
}

// ---------- ปิดยอดประจำวัน (นับเงินในลิ้นชัก) ----------
const DENOMS = [1000, 500, 100, 50, 20, 10, 5, 2, 1];
const shiftsOn = iso => D.shifts.filter(x => x.date === iso).sort((a, b) => a.ts - b.ts);
function shiftPeriod() {
  const t = todayISO(), prev = shiftsOn(t).pop();
  const from = prev ? prev.ts : 0;
  const sales = liveSales().filter(s => isoOf(s.ts) === t && s.ts > from && !s.mobile); // ยอดจากมือถือไม่อยู่ในลิ้นชัก
  return { date: t, from, prev, sales, cash: sales.reduce((a, s) => a + s.amount, 0) };
}
function shiftDialog() {
  const p = shiftPeriod();
  const cnt = {}; DENOMS.forEach(d => cnt[d] = '');
  let float = S.cashFloat != null ? S.cashFloat : 0, other = '', note = '';
  modal(`<h3>${ic('wallet')} ปิดยอด / นับเงินในลิ้นชัก</h3>
    <p class="muted" style="font-size:13px;margin-top:-6px">${thDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${p.prev ? 'ตั้งแต่ปิดยอดครั้งก่อน ' + thTime(p.prev.ts) : 'ตั้งแต่เปิดร้านวันนี้'} ถึงตอนนี้ · ${p.sales.length} รายการ</p>
    <div class="shift-g">
      <div><div class="muted" style="font-size:13px;margin-bottom:6px">นับธนบัตรและเหรียญ (ใส่จำนวนใบ/เหรียญ)</div>
        <div class="denoms">${DENOMS.map(d => `<label class="dn"><span class="dv ${d >= 20 ? 'note' : 'coin'}">${d.toLocaleString()}</span><span class="x">×</span><input class="inp" inputmode="numeric" data-dn="${d}" placeholder="0"><b data-sub="${d}">0</b></label>`).join('')}
          <label class="dn"><span class="dv coin">อื่นๆ</span><span class="x"></span><input class="inp" inputmode="decimal" id="oth" placeholder="บาท (เช่น สตางค์)"><b></b></label></div></div>
      <div><label class="f" style="margin-top:0">เงินทอนตั้งต้นในลิ้นชัก (บาท)</label><input class="inp" id="fl" inputmode="decimal" value="${float}">
        <div class="sumbox">
          <div class="kv"><span class="muted">ยอดขายเงินสดช่วงนี้</span><b>${baht(p.cash, 2)}</b></div>
          <div class="kv"><span class="muted">+ เงินทอนตั้งต้น</span><b id="sf"></b></div>
          <div class="kv"><span>ควรมีเงินในลิ้นชัก</span><b id="se"></b></div>
          <div class="kv"><span>นับได้จริง</span><b id="sc"></b></div>
          <div class="diff" id="sd"></div>
        </div>
        <label class="f">หมายเหตุ (ถ้าเงินเกิน/ขาด)</label><input class="inp" id="nt" placeholder="เช่น ทอนเงินเกินให้ลูกค้า"></div>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok>${ic('check')} บันทึกปิดยอด</button></div>`,
    (md, close) => {
      const calc = () => {
        const counted = DENOMS.reduce((a, d) => a + d * (parseInt(cnt[d], 10) || 0), 0) + (Number(other) || 0);
        const fl = Number(float) || 0, expected = p.cash + fl, diff = Math.round((counted - expected) * 100) / 100;
        return { counted, fl, expected, diff };
      };
      const upd = () => {
        const c = calc();
        DENOMS.forEach(d => $(`[data-sub="${d}"]`, md).textContent = money(d * (parseInt(cnt[d], 10) || 0), 0));
        $('#sf', md).textContent = baht(c.fl, 2); $('#se', md).textContent = baht(c.expected, 2); $('#sc', md).textContent = baht(c.counted, 2);
        const d = $('#sd', md);
        d.className = 'diff ' + (Math.abs(c.diff) < .005 ? 'ok' : c.diff > 0 ? 'over' : 'short');
        d.innerHTML = Math.abs(c.diff) < .005 ? '✓ เงินตรงกับยอดขาย' : c.diff > 0 ? `เงินเกิน ${baht(c.diff, 2)}` : `เงินขาด ${baht(-c.diff, 2)}`;
      };
      $$('[data-dn]', md).forEach(i => i.oninput = () => { cnt[i.dataset.dn] = i.value.replace(/\D/g, ''); upd(); });
      $$('[data-dn]', md).forEach((i, k, all) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); (all[k + 1] || $('#oth', md)).focus(); } });
      $('#oth', md).oninput = e => { other = e.target.value; upd(); };
      $('#fl', md).oninput = e => { float = e.target.value; upd(); };
      $('#nt', md).oninput = e => { note = e.target.value; };
      $('[data-x]', md).onclick = close;
      $('[data-ok]', md).onclick = async () => {
        const c = calc();
        if (!c.counted && !(await ask('ยังไม่ได้กรอกจำนวนเงินที่นับได้ บันทึกว่านับได้ 0 บาท?', 'บันทึก'))) return;
        if (Math.abs(c.diff) >= .005 && !note.trim()) { $('#nt', md).focus(); return toast('เงินไม่ตรง กรุณาใส่หมายเหตุ'); }
        const rec = { id: uid(), ts: Date.now(), date: p.date, from: p.from, sales: p.sales.length, cash: p.cash, float: c.fl, counts: Object.fromEntries(DENOMS.map(d => [d, parseInt(cnt[d], 10) || 0])), other: Number(other) || 0, counted: c.counted, expected: c.expected, diff: c.diff, note: note.trim(), by: me.id, byName: me.name };
        await save('shifts', rec);
        if (S.cashFloat !== c.fl) { S.cashFloat = c.fl; await saveSettings(); }
        close(); render();
        if (await ask(`บันทึกปิดยอดแล้ว ${Math.abs(c.diff) < .005 ? 'เงินตรง' : c.diff > 0 ? 'เงินเกิน ' + baht(c.diff, 2) : 'เงินขาด ' + baht(-c.diff, 2)} · พิมพ์ใบปิดยอดหรือไม่?`, 'พิมพ์')) printDoc(shiftSlipHTML(rec));
      };
      upd(); $('[data-dn]', md).focus();
    });
}
const diffText = d => Math.abs(d) < .005 ? 'ตรง' : d > 0 ? 'เกิน ' + money(d) : 'ขาด ' + money(-d);
function shiftSlipHTML(r) {
  return `<div class="paper">${paperHead('ใบปิดยอดและนับเงินสด', `${thDate(r.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${r.from ? thTime(r.from) : 'เปิดร้าน'} – ${thTime(r.ts)} น.`)}
    <table class="t pt"><tr><th>ชนิดเงิน</th><th class="n">จำนวน</th><th class="n">เป็นเงิน (บาท)</th></tr>
      ${DENOMS.map(d => `<tr><td>${d >= 20 ? 'ธนบัตร' : 'เหรียญ'} ${d.toLocaleString()} บาท</td><td class="n">${r.counts[d] || 0}</td><td class="n">${money(d * (r.counts[d] || 0))}</td></tr>`).join('')}
      ${r.other ? `<tr><td>อื่นๆ</td><td class="n">–</td><td class="n">${money(r.other)}</td></tr>` : ''}
      <tr class="sum"><td colspan="2">รวมเงินที่นับได้</td><td class="n">${money(r.counted)}</td></tr></table>
    <h4>เทียบกับยอดที่บันทึก</h4><table class="t pt">
      <tr><td>ยอดขายเงินสด (${r.sales} รายการ)</td><td class="n">${money(r.cash)}</td></tr>
      <tr><td>บวก เงินทอนตั้งต้น</td><td class="n">${money(r.float)}</td></tr>
      <tr class="sum"><td>เงินที่ควรมีในลิ้นชัก</td><td class="n">${money(r.expected)}</td></tr>
      <tr><td>เงินที่นับได้จริง</td><td class="n">${money(r.counted)}</td></tr>
      <tr class="sum"><td>ผลต่าง</td><td class="n">${diffText(r.diff)}</td></tr></table>
    ${r.note ? `<p>หมายเหตุ: ${esc(r.note)}</p>` : ''}
    ${signs([['ผู้นับเงิน (' + esc(r.byName) + ')'], ['ผู้รับเงิน'], ['ครูที่ปรึกษาสหกรณ์', 'coopTeacher']])}${foot()}</div>`;
}
function shiftsTableHTML(iso) {
  const list = shiftsOn(iso);
  if (!list.length) return '<p>เงินสดที่นับได้จริง ...................... บาท &nbsp; ส่วนต่าง ...................... บาท</p>';
  return `<h4>การปิดยอดและนับเงินสด</h4><table class="t pt"><tr><th>เวลา</th><th>ผู้นับ</th><th class="n">ยอดขาย</th><th class="n">เงินทอนตั้งต้น</th><th class="n">ควรมี</th><th class="n">นับได้</th><th class="n">ผลต่าง</th></tr>
    ${list.map(r => `<tr><td>${thTime(r.ts)}</td><td>${esc(r.byName)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}</td><td class="n">${money(r.cash)}</td><td class="n">${money(r.float)}</td><td class="n">${money(r.expected)}</td><td class="n">${money(r.counted)}</td><td class="n">${diffText(r.diff)}</td></tr>`).join('')}</table>`;
}
function shiftCardHTML() {
  const t = todayISO(), list = shiftsOn(t), p = shiftPeriod();
  return `<div class="card shiftc"><div class="row" style="justify-content:space-between;margin-bottom:8px"><b>${ic('wallet')} ปิดยอดวันนี้</b><span class="muted" style="font-size:13px">${list.length ? 'ปิดแล้ว ' + list.length + ' ครั้ง' : 'ยังไม่ได้ปิดยอด'}</span></div>
    ${list.slice(-3).map(r => `<div class="kv" style="font-size:14px"><span class="muted">${thTime(r.ts)} · ${esc(r.byName)}</span><span class="tag ${Math.abs(r.diff) < .005 ? 'g' : r.diff > 0 ? 'a' : 'r'}">${diffText(r.diff)}</span></div>`).join('')}
    <button class="btn out block" id="shift" style="margin-top:8px;padding:11px">นับเงินและปิดยอด${p.sales.length ? ` (${p.sales.length} รายการ ${baht(p.cash)})` : ''}</button></div>`;
}

// ---------- ส่งข้อมูลระหว่างเครื่องด้วย QR หลายภาพ ----------
const b64enc = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const streamBytes = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
async function packData(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (window.CompressionStream) { try { return '1' + b64enc(await streamBytes(raw, new CompressionStream('deflate-raw'))); } catch { } }
  return '0' + b64enc(raw);
}
async function unpackData(s) {
  let u8 = b64dec(s.slice(1));
  if (s[0] === '1') {
    if (!window.DecompressionStream) throw new Error('เบราว์เซอร์นี้เก่าเกินไป กรุณาอัปเดต Edge/Chrome หรือใช้วิธีส่งไฟล์');
    u8 = await streamBytes(u8, new DecompressionStream('deflate-raw'));
  }
  return JSON.parse(new TextDecoder().decode(u8));
}
const QR_CHUNK = 380; // ตัวอักษรต่อภาพ: ภาพไม่แน่นเกินไป กล้องโน้ตบุ๊กอ่านได้
async function qrParts(kind, obj) {
  const s = await packData(obj), key = Math.random().toString(36).slice(2, 6), n = Math.max(1, Math.ceil(s.length / QR_CHUNK));
  return Array.from({ length: n }, (_, i) => `COOP1|${kind}|${key}|${i + 1}|${n}|${s.slice(i * QR_CHUNK, (i + 1) * QR_CHUNK)}`);
}
function showQRParts(title, parts, hint, extraBtn = '') {
  let i = 0, play = parts.length > 1, timer = null;
  const svg = t => { const q = qrcode(0, 'L'); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }); };
  const imgs = parts.map(svg);
  return modal(`<h3>${title}</h3><p class="muted" style="font-size:13px;margin-top:-4px">${hint}</p>
    <div class="qrbig" id="qb"></div>
    <div class="row" style="justify-content:center;margin-top:10px">${parts.length > 1 ? `<button class="btn" id="qp">‹</button><b id="qn" style="min-width:90px;text-align:center"></b><button class="btn" id="qx">›</button><button class="btn" id="qa"></button>` : ''}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px">${extraBtn}<button class="btn" data-x>ปิด</button></div>`, (m, close) => {
    const draw = () => { $('#qb', m).innerHTML = imgs[i]; if (parts.length > 1) { $('#qn', m).textContent = `ภาพ ${i + 1}/${parts.length}`; $('#qa', m).textContent = play ? 'หยุด' : 'เล่นอัตโนมัติ'; } };
    const loop = () => { clearTimeout(timer); if (play && document.body.contains(m)) timer = setTimeout(() => { i = (i + 1) % parts.length; draw(); loop(); }, 900); };
    $('[data-x]', m).onclick = () => { clearTimeout(timer); close(); };
    if (parts.length > 1) {
      $('#qp', m).onclick = () => { play = false; i = (i - 1 + parts.length) % parts.length; draw(); loop(); };
      $('#qx', m).onclick = () => { play = false; i = (i + 1) % parts.length; draw(); loop(); };
      $('#qa', m).onclick = () => { play = !play; draw(); loop(); };
    }
    draw(); loop();
  });
}
// สแกน QR หลายภาพจนครบ แล้วส่งข้อมูลที่ถอดแล้วให้ onDone
function scanParts(kind, title, onDone) {
  const got = {}; let key = null, n = 0, busy = false;
  const h = scanCamera({
    title, hint: 'หันกล้องไปที่ QR บนหน้าจอมือถือ ภาพจะเปลี่ยนเอง ระบบเก็บให้จนครบ',
    extra: '<div class="qrdots" id="qd"></div>',
    onText: v => {
      const p = v.split('|');
      if (p[0] !== 'COOP1' || p.length < 6) return '<span class="red">QR นี้ไม่ใช่ข้อมูลจาก CoopOne</span>';
      if (p[1] !== kind) return `<span class="red">${p[1] === 'S' ? 'นี่คือ QR รายการรับเงิน ใช้ที่เครื่องแม่' : 'นี่คือ QR รายชื่อสมาชิก ใช้ที่มือถือ'}</span>`;
      if (key !== p[2]) { key = p[2]; n = Number(p[4]); for (const k in got) delete got[k]; }
      got[p[3]] = p.slice(5).join('|');
      const have = Object.keys(got).length;
      const d = $('#qd', h.md); if (d) d.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${got[i + 1] != null ? 'on' : ''}"></i>`).join('');
      if (have < n || busy) return `ได้แล้ว <b>${have}/${n}</b> ภาพ`;
      busy = true;
      unpackData(Array.from({ length: n }, (_, i) => got[i + 1]).join(''))
        .then(obj => { h.stop(); h.md.remove(); beep(); onDone(obj); })
        .catch(e => { busy = false; key = null; h.msg('<span class="red">อ่านข้อมูลไม่สำเร็จ: ' + esc(e.message) + '</span> ลองสแกนใหม่'); });
      return 'กำลังอ่านข้อมูล...';
    }
  });
}
// แชร์ไฟล์ผ่านเมนูของมือถือ (บลูทูธ, Quick Share, LINE ฯลฯ) ถ้าไม่ได้ให้ดาวน์โหลดแทน
async function shareFile(name, text, type) {
  if (NATIVE) { NATIVE.shareFile(name, type, await blobB64(new Blob([text], { type }))); return 'shared'; }
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  download(name, text, type); return 'download';
}
const csvLine = r => r.map(v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
const stamp = () => { const d = new Date(); return isoOf(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); };
function pagesURL() { return !NATIVE && location.protocol.startsWith('http') ? location.origin + location.pathname : 'https://krutoutm-ctrl.github.io/school-coop/'; }

// ---------- โหมดเครื่องเก็บเงินมือถือ (เครื่องลูก) ----------
// ใช้ store เดิม: kv 'collector' = ตั้งค่า + รายชื่อสมาชิก, sales = รายการที่รับเงิน (ไม่ต้องเปลี่ยนรุ่นฐานข้อมูล)
let C = null;
let col = { mid: '', kind: 's', amt: '', qty: 1, note: '' };
const COL_HEAD = ['รหัสรายการ', 'วันที่', 'เวลา', 'เลขสมาชิก', 'ชื่อ', 'รายการ', 'จำนวนหุ้น', 'ยอดเงิน', 'หมายเหตุ', 'ผู้รับเงิน', 'เครื่อง', 'เวลาบันทึก'];
async function saveC() { await dbPut('kv', { id: 'collector', value: C }); }
const colMember = id => (C.members || []).find(x => x[0].toLowerCase() === String(id).trim().toLowerCase());
const colLive = () => D.sales.filter(r => !r.del);
const colPending = () => colLive().filter(r => !r.sent).sort((a, b) => b.ts - a.ts);
const colAmount = () => col.kind === 'h' ? (Number(col.qty) || 0) * (C.shareValue || 10) : Number(col.amt || 0) / 100;
function collectorStart() {
  modal(`<h3>${ic('scan')} ใช้มือถือเครื่องนี้เก็บเงิน</h3>
    <p class="muted" style="font-size:14px">มือถือจะสแกนบัตรสมาชิกและบันทึกยอดเงินที่รับไว้ในเครื่อง ทำงานได้แม้ไม่มีอินเทอร์เน็ต เสร็จแล้วส่งรายการเข้าเครื่องแม่ (คอมพิวเตอร์หน้าร้าน) ทางบลูทูธหรือ QR</p>
    <label class="f">ชื่อเครื่องนี้</label><input class="inp" id="dn" placeholder="เช่น มือถือ 1 หรือ มือถือครูสมศรี">
    <label class="f">ชื่อผู้รับเงิน</label><input class="inp" id="by" placeholder="เช่น ด.ญ.มานี">
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok>เริ่มใช้งาน</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    $('[data-ok]', m).onclick = async () => {
      const dn = $('#dn', m).value.trim(), by = $('#by', m).value.trim();
      if (!dn || !by) return toast('กรอกชื่อเครื่องและชื่อผู้รับเงิน');
      C = { dev: Math.random().toString(36).slice(2, 6), devName: dn, by, shareValue: 10, school: '', members: [], membersAt: null, autoScan: true };
      await saveC(); close(); render();
      collectorMembersDialog(true);
    };
  });
}
function renderCollector(root) {
  const t = todayISO(), pend = colPending(), today = colLive().filter(r => isoOf(r.ts) === t);
  const sum = a => a.reduce((s, r) => s + r.amount, 0);
  const mm = col.mid ? colMember(col.mid) : null, amount = colAmount();
  const dark = document.documentElement.dataset.theme === 'dark';
  root.innerHTML = `<div class="colm">
    <div class="colh"><div class="logo">${LOGO}</div><div class="grow"><b>CoopOne เครื่องเก็บเงิน</b><small>${esc(C.devName)} · ผู้รับเงิน ${esc(C.by)}${C.school ? ' · ' + esc(C.school) : ''}</small></div>
      <button class="iconbtn" id="theme" title="${dark ? 'โหมดสว่าง' : 'โหมดมืด'}">${ic(dark ? 'sun' : 'moon')}</button><button class="iconbtn" id="cset" title="ตั้งค่าเครื่องนี้">${ic('settings')}</button></div>
    <div class="colsum"><div><small>รับเงินวันนี้</small><b>${baht(sum(today), 2)}</b><small>${today.length} รายการ</small></div><div><small>รอส่งเข้าเครื่องแม่</small><b>${pend.length} รายการ</b><small>${baht(sum(pend), 2)}</small></div></div>
    ${C.members && C.members.length ? '' : `<div class="alert" style="margin:0 0 12px"><span class="tag a">ยังไม่มีรายชื่อ</span><span>มือถือจะแสดงแค่เลขสมาชิก <a href="#" id="cmem">นำรายชื่อจากเครื่องแม่</a></span></div>`}
    <button class="btn pri block colscan" id="cscan">${ic('scan')} สแกนบัตรสมาชิก</button>
    <div class="card" style="margin-top:12px">
      <div class="row"><input class="mid" id="cmid" placeholder="หรือพิมพ์เลขสมาชิก" value="${esc(col.mid)}" style="flex:1;min-width:0"></div>
      <div class="mfound ${mm ? '' : col.mid ? (C.members.length ? 'bad' : 'none') : 'none'}" style="margin-top:8px">${mm ? `<b>✓ ${esc(mm[1])}${mm[2] ? ` (${esc(mm[2])})` : ''}</b>` : col.mid ? (C.members.length ? '<b class="red">ไม่พบเลขนี้ในรายชื่อบนมือถือ</b><small>เครื่องแม่จะตรวจอีกครั้งตอนนำเข้า</small>' : `<b>เลขสมาชิก ${esc(col.mid)}</b><small>ไม่มีรายชื่อในมือถือ เครื่องแม่จะตรวจตอนนำเข้า</small>`) : '<small>สแกนบัตร หรือพิมพ์เลขสมาชิก</small>'}</div>
      <div class="row" style="margin:12px 0"><button class="pill ${col.kind === 's' ? 'on' : ''}" data-kind="s">ซื้อสินค้า</button><button class="pill ${col.kind === 'h' ? 'on' : ''}" data-kind="h">ซื้อหุ้น</button></div>
      ${col.kind === 's' ? `<div class="amt">฿${money(amount)}</div>
        <div class="kp">${[7, 8, 9, 4, 5, 6, 1, 2, 3, 0].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="00">00</button><button data-k="bk">⌫</button></div>`
      : `<div class="row" style="align-items:center;justify-content:center;gap:14px"><button class="btn" data-q="-1" style="width:56px;height:56px;font-size:24px">−</button><input class="inp" id="cq" inputmode="numeric" value="${col.qty}" style="width:90px;text-align:center;font-size:24px;font-weight:700"><button class="btn" data-q="1" style="width:56px;height:56px;font-size:24px">+</button></div>
        <p class="muted" style="text-align:center">หุ้นละ ${baht(C.shareValue || 10)} · รวม <b style="color:var(--text)">${baht(amount, 2)}</b></p>`}
      <label class="f">หมายเหตุ (ไม่บังคับ)</label><input class="inp" id="cnote" value="${esc(col.note)}">
      <button class="btn pri block" id="csave" style="margin-top:12px;padding:14px;font-size:17px">${ic('check')} รับเงิน ${baht(amount, 2)}</button>
      <label class="row muted" style="font-size:13px;margin-top:10px;gap:6px"><input type="checkbox" id="cauto" ${C.autoScan ? 'checked' : ''}> บันทึกแล้วเปิดกล้องสแกนคนต่อไปทันที</label>
    </div>
    <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><b>รอส่งเข้าเครื่องแม่ (${pend.length})</b><button class="btn out" id="csend" ${pend.length ? '' : 'disabled'}>ส่งเข้าเครื่องแม่</button></div>
      <div class="recent" style="margin-top:8px">${pend.slice(0, 30).map(r => { const m = colMember(r.memberId); return `<div><span class="muted">${thTime(r.ts)}</span><span>${esc(r.memberId)} ${m ? esc(m[1]) : ''}${r.kind === 'h' ? ` <span class="tag b">หุ้น ${r.qty}</span>` : ''}</span><span>${baht(r.amount, r.amount % 1 ? 2 : 0)}</span><a href="#" data-del="${r.id}" class="red" style="font-size:12px">ลบ</a></div>`; }).join('') || '<p class="muted">ไม่มีรายการค้างส่ง</p>'}</div>
      ${pend.length > 30 ? `<p class="muted" style="font-size:13px">และอีก ${pend.length - 30} รายการ</p>` : ''}
      <a href="#" id="cresend" style="font-size:13px">ส่งรายการวันนี้ทั้งหมดอีกครั้ง</a></div>
  </div>`;
  const rr = () => renderCollector(root);
  const setMid = v => { col.mid = v; rr(); };
  $('#cscan').onclick = () => scanMember(id => { setMid(id); toast('สแกนแล้ว ' + id); }, v => { if (C.members.length) { const m = colMember(v); return m ? m[0] : null; } return /^[\w\-./]{1,20}$/.test(v) ? v : null; });
  $('#cmid').onchange = e => setMid(e.target.value.trim());
  $('#cmem') && ($('#cmem').onclick = e => { e.preventDefault(); collectorMembersDialog(); });
  $('#cset').onclick = collectorSettings;
  $$('[data-kind]').forEach(b => b.onclick = () => { col.kind = b.dataset.kind; rr(); });
  $$('[data-k]').forEach(b => b.onclick = () => colKey(b.dataset.k));
  $$('[data-q]').forEach(b => b.onclick = () => { col.qty = Math.max(1, (Number(col.qty) || 0) + Number(b.dataset.q)); rr(); });
  $('#cq') && ($('#cq').onchange = e => { col.qty = Math.max(1, parseInt(e.target.value, 10) || 1); rr(); });
  $('#cnote').oninput = e => col.note = e.target.value;
  $('#cauto').onchange = async e => { C.autoScan = e.target.checked; await saveC(); };
  $('#csave').onclick = collectorSave;
  $('#csend').onclick = () => collectorSend(colPending());
  $('#cresend').onclick = e => { e.preventDefault(); const all = colLive().filter(r => isoOf(r.ts) === t); if (!all.length) return toast('วันนี้ยังไม่มีรายการ'); collectorSend(all); };
  $$('[data-del]').forEach(a => a.onclick = async e => {
    e.preventDefault(); const r = D.sales.find(x => x.id === a.dataset.del);
    if (!(await ask(`ลบรายการ ${r.memberId} ${baht(r.amount, 2)}? (ยังไม่ได้ส่งเข้าเครื่องแม่)`, 'ลบ', true))) return;
    await save('sales', Object.assign({}, r, { del: Date.now() })); rr();
  });
  document.onkeydown = e => {
    if ($('.modal') || col.kind !== 's' || e.target.tagName === 'INPUT') return;
    if (/^\d$/.test(e.key)) colKey(e.key); else if (e.key === 'Backspace') colKey('bk'); else if (e.key === 'Enter') collectorSave();
  };
}
function colKey(k) {
  let b = col.amt ? String(Number(col.amt) / 100) : '';
  if (k === 'bk') b = b.slice(0, -1); else if (b.length < 6) b = (b === '0' ? '' : b) + k;
  col.amt = b ? String(Math.round(Number(b) * 100)) : '';
  renderCollector($('#root'));
}
let colSaving = false;
async function collectorSave() {
  if (colSaving) return; // กันกดซ้ำเร็ว ๆ แล้วบันทึกสองครั้ง
  colSaving = true;
  try { await collectorSaveNow(); } finally { colSaving = false; }
}
async function collectorSaveNow() {
  const mid = col.mid.trim(), amount = colAmount();
  if (!mid) return toast('สแกนบัตรหรือพิมพ์เลขสมาชิกก่อน');
  if (!(amount > 0)) return toast(col.kind === 'h' ? 'กรอกจำนวนหุ้น' : 'กรอกยอดเงินก่อน');
  if (C.members.length && !colMember(mid) && !(await ask(`ไม่พบเลขสมาชิก ${mid} ในรายชื่อบนมือถือ บันทึกต่อหรือไม่?`, 'บันทึกต่อ'))) return;
  const m = colMember(mid);
  const rec = { id: 'm' + C.dev + uid(), ts: Date.now(), memberId: m ? m[0] : mid, kind: col.kind, amount, qty: col.kind === 'h' ? Number(col.qty) : 0, note: col.note.trim(), by: C.by, dev: C.dev, devName: C.devName, sent: null };
  await save('sales', rec);
  toast(`รับเงินแล้ว ${baht(amount, 2)} · ${rec.memberId}${m ? ' ' + m[1] : ''}`);
  col = { mid: '', kind: col.kind, amt: '', qty: 1, note: '' };
  renderCollector($('#root'));
  if (C.autoScan) setTimeout(() => $('#cscan') && $('#cscan').click(), 400);
}
function collectorCSV(list) {
  const rows = [COL_HEAD].concat([...list].sort((a, b) => a.ts - b.ts).map(r => { const m = colMember(r.memberId); return [r.id, isoOf(r.ts), thTime(r.ts), r.memberId, m ? m[1] : '', r.kind === 'h' ? 'ซื้อหุ้น' : 'ซื้อสินค้า', r.kind === 'h' ? r.qty : '', r.amount, r.note || '', r.by, r.devName, r.ts]; }));
  return '﻿' + rows.map(csvLine).join('\r\n') + '\r\n';
}
const collectPack = list => ({ t: 'coop-collect', v: 1, dev: C.dev, devName: C.devName, recs: list.map(r => [r.id, r.ts, r.memberId, r.kind, r.amount, r.qty || 0, r.note || '', r.by]) });
function collectorSend(list) {
  const total = list.reduce((a, r) => a + r.amount, 0), name = `CoopOne-mobile-${C.dev}-${stamp()}.csv`;
  modal(`<h3>ส่งเข้าเครื่องแม่</h3><p class="muted">${list.length} รายการ · ${baht(total, 2)} · ส่งซ้ำได้ เครื่องแม่จะข้ามรายการที่เคยนำเข้าแล้ว</p>
    <div class="grid">
      ${NATIVE ? `<button class="btn pri block" id="sb">${ic('bt')} เชื่อมบลูทูธกับเครื่องแม่</button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">ส่งตรงเข้า CoopOne บนคอมพิวเตอร์ ไม่ต้องจับคู่เครื่องและไม่ต้องใช้ไฟล์ ส่งเสร็จแล้วย้ายไป "ส่งแล้ว" ให้เอง</p>` : ''}
      <button class="btn ${NATIVE ? '' : 'pri'} block" id="sf">${ic('exp')} ส่งไฟล์ทางบลูทูธ / แอปอื่น</button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">เลือก "บลูทูธ" แล้วเลือกคอมพิวเตอร์เครื่องแม่ (ที่เครื่องแม่ต้องกด "รับไฟล์ทางบลูทูธ" ไว้ก่อน) หรือส่งทาง Quick Share, LINE, อีเมลก็ได้</p>
      <button class="btn block" id="sq">${ic('scan')} แสดง QR ให้เครื่องแม่สแกน</button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">ใช้เมื่อส่งไฟล์ไม่ได้ (เช่น iPhone) เครื่องแม่ต้องมีกล้อง</p>
    </div>
    <div class="alert" style="margin-top:14px"><span>เมื่อเครื่องแม่นำเข้าสำเร็จแล้ว กดปุ่มด้านล่างเพื่อย้ายรายการไปที่ "ส่งแล้ว"</span></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x>ปิด</button><button class="btn out" id="done">${ic('check')} เครื่องแม่รับครบแล้ว</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    if (NATIVE) $('#sb', m).onclick = () => { close(); bleHost(list); };
    $('#sf', m).onclick = async () => { const r = await shareFile(name, collectorCSV(list), 'text/csv'); if (r === 'download') toast('บันทึกไฟล์ลงเครื่องแล้ว ส่งไฟล์ ' + name + ' จากแอปไฟล์'); };
    $('#sq', m).onclick = async () => {
      const parts = await qrParts('S', collectPack(list));
      showQRParts('ให้เครื่องแม่สแกน', parts, `ที่เครื่องแม่: ตั้งค่า > เครื่องเก็บเงินมือถือ > สแกน QR จากมือถือ · ${parts.length} ภาพ เปลี่ยนเองอัตโนมัติ เปิดความสว่างหน้าจอให้สูง`);
    };
    $('#done', m).onclick = async () => {
      if (!(await ask(`ยืนยันว่าเครื่องแม่นำเข้า ${list.length} รายการแล้ว?`, 'ยืนยัน'))) return;
      const now = Date.now();
      for (const r of list) if (!r.sent) await save('sales', Object.assign({}, r, { sent: now }));
      close(); toast('ย้ายไปที่ ส่งแล้ว'); render();
    };
  });
}
async function collectorSetMembers(obj) {
  C.members = obj.members; C.membersAt = Date.now();
  if (obj.school) C.school = obj.school; if (obj.shareValue) C.shareValue = obj.shareValue;
  await saveC(); toast(`ได้รายชื่อสมาชิก ${C.members.length.toLocaleString()} คน`); render();
}
function collectorMembersDialog(first) {
  modal(`<h3>นำรายชื่อสมาชิกจากเครื่องแม่</h3>
    <p class="muted" style="font-size:14px">${first ? 'ขั้นตอนนี้ข้ามได้ แต่ถ้ามีรายชื่อ มือถือจะแสดงชื่อและตรวจเลขสมาชิกให้ทันที. ' : ''}มีรายชื่อในเครื่อง ${(C.members || []).length.toLocaleString()} คน${C.membersAt ? ' (อัปเดต ' + new Date(C.membersAt).toLocaleString('th-TH') + ')' : ''}</p>
    <div class="grid"><button class="btn pri block" id="mq">${ic('scan')} สแกน QR รายชื่อจากจอเครื่องแม่</button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">ที่เครื่องแม่: ตั้งค่า > เครื่องเก็บเงินมือถือ > ส่งรายชื่อสมาชิกให้มือถือ</p>
      ${NATIVE ? `<button class="btn block" id="mb">${ic('bt')} รับทางบลูทูธจากเครื่องแม่</button>` : ''}
      <button class="btn block" id="mf">เลือกไฟล์รายชื่อ (Excel/CSV)</button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">ไฟล์ที่เครื่องแม่ส่งมาทางบลูทูธ หรือไฟล์ "ส่งออกสมาชิกและหุ้น" ก็ได้</p></div>
    <input type="file" id="mfi" accept=".xlsx,.csv,text/csv" hidden>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>${first ? 'ข้ามไปก่อน' : 'ปิด'}</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    $('#mq', m).onclick = () => { close(); scanParts('M', 'สแกนรายชื่อจากเครื่องแม่', obj => obj && obj.t === 'coop-members' ? collectorSetMembers(obj) : toast('ข้อมูลไม่ถูกต้อง')); };
    if (NATIVE) $('#mb', m).onclick = () => { close(); bleHost(colPending()); };
    $('#mf', m).onclick = () => $('#mfi', m).click();
    $('#mfi', m).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      let rows; try { rows = await readSheetFile(f); } catch (er) { return toast('อ่านไฟล์ไม่ได้: ' + er.message); }
      const h = rows.shift() || [], ci = colIndex(h, ['เลขสมาชิก', 'รหัสสมาชิก']), cn = colIndex(h, ['ชื่อ']), cc = colIndex(h, ['ชั้น']), cs = colIndex(h, ['สถานะ']);
      if (ci < 0 || cn < 0) return toast('ไม่พบคอลัมน์ "เลขสมาชิก" และ "ชื่อ" ในแถวแรก');
      const list = rows.filter(r => r[ci] && !(cs >= 0 && /ลาออก|จบ/.test(r[cs] || ''))).map(r => [r[ci], r[cn] || '', cc >= 0 ? r[cc] || '' : '']);
      if (!list.length) return toast('ไม่พบรายชื่อในไฟล์');
      close(); collectorSetMembers({ members: list });
    };
  });
}
function collectorSettings() {
  const sent = colLive().filter(r => r.sent);
  modal(`<h3>ตั้งค่าเครื่องเก็บเงิน</h3>
    <label class="f">ชื่อเครื่องนี้</label><input class="inp" id="dn" value="${esc(C.devName)}">
    <label class="f">ชื่อผู้รับเงิน (เปลี่ยนเมื่อเปลี่ยนคน)</label><input class="inp" id="by" value="${esc(C.by)}">
    <label class="f">มูลค่าหุ้นละ (บาท)</label><input class="inp" id="sv" inputmode="decimal" value="${C.shareValue || 10}">
    <div class="row" style="margin-top:14px"><button class="btn" id="mem">รายชื่อสมาชิก (${(C.members || []).length})</button><button class="btn" id="url">${ic('scan')} QR เปิดแอปบนเครื่องอื่น</button></div>
    <p class="muted" style="font-size:13px;margin-top:14px">ส่งแล้ว ${sent.length} รายการ · ${baht(sent.reduce((a, r) => a + r.amount, 0), 2)}</p>
    <div class="row" style="justify-content:space-between;margin-top:8px"><button class="btn dan" id="off">เลิกใช้โหมดเก็บเงิน</button><span><button class="btn" data-x>ยกเลิก</button> <button class="btn pri" data-ok>บันทึก</button></span></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    $('[data-ok]', m).onclick = async () => {
      const dn = $('#dn', m).value.trim(), by = $('#by', m).value.trim(), sv = Number($('#sv', m).value);
      if (!dn || !by) return toast('กรอกชื่อเครื่องและชื่อผู้รับเงิน');
      Object.assign(C, { devName: dn, by, shareValue: sv > 0 ? sv : C.shareValue }); await saveC(); close(); render();
    };
    $('#mem', m).onclick = () => { close(); collectorMembersDialog(); };
    $('#url', m).onclick = () => showQRParts('เปิด CoopOne บนเครื่องอื่น', [pagesURL()], 'สแกนด้วยกล้องมือถือ แล้วกด "เพิ่มไปยังหน้าจอหลัก" เพื่อใช้แบบออฟไลน์');
    $('#off', m).onclick = async () => {
      const p = colPending().length;
      if (!(await ask(p ? `ยังมี ${p} รายการที่ยังไม่ได้ส่งเข้าเครื่องแม่ จะถูกลบทั้งหมด ยืนยันหรือไม่?` : 'เลิกใช้โหมดเก็บเงินและลบข้อมูลในมือถือนี้?', 'ลบและเลิกใช้', true))) return;
      await dbClear('sales'); await tx('kv', 'readwrite', st => st.delete('collector'));
      C = null; D.sales = []; close(); render();
    };
  });
}

// ---------- เครื่องแม่: รับข้อมูลจากมือถือ ----------
function mobileCard() {
  return `<div class="card"><h3>${ic('scan')} เครื่องเก็บเงินมือถือ</h3>
    <p class="muted" style="font-size:13px">ให้นักเรียนหรือครูใช้มือถือสแกนบัตรสมาชิกและรับเงินนอกร้าน (เช่น ขายหน้าห้อง หรือรับซื้อหุ้น) แล้วส่งรายการเข้าเครื่องนี้ทางบลูทูธหรือ QR</p>
    ${navigator.bluetooth ? `<button class="btn pri block" id="mb_ble" style="margin-bottom:8px">${ic('bt')} เชื่อมบลูทูธกับแอปมือถือ</button>` : ''}
    <div class="row"><button class="btn ${navigator.bluetooth ? '' : 'pri'}" id="mb_file">รับไฟล์จากมือถือ</button><button class="btn" id="mb_qr">สแกน QR จากมือถือ</button></div>
    <div class="row" style="margin-top:8px"><button class="btn" id="mb_mem">ส่งรายชื่อสมาชิกให้มือถือ</button><button class="btn" id="mb_url">ตั้งค่ามือถือเครื่องใหม่</button><a href="#" id="mb_help" style="font-size:13px">วิธีรับไฟล์ทางบลูทูธ</a></div>
    <input type="file" id="mb_fi" accept=".csv,text/csv,.txt" hidden></div>`;
}
function bindMobileCard() {
  if (!$('#mb_file')) return;
  if ($('#mb_ble')) $('#mb_ble').onclick = bleConnect;
  $('#mb_file').onclick = () => $('#mb_fi').click();
  $('#mb_fi').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importCollectFile(f); };
  $('#mb_qr').onclick = () => scanParts('S', 'สแกน QR จากมือถือ', obj => obj && obj.t === 'coop-collect' ? importCollect(collectRecs(obj)) : toast('ข้อมูลไม่ถูกต้อง'));
  $('#mb_mem').onclick = memberPackDialog;
  $('#mb_url').onclick = () => showQRParts('ตั้งค่ามือถือเครื่องใหม่', [pagesURL()], '1) สแกน QR นี้ด้วยกล้องมือถือเพื่อเปิด CoopOne 2) กด "เพิ่มไปยังหน้าจอหลัก" 3) ในหน้าแรกเลือก "ใช้มือถือเครื่องนี้เก็บเงิน" 4) ส่งรายชื่อสมาชิกให้มือถือ');
  $('#mb_help').onclick = e => { e.preventDefault(); btHelp(); };
}
function btHelp() {
  modal(`<h3>รับไฟล์จากมือถือทางบลูทูธ (Windows)</h3>
    <ol style="line-height:1.9;padding-left:20px;margin:0">
      <li>จับคู่ (Pair) มือถือกับคอมพิวเตอร์ครั้งแรกครั้งเดียว: Windows ตั้งค่า &gt; Bluetooth และอุปกรณ์ &gt; เพิ่มอุปกรณ์</li>
      <li>ที่คอมพิวเตอร์ กดปุ่ม Windows พิมพ์ <b>fsquirt</b> แล้ว Enter เลือก <b>รับไฟล์ (Receive files)</b> หน้าต่างจะรอรับ</li>
      <li>ที่มือถือ กด <b>ส่งเข้าเครื่องแม่</b> &gt; <b>ส่งไฟล์ทางบลูทูธ</b> &gt; เลือก บลูทูธ &gt; เลือกชื่อคอมพิวเตอร์</li>
      <li>Windows ถามที่เก็บไฟล์ จำโฟลเดอร์ไว้ (ปกติคือ เอกสาร/Documents) กด เสร็จสิ้น</li>
      <li>กลับมาที่ CoopOne กด <b>รับไฟล์จากมือถือ</b> เลือกไฟล์ CoopOne-mobile-....csv ตรวจยอดแล้วกดนำเข้า</li>
      <li>ที่มือถือ กด <b>เครื่องแม่รับครบแล้ว</b></li></ol>
    <p class="muted" style="font-size:13px">iPhone ส่งไฟล์บลูทูธให้ Windows ไม่ได้ ให้ใช้ QR หรือส่งไฟล์ทาง LINE/อีเมลแทน · ส่งไฟล์เดิมซ้ำได้ ระบบไม่นับซ้ำ</p>
    <div class="row" style="justify-content:flex-end"><button class="btn pri" data-x>เข้าใจแล้ว</button></div>`, (m, close) => { $('[data-x]', m).onclick = close; });
}
const collectRecs = obj => obj.recs.map(r => ({ id: r[0], ts: r[1], memberId: r[2], kind: r[3], amount: r[4], qty: r[5], note: r[6], by: r[7], devName: obj.devName }));
const activeMembers = () => D.members.filter(m => m.status === 'active').sort((a, b) => a.id.localeCompare(b.id));
const membersPack = () => ({ t: 'coop-members', school: S.school, shareValue: S.shareValue, members: activeMembers().map(x => [x.id, x.name, x.cls || '']) });
function memberPackDialog() {
  const list = activeMembers();
  modal(`<h3>ส่งรายชื่อสมาชิกให้มือถือ</h3><p class="muted">สมาชิกสถานะปกติ ${list.length.toLocaleString()} คน มือถือจะแสดงชื่อเมื่อสแกนบัตร (ไม่ส่งข้อมูลหุ้นหรือยอดเงิน)</p>
    <div class="grid"><button class="btn pri block" id="pq">${ic('scan')} แสดง QR ให้มือถือสแกน</button><button class="btn block" id="pf">ดาวน์โหลดไฟล์ แล้วส่งทางบลูทูธ</button>
    <p class="muted" style="font-size:13px;margin:-4px 0 0">ส่งไฟล์: คลิกขวาที่ไฟล์ &gt; ส่งไปยัง (Send to) &gt; อุปกรณ์บลูทูธ แล้วที่มือถือเลือก "ตั้งค่า > รายชื่อสมาชิก > เลือกไฟล์รายชื่อ"</p></div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>ปิด</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = close;
    $('#pq', m).onclick = async () => { const parts = await qrParts('M', membersPack()); showQRParts('ให้มือถือสแกนรายชื่อ', parts, `${parts.length} ภาพ เปลี่ยนเองอัตโนมัติ ที่มือถือกด ตั้งค่า > รายชื่อสมาชิก > สแกน QR`); };
    $('#pf', m).onclick = () => download(`CoopOne-members-${todayISO()}.csv`, '﻿' + [['เลขสมาชิก', 'ชื่อ-สกุล', 'ชั้น']].concat(list.map(x => [x.id, x.name, x.cls || ''])).map(csvLine).join('\r\n'), 'text/csv');
  });
}
async function importCollectFile(file) {
  const rows = parseCSV((await file.text()).replace(/^﻿/, ''));
  const h = rows.shift() || [];
  const ix = k => h.indexOf(k);
  if (ix('รหัสรายการ') < 0 || ix('เวลาบันทึก') < 0) return toast('ไม่ใช่ไฟล์จากเครื่องเก็บเงินมือถือ (CoopOne-mobile-....csv)');
  importCollect(rows.map(r => ({ id: r[ix('รหัสรายการ')], ts: Number(r[ix('เวลาบันทึก')]), memberId: r[ix('เลขสมาชิก')], kind: r[ix('รายการ')] === 'ซื้อหุ้น' ? 'h' : 's', amount: numCell(r[ix('ยอดเงิน')]), qty: parseInt(r[ix('จำนวนหุ้น')], 10) || 0, note: r[ix('หมายเหตุ')] || '', by: r[ix('ผู้รับเงิน')] || '', devName: r[ix('เครื่อง')] || 'มือถือ' })));
}
// after(ids): รหัสรายการที่เครื่องแม่มีแล้ว (นำเข้าใหม่หรือเคยนำเข้า) หรือ null ถ้ายกเลิก
function importCollect(recs, after) {
  const known = [];
  const have = new Set(D.sales.map(s => s.id).concat(D.shares.map(s => s.id)));
  const sales = [], shares = [], bad = []; let dup = 0;
  recs.forEach((r, i) => {
    if (!r.id || !/^m/.test(r.id)) return bad.push([i + 1, 'รหัสรายการไม่ถูกต้อง']);
    if (have.has(r.id)) { dup++; known.push(r.id); return; }
    have.add(r.id);
    const m = memberById(String(r.memberId || '').trim()) || D.members.find(x => x.id.toLowerCase() === String(r.memberId || '').trim().toLowerCase());
    if (!m) return bad.push([i + 1, `ไม่พบเลขสมาชิก ${r.memberId} (${baht(r.amount, 2)}) เพิ่มสมาชิกก่อนแล้วนำเข้าไฟล์เดิมซ้ำได้`]);
    if (!(r.ts > 0)) return bad.push([i + 1, 'วันเวลาไม่ถูกต้อง']);
    const who = `${r.by || 'ไม่ระบุ'} (มือถือ ${r.devName})`;
    if (r.kind === 'h') {
      if (!(r.qty > 0)) return bad.push([i + 1, 'จำนวนหุ้นไม่ถูกต้อง']);
      shares.push({ id: r.id, memberId: m.id, date: isoOf(r.ts), kind: 'buy', qty: r.qty, amount: r.qty * S.shareValue, by: who, ts: r.ts, mobile: r.devName, note: r.note });
    } else {
      if (!(r.amount > 0)) return bad.push([i + 1, 'ยอดเงินไม่ถูกต้อง']);
      sales.push({ id: r.id, ts: r.ts, amount: Math.round(r.amount * 100) / 100, memberId: m.id, cat: null, note: r.note || '', by: 'mobile', byName: who, voided: false, mobile: r.devName });
    }
  });
  const sum = a => a.reduce((t, x) => t + x.amount, 0);
  const days = [...new Set(sales.concat(shares).map(x => isoOf(x.ts)))].sort();
  modal(`<h3>นำเข้ารายการจากมือถือ</h3>
    ${days.length ? `<p class="muted" style="margin-top:-4px">วันที่ ${days.map(d => thDate(d)).join(', ')}</p>` : ''}
    <div class="kv"><span>ยอดซื้อสินค้า</span><b class="gt">${sales.length.toLocaleString()} รายการ · ${baht(sum(sales), 2)}</b></div>
    <div class="kv"><span>ซื้อหุ้น</span><b class="gt">${shares.length.toLocaleString()} รายการ · ${shares.reduce((a, s) => a + s.qty, 0)} หุ้น · ${baht(sum(shares), 2)}</b></div>
    <div class="kv"><span><b>รวมเงินที่ผู้เก็บเงินต้องส่ง</b></span><b>${baht(sum(sales) + sum(shares), 2)}</b></div>
    <div class="kv"><span class="muted">เคยนำเข้าแล้ว (ข้าม)</span><b>${dup}</b></div>
    <div class="kv"><span class="muted">มีปัญหา (ข้าม)</span><b class="${bad.length ? 'red' : ''}">${bad.length}</b></div>
    ${bad.length ? `<div class="muted" style="font-size:13px;max-height:140px;overflow:auto">${bad.slice(0, 30).map(b => `รายการ ${b[0]}: ${esc(b[1])}`).join('<br>')}</div>` : ''}
    <p class="muted" style="font-size:13px">ยอดจากมือถือไม่นับรวมในเงินลิ้นชักตอนปิดยอด ให้รับเงินสดจากผู้เก็บเงินแยกต่างหาก</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x>ยกเลิก</button><button class="btn pri" data-ok ${sales.length + shares.length ? '' : 'disabled'}>นำเข้า ${(sales.length + shares.length).toLocaleString()} รายการ</button></div>`, (m, close) => {
    const cancel = () => after && after(sales.length + shares.length ? null : known);
    $('[data-x]', m).onclick = () => { close(); cancel(); };
    m.addEventListener('click', e => { if (e.target === m) cancel(); });
    $('[data-ok]', m).onclick = async () => {
      close();
      for (const s of sales) await dbPut('sales', s);
      for (const s of shares) await dbPut('shares', s);
      D.sales.push(...sales); D.shares.push(...shares); markDirty();
      toast(`นำเข้าจากมือถือแล้ว ${sales.length + shares.length} รายการ ${baht(sum(sales) + sum(shares), 2)}`); render();
      after && after(known.concat(sales.map(x => x.id), shares.map(x => x.id)));
    };
  });
}

// ---------- บลูทูธตรง (BLE): มือถือเป็นอุปกรณ์ (แอป Android) เครื่องแม่เชื่อมเข้าไปอ่านผ่าน Web Bluetooth ----------
// โปรโตคอล (ฝั่งมือถืออยู่ที่ android/src/.../LinkProtocol.java)
//   CMD เขียน: 'A'+รหัส 6 หลัก | 'O'+u32 ตำแหน่งอ่าน | 'P'+u32 ตำแหน่ง+ข้อมูล | 'E'+u32 ความยาว+u32 crc32
//   STATUS อ่าน: u8 รุ่น, u8 ผ่านรหัสแล้ว, u32 ความยาวข้อมูล, u32 crc32, u8 รับข้อมูลล่าสุดถูกต้อง
//   DATA อ่าน: ข้อมูลไม่เกิน 480 ไบต์จากตำแหน่งที่ตั้งไว้
const BLE = { service: 'c0091e00-5c0a-4d1b-9a53-0c00b0e00001', cmd: 'c0091e00-5c0a-4d1b-9a53-0c00b0e00002', status: 'c0091e00-5c0a-4d1b-9a53-0c00b0e00003', data: 'c0091e00-5c0a-4d1b-9a53-0c00b0e00004' };
const BLE_WRITE = 160;
const u32 = (...ns) => { const b = new Uint8Array(ns.length * 4), v = new DataView(b.buffer); ns.forEach((n, i) => v.setUint32(i * 4, n)); return b; };
const cat = (...as) => { const b = new Uint8Array(as.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of as) { b.set(a, o); o += a.length; } return b; };
const ascii = t => new TextEncoder().encode(t);

class BleLink {
  static async open(device, code) {
    const l = new BleLink(); l.device = device;
    const srv = await (await device.gatt.connect()).getPrimaryService(BLE.service);
    l.cmd = await srv.getCharacteristic(BLE.cmd); l.st = await srv.getCharacteristic(BLE.status); l.data = await srv.getCharacteristic(BLE.data);
    await l.write(cat(ascii('A'), ascii(code)));
    if (!(await l.status()).ok) throw Object.assign(new Error('รหัสไม่ถูกต้อง ดูรหัส 6 หลักบนจอมือถืออีกครั้ง'), { code: 'auth' });
    return l;
  }
  write(b) { return this.cmd.writeValueWithResponse(b); }
  async status() { const v = await this.st.readValue(); return { ver: v.getUint8(0), ok: v.getUint8(1) === 1, len: v.getUint32(2), crc: v.getUint32(6), got: v.getUint8(10) === 1 }; }
  async pull(onProg) {
    const { len, crc } = await this.status(), out = new Uint8Array(len);
    for (let o = 0; o < len;) {
      await this.write(cat(ascii('O'), u32(o)));
      const v = await this.data.readValue();
      if (!v.byteLength) throw new Error('ข้อมูลขาดหาย');
      out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), o); o += v.byteLength; onProg && onProg(o / len);
    }
    if (crc32(out) !== crc) throw new Error('ข้อมูลไม่ครบ ลองเชื่อมใหม่');
    return unpackData(new TextDecoder().decode(out));
  }
  async push(obj, onProg) {
    const b = ascii(await packData(obj));
    for (let o = 0; o < b.length; o += BLE_WRITE) { await this.write(cat(ascii('P'), u32(o), b.subarray(o, o + BLE_WRITE))); onProg && onProg(Math.min(1, (o + BLE_WRITE) / b.length)); }
    await this.write(cat(ascii('E'), u32(b.length, crc32(b))));
    if (!(await this.status()).got) throw new Error('มือถือรับข้อมูลไม่ครบ');
  }
  close() { try { this.device.gatt.disconnect(); } catch { } }
}

// เครื่องแม่: ใส่รหัสจากมือถือ เลือกเครื่อง ดึงรายการ แล้วตอบกลับว่ารับรายการใดแล้ว
function bleConnect() {
  let link = null, busy = false, closed = false;
  const stop = () => { closed = true; link && link.close(); };
  const md = modal(`<h3>${ic('bt')} เชื่อมบลูทูธกับแอปมือถือ</h3>
    <p class="muted" style="font-size:14px">ที่แอป CoopOne บนมือถือ กด <b>ส่งเข้าเครื่องแม่ &gt; เชื่อมบลูทูธกับเครื่องแม่</b> แล้วใส่รหัส 6 หลักที่ขึ้นบนจอมือถือ</p>
    <label class="f">รหัสบนจอมือถือ</label><input class="inp" id="bc" inputmode="numeric" maxlength="6" autocomplete="off" style="font-size:26px;letter-spacing:8px;text-align:center;font-weight:700">
    <label class="row" style="font-size:14px;margin-top:12px;gap:8px"><input type="checkbox" id="bm" ${D.members.length ? 'checked' : 'disabled'}> ส่งรายชื่อสมาชิกล่าสุดให้มือถือด้วย</label>
    <p id="bs" style="min-height:24px;font-size:14px"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x>ปิด</button><button class="btn pri" data-ok>เลือกมือถือและเชื่อมต่อ</button></div>`, (m, close) => {
    $('[data-x]', m).onclick = () => { stop(); close(); };
    m.addEventListener('click', e => { if (e.target === m) stop(); });
    const say = (t, red) => { const e = $('#bs', m); e.textContent = t; e.className = red ? 'red' : 'muted'; };
    const pct = t => p => say(`${t} ${Math.round(p * 100)}%`);
    $('[data-ok]', m).onclick = async () => {
      const code = $('#bc', m).value.trim();
      if (busy) return;
      if (!/^\d{6}$/.test(code)) return say('ใส่รหัส 6 หลักที่ขึ้นบนจอมือถือ', true);
      busy = true; $('[data-ok]', m).disabled = true;
      try {
        say('เลือกมือถือในหน้าต่างที่ขึ้นมา แล้วกด จับคู่/Pair');
        const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [BLE.service] }] });
        say('กำลังเชื่อมต่อ...');
        link = await BleLink.open(device, code);
        if (closed) return link.close();
        const obj = await link.pull(pct('กำลังรับรายการ'));
        if (!obj || obj.t !== 'coop-collect') throw new Error('ข้อมูลจากมือถือไม่ถูกต้อง');
        if ($('#bm', m).checked) await link.push(membersPack(), pct('กำลังส่งรายชื่อสมาชิก'));
        if (closed) return;
        close();
        if (!obj.recs.length) { link.close(); return toast($('#bm', m).checked ? 'ส่งรายชื่อให้มือถือแล้ว ไม่มีรายการรอนำเข้า' : 'มือถือไม่มีรายการรอส่ง'); }
        importCollect(collectRecs(obj), async ids => {
          try { if (ids && ids.length) await link.push({ t: 'coop-ack', ids }); }
          catch { modal('<h3>นำเข้าแล้ว แต่แจ้งมือถือไม่สำเร็จ</h3><p>รายการอยู่ในเครื่องนี้ครบแล้ว ที่มือถือให้เชื่อมใหม่อีกครั้ง หรือกด <b>เครื่องแม่รับครบแล้ว</b> ในหน้าส่ง ระบบจะไม่นับซ้ำ</p><div class="row" style="justify-content:flex-end"><button class="btn pri" data-x>ตกลง</button></div>', (x, c) => { $('[data-x]', x).onclick = c; }); }
          link.close();
        });
      } catch (e) {
        link && link.close(); link = null;
        if (closed) return;
        say(e && e.name === 'NotFoundError' ? 'ยังไม่ได้เลือกมือถือ ถ้าไม่เห็นชื่อมือถือ ให้เปิดบลูทูธที่คอมพิวเตอร์ และเปิดหน้าเชื่อมบลูทูธบนมือถือค้างไว้' : e && e.code === 'auth' ? e.message : 'เชื่อมต่อไม่สำเร็จ: ' + (e && e.message || e) + ' ลองใหม่อีกครั้ง หรือใช้การส่งไฟล์/QR แทน', true);
      } finally { busy = false; const b = $('[data-ok]', m); if (b) b.disabled = false; }
    };
    setTimeout(() => $('#bc', m).focus(), 50);
  });
  return md;
}

// มือถือ (แอป Android): เปิดรอให้เครื่องแม่เชื่อมเข้ามา
let bleSay = () => { };
window.coopBle = async (ev, val) => {
  if (ev === 'code') { const e = $('#bcode'); if (e) e.textContent = val; }
  else if (ev === 'state') bleSay({ on: 'รอเครื่องแม่เชื่อมต่อ...', link: 'เชื่อมต่อแล้ว รอใส่รหัสที่เครื่องแม่', auth: 'เชื่อมต่อแล้ว กำลังส่งข้อมูล อย่าปิดหน้านี้', off: 'หลุดการเชื่อมต่อ รอเครื่องแม่เชื่อมใหม่...', retry: 'ใส่รหัสผิดหลายครั้ง เปลี่ยนรหัสใหม่แล้ว' }[val] || val);
  else if (ev === 'error') bleSay(val, true);
  else if (ev === 'data') {
    if (!C) return;
    try {
      const o = await unpackData(val);
      if (o.t === 'coop-members' && Array.isArray(o.members)) { C.members = o.members; C.membersAt = Date.now(); if (o.school) C.school = o.school; if (o.shareValue) C.shareValue = o.shareValue; await saveC(); toast(`ได้รายชื่อสมาชิก ${o.members.length.toLocaleString()} คน`); render(); }
      else if (o.t === 'coop-ack' && Array.isArray(o.ids)) {
        const ids = new Set(o.ids), now = Date.now(); let n = 0;
        for (const r of colPending()) if (ids.has(r.id)) { await save('sales', Object.assign({}, r, { sent: now })); n++; }
        const left = colPending().length;
        bleSay(`เครื่องแม่รับแล้ว ${n} รายการ${left ? ` เหลือรอส่ง ${left} รายการ` : ' ครบทุกรายการ'}`); beep(); render();
      }
    } catch (e) { bleSay('อ่านข้อมูลจากเครื่องแม่ไม่ได้: ' + e.message, true); }
  }
};
async function bleHost(list) {
  const payload = await packData(collectPack(list));
  modal(`<h3>${ic('bt')} เชื่อมบลูทูธกับเครื่องแม่</h3>
    <p class="muted" style="font-size:14px">ที่คอมพิวเตอร์: <b>ตั้งค่า &gt; เครื่องเก็บเงินมือถือ &gt; เชื่อมบลูทูธกับแอปมือถือ</b> แล้วใส่รหัสนี้</p>
    <div id="bcode" style="font-size:44px;font-weight:700;letter-spacing:8px;text-align:center;color:var(--green-d);padding:10px 0">······</div>
    <p style="text-align:center">รอส่ง <b>${list.length} รายการ</b> · ${baht(list.reduce((a, r) => a + r.amount, 0), 2)}</p>
    <p id="bst" class="muted" style="text-align:center;min-height:24px">กำลังเปิดบลูทูธ...</p>
    <button class="btn block" data-x>ปิดการเชื่อมต่อ</button>`, (m, close) => {
    bleSay = (t, red) => { const e = $('#bst', m); e.textContent = t; e.className = red ? 'red' : 'muted'; };
    const stop = () => { NATIVE.bleStop(); bleSay = () => { }; };
    $('[data-x]', m).onclick = () => { stop(); close(); };
    m.addEventListener('click', e => { if (e.target === m) stop(); });
  });
  NATIVE.bleStart(payload);
}
// ปุ่มย้อนกลับของ Android: ปิดหน้าต่างบนสุด หรือกลับหน้าแรก; คืน false = ให้แอปย่อลง
window.coopBack = () => {
  const ms = document.querySelectorAll('.modal'), m = ms[ms.length - 1];
  if (m) { const x = $('[data-x]', m); x ? x.click() : m.remove(); return true; }
  if (!C && me && route() !== (isTeacher() ? 'dash' : 'pos')) { go(''); return true; }
  return false;
};

const PAGES = {
  dash: renderDash, pos: renderPOS, exp: renderExp, members: renderMembers, settings: renderSettings,
  dividend: renderDividend, reports: renderReports
};
window.addEventListener('hashchange', () => { document.onkeydown = null; render(); });
window.addEventListener('online', render); window.addEventListener('offline', render);
function bootMsg(title, detail) {
  const root = document.getElementById('root');
  if (root && !me && !D.users.length) root.innerHTML = `<div class="login"><div class="card"><div class="brand"><div class="logo">${LOGO}</div><div><b>CoopOne</b><small>${title}</small></div></div><p class="muted" style="font-size:14px">${detail}</p><button class="btn pri block" onclick="location.reload()">ลองอีกครั้ง</button></div></div>`;
}
(async () => {
  const slow = setTimeout(() => dbBlocked || bootMsg('เปิดฐานข้อมูลนานผิดปกติ', 'ถ้ามีหน้าต่าง CoopOne อื่นเปิดอยู่ ให้ปิดก่อน แล้วกดลองอีกครั้ง'), 8000);
  try {
  idb = await openDB();
  clearTimeout(slow);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  await loadAll(); await loadClosing();
  setInterval(autoSnapshot, 60e3); window.addEventListener('pagehide', () => autoSnapshot(true));
  const sid = sessionStorage.getItem('me'); if (sid) me = D.users.find(u => u.id === sid && u.active) || null;
  render();
  } catch (e) {
    clearTimeout(slow);
    bootMsg('เปิดโปรแกรมไม่สำเร็จ', 'สาเหตุ: ' + String(e && e.message || e).replace(/[<>&]/g, '') + '<br>ลองปิดหน้าต่าง CoopOne อื่นทั้งหมดแล้วเปิดใหม่ ข้อมูลยังอยู่ในเครื่อง');
    console.error(e);
  }
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
})();
