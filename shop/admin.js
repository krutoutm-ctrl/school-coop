// ===== หลังร้าน ครูไทยใจฟู =====
// คุยกับระบบหลังบ้าน (gas/Code.gs) ผ่าน SHOP.api ถ้ายังไม่ได้ตั้งค่า จะใช้ข้อมูลสมมติในเบราว์เซอร์ (โหมดตัวอย่าง)
{
const S = window.SHOP || {}, P = window.PRODUCTS || [];
const API = S.api || S.payApi || S.chatApi || S.orderWebhook || '';
const DEMO = !API;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = n => { n = Number(n) || 0; const f = n % 1 ? 2 : 0; return n.toLocaleString('th-TH', { minimumFractionDigits: f, maximumFractionDigits: f }); };
const STATUSES = ['รอชำระเงิน', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์', 'ตรวจสอบยอด', 'ชำระไม่สำเร็จ', 'ยกเลิก', 'คืนเงินแล้ว'];
const pillCls = s => ({ 'รอชำระเงิน': 'wait', 'ตรวจสอบยอด': 'wait', 'รอรับไฟล์': 'wait', 'ชำระแล้ว': 'paid', 'ส่งไฟล์แล้ว': 'done', 'ชำระไม่สำเร็จ': 'bad', 'ยกเลิก': 'bad', 'คืนเงินแล้ว': 'bad' }[s] || '');
const pill = s => `<span class="pill ${pillCls(s)}">${esc(s)}</span>`;
let token = '';
try { token = sessionStorage.getItem('kjf-admin') || ''; } catch {}

// ---------- เชื่อมต่อ ----------
async function call(op, data = {}) {
  if (DEMO) return mock(op, data);
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'admin', op, token, ...data }) });
  const j = await r.json();
  if (j.auth === false) { setToken(''); showLogin(j.error); throw new Error(j.error); }
  if (!j.ok) throw new Error(j.error || 'เกิดข้อผิดพลาด');
  return j;
}
function setToken(t) { token = t; try { t ? sessionStorage.setItem('kjf-admin', t) : sessionStorage.removeItem('kjf-admin'); } catch {} }
let tt;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
async function run(btn, fn) {
  const label = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'กำลังทำงาน...'; }
  try { return await fn(); } catch (e) { toast(e.message); } finally { if (btn) { btn.disabled = false; btn.textContent = label; } }
}

// ---------- เข้าสู่ระบบ ----------
function showLogin(err = '') { $('shell').hidden = true; $('login').hidden = false; $('loginErr').textContent = err || ''; $('pw').value = ''; $('pw').focus(); }
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('loginBtn'); btn.disabled = true; $('loginErr').textContent = '';
  try {
    const r = DEMO ? await mock('login') : await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'admin', op: 'login', password: $('pw').value }) })).json();
    if (!r.ok) throw new Error(r.error);
    setToken(r.token); $('pw').value = ''; start();
  } catch (err) { $('loginErr').textContent = err.message || 'เข้าสู่ระบบไม่สำเร็จ'; }
  btn.disabled = false;
};
$('logout').onclick = async () => { try { await call('logout'); } catch {} setToken(''); stopTimers(); showLogin(); };

// ---------- มุมมอง ----------
const VIEWS = ['dash', 'orders', 'chats', 'files', 'system'];
let view = '', chatTimer = null, badgeTimer = null;
function stopTimers() { clearInterval(chatTimer); clearInterval(badgeTimer); }
function start() {
  $('login').hidden = true; $('shell').hidden = false;
  route();
  refreshBadges(); clearInterval(badgeTimer); badgeTimer = setInterval(refreshBadges, 60000);
}
function route() {
  const h = location.hash.slice(1), v = VIEWS.includes(h) ? h : 'dash';
  view = v;
  VIEWS.forEach(x => { $('v-' + x).hidden = x !== v; });
  document.querySelectorAll('.tabs a').forEach(a => a.dataset.v === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  clearInterval(chatTimer);
  ({ dash: loadDash, orders: loadOrders, chats: loadChats, files: loadFiles, system: loadSystem })[v]();
  if (v === 'chats') chatTimer = setInterval(() => loadChats(true), 10000);
}
addEventListener('hashchange', () => { if (!$('shell').hidden) route(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-reload]')) route();
  const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close();
  if (e.target.tagName === 'DIALOG') e.target.close();
});
async function refreshBadges() {
  try {
    const d = await call('dashboard');
    const set = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
    set('bTodo', d.todo); set('bChat', d.unread);
  } catch {}
}

// ---------- ภาพรวม ----------
async function loadDash() {
  const d = await call('dashboard').catch(e => (toast(e.message), null)); if (!d) return;
  $('kpis').innerHTML = [
    ['ยอดขายวันนี้', '฿' + baht(d.today), 'รวมที่ชำระแล้ว'],
    ['ยอดขายเดือนนี้', '฿' + baht(d.month), d.paidCount + ' คำสั่งซื้อที่ชำระทั้งหมด'],
    ['งานที่ต้องทำ', d.todo, 'รอชำระ รอส่งไฟล์ รอตรวจยอด', d.todo ? 'orders' : ''],
    ['แชทยังไม่อ่าน', d.unread, 'ห้องที่ลูกค้ารอคำตอบ', d.unread ? 'chats' : ''],
  ].map(([l, v, s, link]) => link ? `<a class="kpi hot" href="#${link}"><span>${l}</span><b>${esc(v)}</b><small>${s}</small></a>` : `<div class="kpi"><span>${l}</span><b>${esc(v)}</b><small>${s}</small></div>`).join('');
  const max = Math.max(1, ...d.days.map(x => x.v)), last = d.days.length - 1;
  $('chart').innerHTML = d.days.map((x, i) => `<div class="${i === last ? 'today' : ''}" title="${esc(x.d)} ฿${baht(x.v)}"><em>${x.v ? baht(x.v) : ''}</em><i style="height:${(x.v / max) * 82}%"></i><small>${esc(x.d.slice(8))}</small></div>`).join('');
  const cmax = Math.max(1, ...Object.values(d.count));
  $('statusBars').innerHTML = STATUSES.filter(s => d.count[s]).map(s => `<div class="sbar"><span>${esc(s)}</span><div><i style="width:${d.count[s] / cmax * 100}%"></i></div><b>${d.count[s]}</b></div>`).join('') || '<p class="hint">ยังไม่มีคำสั่งซื้อ</p>';
  $('top').innerHTML = d.top.map(t => `<li>${esc(t.name)}<span>${t.n} ครั้ง</span></li>`).join('') || '<li class="hint">ยังไม่มียอดขาย</li>';
}

// ---------- คำสั่งซื้อ ----------
let oStatus = '', oq = '', oTimer;
$('ofilter').innerHTML = [['', 'ทั้งหมด'], ...STATUSES.map(s => [s, s])].map(([v, l]) => `<button type="button" data-st="${esc(v)}" aria-pressed="${v === ''}">${esc(l)}</button>`).join('');
$('ofilter').onclick = e => { const b = e.target.closest('[data-st]'); if (!b) return; oStatus = b.dataset.st; $('ofilter').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadOrders(); };
$('oq').oninput = e => { oq = e.target.value; clearTimeout(oTimer); oTimer = setTimeout(loadOrders, 350); };
async function loadOrders() {
  const r = await call('orders', { q: oq, status: oStatus }).catch(e => (toast(e.message), null)); if (!r) return;
  $('ocount').textContent = r.total + ' รายการ' + (r.total > r.orders.length ? ` (แสดง ${r.orders.length} รายการล่าสุด)` : '');
  const H = ['เลขคำสั่งซื้อ', 'เวลา', 'ลูกค้า', 'รายการ', 'ยอด', 'ชำระ', 'สถานะ'];
  $('otbl').tBodies[0].innerHTML = r.orders.map(o => `<tr data-no="${esc(o['เลขคำสั่งซื้อ'])}" tabindex="0"><td data-l="${H[0]}"><b>${esc(o['เลขคำสั่งซื้อ'])}</b></td><td data-l="${H[1]}">${esc(o['เวลา'])}</td><td data-l="${H[2]}">${esc(o['ชื่อ'])}${o['โรงเรียน'] ? `<br><small class="hint">${esc(o['โรงเรียน'])}</small>` : ''}</td><td data-l="${H[3]}" class="it">${esc(o['รายการ'])}</td><td data-l="${H[4]}" class="num">฿${baht(o['ยอดชำระ'])}</td><td data-l="${H[5]}">${esc(o['วิธีชำระ'])}</td><td data-l="${H[6]}">${pill(o['สถานะ'])}</td></tr>`).join('') || `<tr><td colspan="7" class="hint">ไม่พบคำสั่งซื้อ</td></tr>`;
}
$('otbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-no]'); if (tr) openOrder(tr.dataset.no); });
$('otbl').addEventListener('keydown', e => { const tr = e.target.closest('tr[data-no]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openOrder(tr.dataset.no); } });
function lineText(o, files) {
  return [`สวัสดีค่ะ คุณ${o['ชื่อ']}`, `${S.name || 'ร้าน'} ได้รับชำระคำสั่งซื้อ ${o['เลขคำสั่งซื้อ']} แล้ว ขอบคุณค่ะ`, ...files.map(f => `- ${f.name}: ${f.link || 'ร้านจะติดต่อเพื่อติดตั้ง/เริ่มงาน'}`)].join('\n');
}
async function openOrder(no) {
  const r = await call('order', { no }).catch(e => (toast(e.message), null)); if (!r) return;
  const o = r.order, f = r.files || [];
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  $('odTitle').textContent = 'คำสั่งซื้อ ' + o['เลขคำสั่งซื้อ'];
  $('odBody').innerHTML = `<div class="odb">
    <div>${pill(o['สถานะ'])}</div>
    <dl class="oddl">${row('เวลา', o['เวลา'])}${row('ลูกค้า', o['ชื่อ'])}${row('โรงเรียน', o['โรงเรียน'])}${row('อีเมล', o['อีเมล'])}${row('LINE', o['LINE'])}${row('โทร', o['โทร'])}${row('รายการ', o['รายการ'])}${o['ส่วนลด'] ? row('ส่วนลด', '฿' + baht(o['ส่วนลด'])) : ''}${row('ยอดชำระ', '฿' + baht(o['ยอดชำระ']))}${row('วิธีชำระ', o['วิธีชำระ'])}${row('รหัสรายการธนาคาร', o['รหัสรายการ Omise'])}${row('หมายเหตุลูกค้า', o['หมายเหตุ'])}${row('ส่งไฟล์เมื่อ', o['ส่งไฟล์เมื่อ'])}${row('อัปเดตล่าสุด', o['อัปเดตล่าสุด'])}</dl>
    <div class="flinks"><b>ไฟล์ของคำสั่งซื้อนี้</b>${f.map(x => `<span>${esc(x.name)}: ${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">เปิดลิงก์</a>` : x.cat === 'material' ? '<b style="color:var(--heart-d)">ยังไม่มีลิงก์ ใส่ที่เมนูไฟล์สินค้า</b>' : 'ไม่ต้องมีไฟล์ (ติดตั้ง/บริการ)'}</span>`).join('')}</div>
    <form class="odf" id="odf">
      <label>เปลี่ยนสถานะ<select id="odSt">${STATUSES.map(s => `<option ${s === o['สถานะ'] ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>หมายเหตุร้าน<textarea id="odNote" rows="2" placeholder="เช่น ตรวจสลิปแล้ว ธ.กสิกร 14:20">${esc(o['หมายเหตุร้าน'])}</textarea></label>
      <label class="chk"><input type="checkbox" id="odDel" checked> ส่งลิงก์ไฟล์ทางอีเมลทันทีเมื่อเปลี่ยนเป็น “ชำระแล้ว”</label>
      <div class="btns"><button class="primary" type="submit" id="odSave">บันทึก</button>
      <button type="button" class="outline" id="odSend">ส่งไฟล์ทางอีเมลอีกครั้ง</button>
      ${o['รหัสรายการ Omise'] ? '<button type="button" class="outline" id="odVerify">ตรวจยอดกับธนาคาร</button>' : ''}
      <button type="button" class="outline" id="odLine">คัดลอกข้อความส่ง LINE</button></div>
    </form>
    <div class="res" id="odRes" hidden></div></div>`;
  const res = m => { $('odRes').hidden = false; $('odRes').textContent = m; };
  $('odf').onsubmit = e => { e.preventDefault(); run($('odSave'), async () => {
    const r2 = await call('setStatus', { no, status: $('odSt').value, shopNote: $('odNote').value, deliver: $('odDel').checked });
    const d = r2.delivered; res('บันทึกแล้ว' + (d ? (d.sent ? ' · ส่งอีเมลให้ลูกค้าแล้ว' : ' · ยังไม่ได้ส่งไฟล์: ' + d.reason) : ''));
    loadOrders(); refreshBadges();
  }); };
  $('odSend').onclick = () => run($('odSend'), async () => { const r2 = await call('deliver', { no }); res(r2.result.sent ? 'ส่งอีเมลให้ลูกค้าแล้ว' : 'ยังไม่ได้ส่ง: ' + r2.result.reason); loadOrders(); });
  if ($('odVerify')) $('odVerify').onclick = () => run($('odVerify'), async () => { const r2 = await call('verify', { no }); res('สถานะที่ธนาคาร: ' + r2.result.status + ' · สถานะคำสั่งซื้อ: ' + r2.result.orderStatus); loadOrders(); });
  $('odLine').onclick = async () => { try { await navigator.clipboard.writeText(lineText(o, f)); toast('คัดลอกข้อความแล้ว'); } catch { res(lineText(o, f)); } };
  if (!$('od').open) $('od').showModal();
}

// ---------- แชท ----------
let curRoom = '';
async function loadChats(quiet) {
  const r = await call('chats').catch(e => (quiet || toast(e.message), null)); if (!r) return;
  $('rooms').innerHTML = r.rooms.map(x => `<button type="button" class="room" data-room="${esc(x.room)}" aria-current="${x.room === curRoom}"><header><b>${esc(x.name || 'ลูกค้า ' + x.room.slice(-4))}</b><small>${esc(String(x.at).slice(5))}</small></header><p>${x.from === 'ร้าน' ? 'คุณ: ' : ''}${esc(x.last)}</p>${x.unread ? `<span><i>${x.unread}</i></span>` : ''}</button>`).join('') || '<div class="blank"><p>ยังไม่มีแชท</p></div>';
  if (curRoom) loadThread(curRoom, true);
}
$('rooms').onclick = e => { const b = e.target.closest('[data-room]'); if (b) { curRoom = b.dataset.room; loadThread(curRoom); document.querySelector('.inbox').classList.add('open'); } };
async function loadThread(room, quiet) {
  const r = await call('thread', { room }).catch(e => (quiet || toast(e.message), null)); if (!r) return;
  const first = r.messages.find(m => m.from === 'ลูกค้า') || {};
  const keep = $('replyIn') ? $('replyIn').value : '';
  $('thread').innerHTML = `<div class="thead2"><button type="button" class="ghost back2" id="backRooms">‹ กลับ</button><div><b>${esc(first.name || 'ลูกค้า')}</b><small>ห้อง ${esc(room)}${first.contact ? ' · ' + esc(first.contact) : ''}</small></div></div>
    <div class="tmsgs" id="tmsgs">${r.messages.map(m => `<div class="msg ${m.from === 'ร้าน' ? 'me' : 'bot'}"><p>${esc(m.text).replace(/\n/g, '<br>')}</p><time>${esc(m.at)}</time></div>`).join('')}</div>
    <form class="reply" id="replyForm"><label class="sr" for="replyIn">ข้อความตอบลูกค้า</label><textarea id="replyIn" rows="1" placeholder="พิมพ์ตอบลูกค้า (Enter เพื่อส่ง)" maxlength="1000"></textarea><button class="primary" type="submit" id="replyBtn">ส่ง</button></form>`;
  $('replyIn').value = keep;
  $('tmsgs').scrollTop = $('tmsgs').scrollHeight;
  $('backRooms').onclick = () => document.querySelector('.inbox').classList.remove('open');
  $('replyIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('replyForm').requestSubmit(); } };
  $('replyForm').onsubmit = e => { e.preventDefault(); const text = $('replyIn').value.trim(); if (!text) return; run($('replyBtn'), async () => { await call('reply', { room, text }); $('replyIn').value = ''; loadThread(room, true); }); };
  if (!quiet) { $('replyIn').focus(); refreshBadges(); loadChats(true); }
}

// ---------- ไฟล์สินค้า ----------
async function loadFiles() {
  const r = await call('files').catch(e => (toast(e.message), null)); if (!r) return;
  $('flist').innerHTML = r.files.map(f => `<div class="frow${f.link ? '' : ' miss'}"><div><b>${esc(f.name)}</b><small>${esc(f.id)}${f.link ? '' : ' · ยังไม่มีลิงก์'}</small></div><label class="sr" for="f-${esc(f.id)}">ลิงก์ไฟล์ ${esc(f.name)}</label><input id="f-${esc(f.id)}" data-id="${esc(f.id)}" type="url" inputmode="url" placeholder="https://drive.google.com/..." value="${esc(f.link)}"></div>`).join('');
  $('bFiles').hidden = !r.files.some(f => !f.link); $('bFiles').textContent = r.files.filter(f => !f.link).length;
}
$('saveFiles').onclick = () => run($('saveFiles'), async () => {
  const files = [...$('flist').querySelectorAll('input[data-id]')].map(i => ({ id: i.dataset.id, link: i.value.trim() }));
  const bad = files.find(f => f.link && !/^https:\/\/\S+$/.test(f.link));
  if (bad) throw new Error('ลิงก์ต้องขึ้นต้นด้วย https://');
  await call('saveFiles', { files }); toast('บันทึกลิงก์ไฟล์แล้ว'); loadFiles();
});

// ---------- ระบบ ----------
async function loadSystem() {
  const h = await call('health').catch(e => (toast(e.message), null)); if (!h) return;
  const item = (st, title, text, btn = '') => `<li class="${st}"><span>${st === 'ok' ? '✓' : '!'}</span><div><b>${title}</b><small>${text}</small></div>${btn}</li>`;
  $('checks').innerHTML = [
    item('ok', 'เชื่อมต่อระบบหลังบ้าน', DEMO ? 'โหมดตัวอย่าง' : 'ทำงานปกติ'),
    item(h.omise === 'ใช้จริง' ? 'ok' : h.omise ? 'warn' : 'no', 'คีย์ระบบตัดเงิน (Opn Payments)', h.omise ? 'ใช้คีย์' + h.omise + (h.omise === 'ทดสอบ' ? ' ยังไม่ตัดเงินจริง' : '') : 'ยังไม่ได้ใส่ OMISE_SECRET_KEY ใน Script properties'),
    item(h.trigger ? 'ok' : 'no', 'ตัวตรวจยอดอัตโนมัติทุก 10 นาที', h.trigger ? 'ทำงานอยู่ ช่วยยืนยันยอดแม้ลูกค้าปิดหน้าเว็บ' : 'ยังไม่ได้ติดตั้ง', h.trigger ? '' : '<button type="button" class="outline" id="doSetup">ติดตั้งตอนนี้</button>'),
    item('ok', 'ที่อยู่ webhook สำหรับ Opn Payments', h.url ? `นำไปใส่ใน Dashboard > Webhooks: <code>${esc(h.url)}</code>` : 'ทำให้ใช้งานได้เป็นเว็บแอปก่อน'),
    item(h.notify ? 'ok' : 'warn', 'อีเมลแจ้งเตือนร้าน', h.notify ? esc(h.notify) : 'ยังไม่ได้ตั้ง NOTIFY_EMAIL จะไม่ได้รับแจ้งคำสั่งซื้อและแชทใหม่'),
    item(h.shopUrl ? 'ok' : 'warn', 'ล็อกที่อยู่หน้าร้าน (SHOP_URL)', h.shopUrl ? esc(h.shopUrl) : 'แนะนำให้ตั้ง เพื่อให้ธนาคารพากลับมาที่ร้านของคุณเท่านั้น'),
    item(h.mailQuota > 20 ? 'ok' : 'warn', 'โควตาส่งอีเมลวันนี้', 'เหลือ ' + h.mailQuota + ' ฉบับ'),
    item(h.missingFiles ? 'warn' : 'ok', 'ลิงก์ไฟล์สินค้า', h.missingFiles ? `ยังไม่มีลิงก์ ${h.missingFiles} รายการ ระบบจะยังไม่ส่งไฟล์อัตโนมัติสำหรับรายการนั้น` : 'ครบทุกรายการ', h.missingFiles ? '<a class="outline" href="#files">ใส่ลิงก์</a>' : ''),
  ].join('');
  if ($('doSetup')) $('doSetup').onclick = () => run($('doSetup'), async () => { await call('setup'); toast('ติดตั้งแล้ว'); loadSystem(); });
  $('logs').tBodies[0].innerHTML = h.logs.map(l => `<tr><td data-l="เวลา">${esc(l.at)}</td><td data-l="ประเภท">${esc(l.type)}</td><td data-l="รายละเอียด">${esc(l.text)}</td></tr>`).join('') || '<tr><td colspan="3" class="hint">ยังไม่มีบันทึก</td></tr>';
}

// ---------- โหมดตัวอย่าง (ข้อมูลสมมติในเบราว์เซอร์) ----------
let M = null;
function mockData() {
  const z = n => String(n).padStart(2, '0'), now = new Date();
  const d = (days, h) => { const t = new Date(now - days * 864e5); return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())} ${z(h)}:${z((days * 7 + h) % 60)}`; };
  const names = ['ครูสมใจ ใจดี', 'ครูวิไล รักเรียน', 'ครูประเสริฐ สอนสนุก', 'ครูมาลี ใจงาม', 'ครูสุดา ยิ้มแย้ม', 'ครูธนา ขยันดี', 'ครูนภา ใจเย็น', 'ครูอรุณ แสงทอง'];
  const pick = ['thai-p1-sheets', 'onet-p6-exam', 'math-p4-slides', 'coopone', 'bundle-p1', 'eng-game-cards', 'grades', 'class-decor', 'thai-k-trace', 'sci-m1-plan', 'attendance', 'onet-p6-exam'];
  const sts = ['รอชำระเงิน', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ส่งไฟล์แล้ว', 'ชำระแล้ว', 'ส่งไฟล์แล้ว', 'รอรับไฟล์', 'ส่งไฟล์แล้ว', 'ตรวจสอบยอด', 'ส่งไฟล์แล้ว', 'ชำระไม่สำเร็จ'];
  const orders = pick.map((id, i) => {
    const p = P.find(x => x.id === id) || P[0], price = p.plans ? p.plans[0].p : p.price, bank = i % 3 === 0;
    return { 'เวลา': d(Math.floor(i * 1.1), 9 + i % 9), 'เลขคำสั่งซื้อ': 'KJF69' + z(12) + z(10 + i) + '-' + (204811 + i * 37), 'ชื่อ': names[i % names.length], 'โรงเรียน': i % 2 ? 'โรงเรียนบ้านตัวอย่าง' : '', 'อีเมล': i % 4 === 3 ? '' : 'teacher' + (i + 1) + '@example.com', 'LINE': i % 4 === 3 ? 'kru' + (i + 1) : '', 'โทร': '', 'รายการ': p.name + (p.plans ? ' (' + p.plans[0].n + ')' : ''), 'ส่วนลด': 0, 'ยอดชำระ': price, 'วิธีชำระ': price === 0 ? 'ฟรี' : bank ? 'แอป KBANK' : 'QR พร้อมเพย์', 'สถานะ': price === 0 ? 'รอรับไฟล์' : sts[i], 'รหัสรายการ Omise': bank && price ? 'chrg_test_' + (5000 + i) : '', 'หมายเหตุ': '', 'อัปเดตล่าสุด': d(Math.floor(i * 1.1), 10 + i % 9), 'ส่งไฟล์เมื่อ': sts[i] === 'ส่งไฟล์แล้ว' ? d(Math.floor(i * 1.1), 11 + i % 9) : '', 'หมายเหตุร้าน': '', _items: [{ id: p.id, cat: p.cat, name: p.name }] };
  }).reverse();
  const chats = [
    { room: 'RDEMO1A2B3C', name: 'ครูสมใจ ใจดี', contact: 'teacher1@example.com', msgs: [['ลูกค้า', 'ขอใบเสร็จในนามโรงเรียนได้ไหมคะ', 0], ['ร้าน', 'ได้ค่ะ ส่งชื่อโรงเรียนและที่อยู่มาได้เลยค่ะ', 1], ['ลูกค้า', 'โรงเรียนบ้านตัวอย่าง ต.ตัวอย่าง ค่ะ', 0]] },
    { room: 'RDEMO4D5E6F', name: 'ครูธนา ขยันดี', contact: 'kru6', msgs: [['ลูกค้า', 'ระบบบันทึกคะแนนใช้กับ ม.ต้น ได้ไหมครับ', 0]] },
    { room: 'RDEMO7G8H9J', name: '', contact: '', msgs: [['ลูกค้า', 'ชุดป้ายห้องเรียนมีโทนสีฟ้าไหมคะ', 1], ['ร้าน', 'ตอนนี้มีโทนพาสเทลชมพูค่ะ แก้สีใน Canva ได้เองนะคะ', 1]] },
  ];
  const files = {}; P.filter(p => p.cat === 'material').forEach((p, i) => { if (i % 3) files[p.id] = 'https://drive.google.com/file/d/ตัวอย่าง-' + p.id; });
  const logs = [['ตัดเงิน', orders[0]['เลขคำสั่งซื้อ'] + ' ชำระสำเร็จ'], ['ส่งไฟล์', orders[1]['เลขคำสั่งซื้อ'] + ' ส่งอีเมลแล้ว (อัตโนมัติ)'], ['ผู้ดูแล', 'เข้าสู่ระบบ'], ['ระบบ', 'ติดตั้งตัวตรวจยอดอัตโนมัติแล้ว']].map(([type, text], i) => ({ at: d(0, 15 - i), type, text }));
  return { orders, chats, files, logs, trigger: true };
}
const PAIDS = ['ชำระแล้ว', 'ส่งไฟล์แล้ว'];
function mockFiles(o) { return o._items.map(i => ({ name: i.name, cat: i.cat, link: M.files[i.id] || '' })); }
function mockDeliver(o) {
  const miss = mockFiles(o).filter(f => f.cat === 'material' && !f.link);
  if (!PAIDS.concat('รอรับไฟล์').includes(o['สถานะ'])) throw new Error('คำสั่งซื้อนี้ยังไม่ได้ชำระเงิน');
  if (miss.length) return { sent: false, reason: 'ยังไม่มีลิงก์ไฟล์ของ ' + miss.map(f => f.name).join(', ') };
  if (!o['อีเมล']) return { sent: false, reason: 'ลูกค้าไม่ได้ให้อีเมล ส่งทาง LINE ' + o['LINE'] };
  o['สถานะ'] = 'ส่งไฟล์แล้ว'; o['ส่งไฟล์เมื่อ'] = 'เมื่อสักครู่';
  return { sent: true };
}
async function mock(op, b = {}) {
  M = M || mockData();
  await new Promise(r => setTimeout(r, 120));
  const strip = o => { const x = { ...o }; delete x._items; return x; };
  const find = no => { const o = M.orders.find(x => x['เลขคำสั่งซื้อ'] === no); if (!o) throw new Error('ไม่พบคำสั่งซื้อ'); return o; };
  switch (op) {
    case 'login': return { ok: true, token: 'demo' };
    case 'logout': return { ok: true };
    case 'dashboard': {
      const paid = M.orders.filter(o => PAIDS.includes(o['สถานะ'])), today = M.orders[0]['เวลา'].slice(0, 10);
      const sum = l => l.reduce((s, o) => s + o['ยอดชำระ'], 0), days = [];
      for (let i = 13; i >= 0; i--) { const t = new Date(Date.now() - i * 864e5), z = n => String(n).padStart(2, '0'), k = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`; days.push({ d: k, v: sum(paid.filter(o => o['เวลา'].startsWith(k))) }); }
      const count = {}; M.orders.forEach(o => count[o['สถานะ']] = (count[o['สถานะ']] || 0) + 1);
      const top = {}; paid.forEach(o => top[o['รายการ']] = (top[o['รายการ']] || 0) + 1);
      return { ok: true, today: sum(paid.filter(o => o['เวลา'].startsWith(today))), month: sum(paid.filter(o => o['เวลา'].slice(0, 7) === today.slice(0, 7))), paidCount: paid.length, count, days, unread: M.chats.filter(c => c.msgs.some(m => m[0] === 'ลูกค้า' && !m[2])).length, top: Object.entries(top).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5), todo: M.orders.filter(o => ['รอชำระเงิน', 'ชำระแล้ว', 'ตรวจสอบยอด', 'รอรับไฟล์'].includes(o['สถานะ'])).length };
    }
    case 'orders': { const q = (b.q || '').toLowerCase(); const l = M.orders.filter(o => (!b.status || o['สถานะ'] === b.status) && (!q || Object.values(o).join(' ').toLowerCase().includes(q))); return { ok: true, total: l.length, orders: l.map(strip) }; }
    case 'order': { const o = find(b.no); return { ok: true, order: strip(o), files: mockFiles(o) }; }
    case 'setStatus': { const o = find(b.no); o['สถานะ'] = b.status; o['หมายเหตุร้าน'] = b.shopNote || ''; M.logs.unshift({ at: 'เมื่อสักครู่', type: 'ผู้ดูแล', text: b.no + ' เปลี่ยนสถานะเป็น ' + b.status }); return { ok: true, delivered: b.status === 'ชำระแล้ว' && b.deliver ? mockDeliver(o) : null }; }
    case 'deliver': return { ok: true, result: mockDeliver(find(b.no)) };
    case 'verify': { const o = find(b.no); return { ok: true, result: { status: PAIDS.includes(o['สถานะ']) ? 'successful' : 'pending', orderStatus: o['สถานะ'] } }; }
    case 'chats': return { ok: true, rooms: M.chats.map(c => { const l = c.msgs[c.msgs.length - 1]; return { room: c.room, name: c.name, contact: c.contact, last: l[1], from: l[0], at: '2569-12-31 1' + (c.msgs.length) + ':05', unread: c.msgs.filter(m => m[0] === 'ลูกค้า' && !m[2]).length }; }) };
    case 'thread': { const c = M.chats.find(x => x.room === b.room); c.msgs.forEach(m => { if (m[0] === 'ลูกค้า') m[2] = 1; }); return { ok: true, messages: c.msgs.map((m, i) => ({ from: m[0], text: m[1], at: 'วันนี้ 1' + i + ':0' + i, name: c.name, contact: c.contact })) }; }
    case 'reply': { M.chats.find(x => x.room === b.room).msgs.push(['ร้าน', b.text, 1]); return { ok: true }; }
    case 'files': return { ok: true, files: P.filter(p => p.cat === 'material').map(p => ({ id: p.id, name: p.name, link: M.files[p.id] || '' })) };
    case 'saveFiles': b.files.forEach(f => { M.files[f.id] = f.link; }); return { ok: true };
    case 'health': return { ok: true, omise: 'ทดสอบ', trigger: M.trigger, notify: '', shopUrl: '', mailQuota: 96, url: 'https://script.google.com/macros/s/ตัวอย่าง/exec', missingFiles: P.filter(p => p.cat === 'material' && !M.files[p.id]).length, logs: M.logs };
    case 'setup': M.trigger = true; return { ok: true };
  }
  throw new Error('ไม่รู้จักคำสั่ง');
}

// ---------- เริ่ม ----------
if (DEMO) $('demoBar').hidden = false;
if (token) start(); else showLogin();
}
