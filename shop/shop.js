// ===== ครูไทยใจฟู — หน้าร้าน =====
{
const S = window.SHOP || {};
const P = window.PRODUCTS || [];
const SERVER = S.backend === 'server'; // ใช้เซิร์ฟเวอร์ของร้าน (server/): คูปอง สลิป และลิงก์ไฟล์ตรวจที่เซิร์ฟเวอร์
const $ = id => document.getElementById(id);
const PG = window.KJFPager;
const STEPS = ['ตะกร้า', 'ข้อมูลผู้ซื้อ', 'ชำระเงิน', 'รับไฟล์'];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sysCar = null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = n => { n = Number(n); const f = n % 1 ? 2 : 0; return n.toLocaleString('th-TH', { minimumFractionDigits: f, maximumFractionDigits: f }); };
const LEVELS = { k: 'อนุบาล', p1: 'ป.1–3', p4: 'ป.4–6', m1: 'ม.1–3', m4: 'ม.4–6', all: 'ทุกระดับ' };
const byId = id => P.find(p => p.id === id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// ---------- ภาพปก (วาดด้วย SVG) ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, ((n >> s) & 255) + amt));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
function paper(x, y, w, h, c, rot = 0) {
  const lines = [0, 1, 2, 3, 4].map(i => `<rect x="${x + 14}" y="${y + 40 + i * 16}" width="${w - 28 - (i % 2) * 22}" height="5" rx="2.5" fill="#dfe1ea"/>`).join('');
  return `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"><rect x="${x + 5}" y="${y + 7}" width="${w}" height="${h}" rx="8" fill="#000" opacity=".12"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#fff"/><rect x="${x + 14}" y="${y + 14}" width="${w * .45}" height="12" rx="6" fill="${c}"/>${lines}</g>`;
}
const ART = {
  sheet: c => paper(150, 34, 130, 170, c, 7) + paper(118, 44, 130, 170, c, -5) + `<circle cx="226" cy="64" r="10" fill="none" stroke="#10b981" stroke-width="4" transform="rotate(-5 183 129)"/>`,
  slides: c => `<rect x="86" y="44" width="228" height="140" rx="10" fill="#000" opacity=".12" transform="translate(5 7)"/><rect x="86" y="44" width="228" height="140" rx="10" fill="#fff"/><rect x="100" y="58" width="90" height="12" rx="6" fill="${c}"/><circle cx="150" cy="130" r="34" fill="${shade(c, 60)}"/><path d="M150 130V96a34 34 0 0 1 32 22z" fill="${c}"/><rect x="204" y="100" width="18" height="60" rx="3" fill="${c}"/><rect x="230" y="120" width="18" height="40" rx="3" fill="${shade(c, 60)}"/><rect x="256" y="88" width="18" height="72" rx="3" fill="${c}"/><rect x="186" y="184" width="28" height="22" fill="#d7d3e2"/><rect x="160" y="204" width="80" height="8" rx="4" fill="#d7d3e2"/>`,
  game: c => ['A', 'B', 'C'].map((l, i) => `<g transform="rotate(${-16 + i * 16} 200 220)"><rect x="${152}" y="${40}" width="96" height="134" rx="12" fill="#000" opacity=".12" transform="translate(4 6)"/><rect x="152" y="40" width="96" height="134" rx="12" fill="#fff"/><rect x="162" y="50" width="76" height="70" rx="8" fill="${i === 1 ? shade(c, 70) : shade(c, 50 + i * 10)}"/><text x="200" y="100" text-anchor="middle" font-family="Mitr,sans-serif" font-size="40" fill="${c}">${l}</text><rect x="170" y="134" width="60" height="8" rx="4" fill="#dfe1ea"/><rect x="180" y="150" width="40" height="8" rx="4" fill="#dfe1ea"/></g>`).join(''),
  exam: c => paper(126, 30, 150, 186, c, -3) + [0, 1, 2, 3].map(i => `<g transform="rotate(-3 201 123)">${[0, 1, 2, 3].map(j => `<circle cx="${156 + j * 26}" cy="${96 + i * 28}" r="8" fill="${(i + j) % 3 === 0 ? c : 'none'}" stroke="${c}" stroke-width="2.5"/>`).join('')}</g>`).join('') + `<text x="252" y="76" font-family="Mitr,sans-serif" font-size="26" fill="#e5304f" transform="rotate(-12 252 76)">A+</text>`,
  plan: c => `<rect x="126" y="30" width="150" height="190" rx="12" fill="#000" opacity=".12" transform="translate(5 7)"/><rect x="126" y="30" width="150" height="190" rx="12" fill="${shade(c, -40)}"/><rect x="136" y="44" width="130" height="168" rx="6" fill="#fff"/><rect x="174" y="22" width="54" height="22" rx="6" fill="#c9c3d6"/><rect x="186" y="16" width="30" height="14" rx="7" fill="#9e97ad"/>${[0, 1, 2, 3, 4].map(i => `<rect x="150" y="${64 + i * 28}" width="16" height="16" rx="4" fill="none" stroke="${c}" stroke-width="2.5"/>${i < 3 ? `<path d="M153 ${72 + i * 28}l4 4 7-8" stroke="${c}" stroke-width="2.5" fill="none"/>` : ''}<rect x="174" y="${68 + i * 28}" width="${78 - (i % 2) * 20}" height="7" rx="3.5" fill="#dfe1ea"/>`).join('')}`,
  poster: c => `<path d="M40 30Q200 80 360 30" stroke="#fff" stroke-width="3" fill="none"/>${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = 60 + i * 46, y = 36 + Math.sin(i / 6 * Math.PI) * 22; return `<path d="M${x - 16} ${y}h32l-16 28z" fill="${['#fff', shade(c, 60), '#ffcc33'][i % 3]}"/>`; }).join('')}<rect x="120" y="94" width="160" height="120" rx="10" fill="#000" opacity=".12" transform="translate(5 7)"/><rect x="120" y="94" width="160" height="120" rx="10" fill="#fff"/><text x="200" y="166" text-anchor="middle" font-family="Mitr,sans-serif" font-size="40" fill="${c}">ก–ฮ</text><path d="M200 196c-10-7-14-11-14-16a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 5-4 9-14 16z" fill="#ff4f6d"/>`,
  system: c => `<rect x="80" y="40" width="240" height="150" rx="12" fill="#000" opacity=".14" transform="translate(5 8)"/><rect x="80" y="40" width="240" height="150" rx="12" fill="#2b2838"/><rect x="90" y="50" width="220" height="130" rx="5" fill="#fff"/><rect x="90" y="50" width="54" height="130" fill="${c}"/>${[0, 1, 2, 3].map(i => `<rect x="100" y="${64 + i * 18}" width="${34 - (i % 2) * 8}" height="6" rx="3" fill="#fff" opacity="${i ? .6 : 1}"/>`).join('')}<rect x="156" y="60" width="66" height="34" rx="6" fill="${shade(c, 80)}"/><rect x="230" y="60" width="70" height="34" rx="6" fill="#f1eff6"/><rect x="164" y="70" width="30" height="7" rx="3" fill="${c}"/><rect x="164" y="82" width="44" height="5" rx="2.5" fill="${shade(c, 40)}"/>${[22, 34, 18, 44, 28, 38].map((h, i) => `<rect x="${160 + i * 22}" y="${168 - h}" width="13" height="${h}" rx="2" fill="${i === 3 ? '#ff4f6d' : c}"/>`).join('')}<path d="M60 190h280l-14 16H74z" fill="#4a465c"/>`,
  web: c => `<rect x="70" y="40" width="260" height="170" rx="12" fill="#000" opacity=".12" transform="translate(5 7)"/><rect x="70" y="40" width="260" height="170" rx="12" fill="#fff"/><rect x="70" y="40" width="260" height="26" rx="12" fill="#ece8f3"/><rect x="70" y="56" width="260" height="10" fill="#ece8f3"/>${['#ff5f57', '#febc2e', '#28c840'].map((f, i) => `<circle cx="${86 + i * 14}" cy="53" r="4.5" fill="${f}"/>`).join('')}<rect x="84" y="78" width="232" height="58" rx="8" fill="${shade(c, 70)}"/><circle cx="114" cy="107" r="18" fill="${c}"/><rect x="142" y="96" width="90" height="9" rx="4.5" fill="${c}"/><rect x="142" y="112" width="130" height="6" rx="3" fill="#fff"/>${[0, 1, 2].map(i => `<rect x="${84 + i * 80}" y="146" width="72" height="52" rx="8" fill="#f3f1f8"/><rect x="${92 + i * 80}" y="154" width="40" height="6" rx="3" fill="${c}"/>`).join('')}`,
};
function cover(p, label = true) {
  if (p.img) return `<img class="cimg" src="${esc(p.img)}" alt="" loading="lazy">`;
  const c = p.color || '#ff6b57';
  const lv = p.levels.map(l => LEVELS[l]).join(' · ');
  return `<svg viewBox="0 0 400 260" aria-hidden="true"><rect width="400" height="260" fill="${c}"/><circle cx="350" cy="30" r="90" fill="${shade(c, 28)}"/><circle cx="30" cy="250" r="70" fill="${shade(c, -18)}"/>${(ART[p.kind] || ART.sheet)(c)}${label ? `<rect x="14" y="220" width="${Math.min(372, 24 + (esc(p.subject).length + lv.length + 3) * 10.5)}" height="28" rx="14" fill="#fff" opacity=".95"/><text x="27" y="239.5" font-family="Anuphan,sans-serif" font-size="15" font-weight="600" fill="#1f1a2e">${esc(p.subject)} · ${esc(lv)}</text>` : ''}</svg>`;
}
function samplePage(p, i) {
  const c = p.color;
  const body = [
    [0, 1, 2, 3, 4, 5].map(j => `<rect x="14" y="${46 + j * 18}" width="${92 - (j % 3) * 14}" height="6" rx="3" fill="#dfe1ea"/>`).join(''),
    `<rect x="14" y="44" width="92" height="56" rx="6" fill="${shade(c, 70)}"/><circle cx="40" cy="72" r="14" fill="${c}"/>` + [0, 1, 2].map(j => `<rect x="14" y="${110 + j * 14}" width="${86 - j * 12}" height="6" rx="3" fill="#dfe1ea"/>`).join(''),
    [0, 1, 2, 3, 4].map(j => `<circle cx="22" cy="${52 + j * 22}" r="6" fill="none" stroke="${c}" stroke-width="2"/><rect x="34" y="${49 + j * 22}" width="${70 - (j % 2) * 16}" height="6" rx="3" fill="#dfe1ea"/>`).join(''),
  ][i];
  return `<svg viewBox="0 0 120 160" aria-hidden="true"><rect width="120" height="160" fill="#fff"/><rect x="14" y="16" width="56" height="12" rx="6" fill="${c}"/><rect x="88" y="14" width="18" height="18" rx="9" fill="${shade(c, 60)}"/>${body}</svg>`;
}

// ---------- ราคา ----------
const minPrice = p => p.plans ? Math.min(...p.plans.map(x => x.p)) : p.price;
function priceHTML(p) {
  if (!p.plans && p.price === 0) return '<span class="price">ฟรี</span>';
  const from = p.plans || p.priceFrom ? '<small>เริ่ม </small>' : '';
  return `<span class="price">${from}฿${baht(minPrice(p))}${p.was ? `<s>฿${baht(p.was)}</s>` : ''}</span>`;
}

// ---------- ตะกร้า ----------
let cart = store.get('kjf-cart', []).filter(x => byId(x.id));
let coupon = store.get('kjf-coupon', '');
let couponPct = store.get('kjf-coupon-pct', 0);
const lineOf = x => { const p = byId(x.id); const pl = p.plans ? p.plans[x.plan || 0] : null; return { p, name: p.name + (pl ? ` (${pl.n})` : ''), price: pl ? pl.p : p.price }; };
const inCart = id => cart.some(x => x.id === id);
function totals() {
  const sub = cart.reduce((s, x) => s + lineOf(x).price, 0);
  const pct = coupon ? (SERVER ? couponPct : (S.coupons || {})[coupon] || 0) : 0;
  const disc = Math.round(sub * pct) / 100;
  return { sub, pct, disc, total: Math.max(0, sub - disc) };
}
function saveCart() { store.set('kjf-cart', cart); store.set('kjf-coupon', coupon); store.set('kjf-coupon-pct', couponPct); $('cartCount').textContent = cart.length; }
function add(id, plan = 0) {
  const p = byId(id); if (!p) return;
  const ex = cart.find(x => x.id === id);
  if (ex) ex.plan = plan; else cart.push({ id, plan });
  saveCart(); renderAll();
  const b = $('cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  toast('เพิ่ม “' + p.name + '” ลงตะกร้าแล้ว');
}
function removeItem(id) { cart = cart.filter(x => x.id !== id); saveCart(); renderAll(); renderCart(); }

// ---------- การ์ด ----------
function addBtn(p) {
  const label = inCart(p.id) ? 'อยู่ในตะกร้า' : (minPrice(p) === 0 ? 'รับฟรี' : 'ใส่ตะกร้า');
  return `<button type="button" class="add${inCart(p.id) ? ' in' : ''}" data-add="${esc(p.id)}">${label}</button>`;
}
function badge(p) { return p.badge ? `<span class="badge${p.badge === 'ฟรี' ? ' free' : ''}">${esc(p.badge)}</span>` : ''; }
function matCard(p) {
  return `<article class="pc"><button type="button" class="cover" data-open="${esc(p.id)}" aria-label="ดูรายละเอียด ${esc(p.name)}">${cover(p)}${badge(p)}</button>
  <div class="pcb"><span class="meta">${esc(p.format)} · ${esc(p.pages)}</span><h3><button type="button" data-open="${esc(p.id)}">${esc(p.name)}</button></h3><p class="short">${esc(p.short)}</p>
  <div class="buy">${priceHTML(p)}${addBtn(p)}</div></div></article>`;
}
function demoBtn(p) { return p.demo === 'coop' && S.demoCoopOne ? `<a class="outline" href="${esc(S.demoCoopOne)}" target="_blank" rel="noopener">ทดลองใช้</a>` : ''; }
function sysCard(p) {
  return `<article class="sc"><button type="button" class="cover" data-open="${esc(p.id)}" aria-label="ดูรายละเอียด ${esc(p.name)}">${cover(p)}${badge(p)}</button>
  <div class="pcb"><span class="meta">${esc(p.format)}</span><h3>${esc(p.name)}</h3><p class="muted">${esc(p.short)}</p>
  <ul>${p.details.slice(0, 4).map(d => `<li>${esc(d)}</li>`).join('')}</ul>
  <div class="buy">${priceHTML(p)}</div>
  <div class="row"><button type="button" class="add" data-open="${esc(p.id)}">เลือกแพ็กเกจ</button>${demoBtn(p)}</div></div></article>`;
}
function svcCard(p) {
  return `<article class="svc"><button type="button" class="cover" data-open="${esc(p.id)}" aria-label="ดูรายละเอียด ${esc(p.name)}">${cover(p, false)}</button>
  <div class="pcb"><h3>${esc(p.name)}</h3><p class="short">${esc(p.short)}</p><span class="meta">${esc(p.pages)}</span>
  <div class="buy">${priceHTML(p)}<button type="button" class="add" data-open="${esc(p.id)}">ดูรายละเอียด</button></div></div></article>`;
}

// ---------- ตัวกรอง ----------
const F = store.get('kjf-filter', { lv: '', subj: '', sort: 'pop' });
// แบ่งหน้าให้ได้ 2 แถวเต็มตามจำนวนคอลัมน์ที่จอแสดงได้
let matPage = 1, matKey = '', matShown = 0;
function matSize() {
  const cols = getComputedStyle($('matGrid')).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  return cols >= 3 ? cols * 2 : cols === 2 ? 6 : 4;
}
let query = '';
const match = p => !query || (p.name + ' ' + p.short + ' ' + p.subject + ' ' + p.levels.map(l => LEVELS[l]).join(' ') + ' ' + (p.details || []).join(' ')).toLowerCase().includes(query.toLowerCase());
function renderAll() {
  let mats = P.filter(p => p.cat === 'material' && match(p) && (!F.lv || p.levels.includes(F.lv) || p.levels.includes('all')) && (!F.subj || p.subject === F.subj));
  if (F.sort === 'low') mats.sort((a, b) => minPrice(a) - minPrice(b));
  if (F.sort === 'high') mats.sort((a, b) => minPrice(b) - minPrice(a));
  if (F.sort === 'new') mats.sort((a, b) => (b.badge === 'ใหม่') - (a.badge === 'ใหม่'));
  const key = JSON.stringify([query, F.lv, F.subj, F.sort]);
  if (key !== matKey) { matKey = key; matPage = 1; }
  const size = matSize(), pages = Math.max(1, Math.ceil(mats.length / size));
  matPage = Math.min(Math.max(1, matPage), pages);
  const from = (matPage - 1) * size, shown = mats.slice(from, from + size);
  $('matGrid').innerHTML = shown.map(matCard).join('');
  $('matEmpty').hidden = mats.length > 0;
  $('matPager').innerHTML = mats.length ? `${PG.pills({ page: matPage, pages, label: 'หน้ารายการสื่อการสอน' })}<p class="pg-info">แสดง ${from + 1}–${from + shown.length} จาก ${mats.length} รายการ</p>` : '';
  matShown = from;
  const sys = P.filter(p => p.cat === 'system' && match(p));
  $('sysGrid').innerHTML = sys.length ? sys.map(sysCard).join('') : '<p class="empty">ไม่พบระบบที่ตรงกับการค้นหา</p>';
  const svc = P.filter(p => p.cat === 'service' && match(p));
  $('svcGrid').innerHTML = svc.length ? svc.map(svcCard).join('') : '<p class="empty">ไม่พบบริการที่ตรงกับการค้นหา</p>';
  $('levels').innerHTML = [['', 'ทุกระดับชั้น'], ...Object.entries(LEVELS).filter(([k]) => k !== 'all')].map(([k, v]) => `<button type="button" data-lv="${k}" aria-pressed="${F.lv === k}">${v}</button>`).join('');
  store.set('kjf-filter', F);
  if (sysCar) sysCar.refresh();
}
const subjects = [...new Set(P.filter(p => p.cat === 'material').map(p => p.subject))];
$('subj').innerHTML += subjects.map(s => `<option>${esc(s)}</option>`).join('');
$('subj').value = F.subj; $('sort').value = F.sort;
$('subj').onchange = e => { F.subj = e.target.value; renderAll(); };
$('sort').onchange = e => { F.sort = e.target.value; renderAll(); };
$('clearF').onclick = () => { F.lv = ''; F.subj = ''; query = ''; $('q').value = ''; $('subj').value = ''; renderAll(); };
PG.bind($('matPager'), n => {
  matPage = n; renderAll();
  if ($('materials').getBoundingClientRect().top < 0) $('materials').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
});
let lastSize = 0;
addEventListener('resize', () => { const s = matSize(); if (lastSize && s !== lastSize) { matPage = Math.floor(matShown / s) + 1; renderAll(); } lastSize = s; });
$('quick').innerHTML = ['ใบงาน', 'ข้อสอบ', 'สไลด์', 'ฟรี', 'ระบบ'].map(t => `<button type="button" data-q="${t}">${t}</button>`).join('');
function doSearch(t) {
  query = t.trim(); renderAll();
  const hasMat = $('matGrid').children.length, hasSys = P.some(p => p.cat === 'system' && match(p));
  const target = !hasMat && hasSys ? 'systems' : 'materials';
  document.getElementById(target).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
$('heroSearch').onsubmit = e => { e.preventDefault(); doSearch($('q').value); };
$('q').addEventListener('input', e => { query = e.target.value.trim(); renderAll(); });

// ---------- หน้าต่าง ----------
function openDlg(d) { if (!d.open) d.showModal(); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-add],[data-open],[data-lv],[data-q],[data-close],[data-rm]');
  if (!t) { if (e.target.tagName === 'DIALOG') e.target.close(); return; }
  if (t.dataset.add !== undefined) return add(t.dataset.add);
  if (t.dataset.open) return openProduct(t.dataset.open);
  if (t.dataset.lv !== undefined) { F.lv = t.dataset.lv; return renderAll(); }
  if (t.dataset.q) { if (t.dataset.q === 'ฟรี') { F.sort = 'low'; $('sort').value = 'low'; $('q').value = ''; return doSearch(''); } $('q').value = t.dataset.q; return doSearch(t.dataset.q === 'ระบบ' ? 'ระบบ' : t.dataset.q); }
  if (t.dataset.rm) return removeItem(t.dataset.rm);
  if (t.dataset.close !== undefined) return t.closest('dialog').close();
});

// รายละเอียดสินค้า
function openProduct(id) {
  const p = byId(id); if (!p) return;
  const cur = cart.find(x => x.id === id);
  const plans = p.plans ? `<div class="plans" role="radiogroup" aria-label="เลือกแพ็กเกจ">${p.plans.map((pl, i) => `<label class="plan"><input type="radio" name="plan" id="plan-${i}" value="${i}" ${(cur ? cur.plan : 0) === i ? 'checked' : ''}><span><b>${esc(pl.n)}</b><span>${esc(pl.d)}</span></span><span class="pp">฿${baht(pl.p)}</span></label>`).join('')}</div>` : '';
  const isSvcQuote = p.priceFrom;
  const contact = S.lineUrl ? `<a class="outline" href="${esc(S.lineUrl)}" target="_blank" rel="noopener">คุยกับร้านทาง LINE</a>` : '';
  $('pdBody').innerHTML = `<div class="pdgrid"><div><div class="cover pdview" id="pdView" aria-live="polite">${cover(p)}</div>${p.cat === 'material' ? '<div class="pgwrap tight" id="pdPager"></div>' : ''}</div>
  <div><span class="meta">${esc(p.subject)} · ${p.levels.map(l => LEVELS[l]).join(', ')}</span><h3 id="pdName">${esc(p.name)}</h3><p style="margin-top:8px;color:var(--sub)">${esc(p.short)}</p>
  <dl class="specs"><dt>รูปแบบ</dt><dd>${esc(p.format)}</dd><dt>${p.cat === 'material' ? 'จำนวน' : 'ขอบเขต'}</dt><dd>${esc(p.pages)}</dd></dl>
  <b>${p.cat === 'material' ? 'ในชุดนี้มี' : 'ความสามารถ'}</b><ul>${p.details.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
  ${plans}
  <div class="pdbuy">${plans ? '' : priceHTML(p)}${isSvcQuote ? '' : `<button type="button" class="primary" id="pdAdd">${cur ? 'อัปเดตตะกร้า' : (minPrice(p) === 0 ? 'รับฟรี' : 'ใส่ตะกร้า')}</button>`}${demoBtn(p)}${isSvcQuote ? contact || `<span class="hint">ติดต่อร้านเพื่อประเมินราคา${S.phone ? ' โทร ' + esc(S.phone) : ''}</span>` : ''}</div></div></div>`;
  if ($('pdPager')) {
    const labels = ['ปก', 'หน้า 1', 'หน้า 2', 'หน้า 3'];
    const show = n => {
      $('pdView').innerHTML = n === 1 ? cover(p) : `<div class="spage">${samplePage(p, n - 2)}<span>ตัวอย่างหน้า ${n - 1}</span></div>`;
      $('pdPager').innerHTML = PG.track({ page: n, labels, label: 'ตัวอย่างหน้า' });
    };
    PG.bind($('pdPager'), show); show(1);
  }
  const b = $('pdAdd');
  if (b) b.onclick = () => { const r = $('pdBody').querySelector('input[name=plan]:checked'); add(p.id, r ? +r.value : 0); $('pd').close(); };
  openDlg($('pd'));
  if (location.hash !== '#p-' + id) history.replaceState(null, '', '#p-' + id);
}
$('pd').addEventListener('close', () => { if (location.hash.startsWith('#p-')) history.replaceState(null, '', location.pathname + location.search); });
function route() { const h = location.hash.slice(1); if (h.startsWith('p-')) openProduct(h.slice(2)); else if (h.startsWith('pay-')) { history.replaceState(null, '', location.pathname + location.search); checkPay(h.slice(4)); } }
addEventListener('hashchange', route);

// ตะกร้า
function renderCart() {
  const t = totals();
  if (!cart.length) { $('cartBody').innerHTML = `<div class="blank"><p>ยังไม่มีสินค้าในตะกร้า</p><button type="button" class="primary" data-close>เลือกสื่อการสอน</button></div>`; return; }
  $('cartBody').innerHTML = `<div class="stepbar">${PG.steps({ current: 1, labels: STEPS })}</div><div class="items">${cart.map(x => { const l = lineOf(x); return `<div class="it">${cover(l.p, false)}<div><b>${esc(l.name)}</b><small>${esc(l.p.format)}</small></div><div style="text-align:right"><b>${l.price ? '฿' + baht(l.price) : 'ฟรี'}</b><button type="button" class="rm" data-rm="${esc(x.id)}">ลบ</button></div></div>`; }).join('')}</div>
  <div class="cfoot"><form class="coupon" id="cpForm"><label class="sr" for="cp">รหัสคูปอง</label><input id="cp" placeholder="รหัสคูปองส่วนลด" value="${esc(coupon)}" autocomplete="off"><button class="outline" type="submit">ใช้คูปอง</button></form>
  <div class="sumrow"><span>รวม ${cart.length} รายการ</span><span>฿${baht(t.sub)}</span></div>
  ${t.pct ? `<div class="sumrow disc"><span>คูปอง ${esc(coupon)} ลด ${t.pct}%</span><span>−฿${baht(t.disc)}</span></div>` : ''}
  <div class="sumrow tot"><span>ยอดชำระ</span><span>฿${baht(t.total)}</span></div>
  <button type="button" class="primary" id="toCo">สั่งซื้อ</button></div>`;
  $('cpForm').onsubmit = async e => {
    e.preventDefault(); const v = $('cp').value.trim();
    if (SERVER && v) {
      try { const r = await api({ action: 'coupon', code: v }); coupon = r.code; couponPct = r.pct; toast('ใช้คูปองแล้ว ลด ' + r.pct + '%'); saveCart(); renderCart(); }
      catch (err) { toast(err.message); }
      return;
    }
    const key = Object.keys(S.coupons || {}).find(k => k.toLowerCase() === v.toLowerCase());
    if (!v) { coupon = ''; } else if (key) { coupon = key; toast('ใช้คูปองแล้ว ลด ' + S.coupons[key] + '%'); } else { toast('ไม่พบรหัสคูปองนี้'); return; }
    saveCart(); renderCart();
  };
  $('toCo').onclick = openCheckout;
}
$('cartBtn').onclick = () => { renderCart(); openDlg($('cart')); };

// ---------- สั่งซื้อ ----------
const buyer = store.get('kjf-buyer', {});
['Name', 'School', 'Email', 'Line', 'Phone'].forEach(k => { if (buyer[k]) $('b' + k).value = buyer[k]; });
function sumHTML(t) { return `${cart.map(x => { const l = lineOf(x); return `<div class="sumrow"><span>${esc(l.name)}</span><span>${l.price ? '฿' + baht(l.price) : 'ฟรี'}</span></div>`; }).join('')}${t.pct ? `<div class="sumrow disc"><span>ส่วนลด ${t.pct}%</span><span>−฿${baht(t.disc)}</span></div>` : ''}<div class="sumrow tot"><span>ยอดชำระ</span><span>฿${baht(t.total)}</span></div>`; }
function openCheckout() { $('cart').close(); const t = totals(); $('coSteps').innerHTML = PG.steps({ current: 2, labels: STEPS }); $('coSum').innerHTML = sumHTML(t); $('payBox').hidden = t.total <= 0; $('coBtn').disabled = false; payPick(); $('coHint').textContent = 'กรอกอีเมลหรือ LINE อย่างน้อยหนึ่งช่อง เพื่อรับไฟล์'; $('coHint').classList.remove('err'); openDlg($('co')); }
function localStamp(d = new Date()) { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }
function newOrderNo() { const d = new Date(), z = n => String(n).padStart(2, '0'); return 'KJF' + String(d.getFullYear() + 543).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + '-' + String(Math.floor(Math.random() * 9000) + 1000); }
// ---------- ชำระเงิน: แอปธนาคาร (ตัดเงินอัตโนมัติ) / QR พร้อมเพย์ ----------
// bankPay: 'live' = ตัดเงินจริงผ่าน payApi, 'demo' = จำลองขั้นตอน, 'off' = ปิด
const BANKS = [
  { id: 'scb', n: 'ไทยพาณิชย์', a: 'SCB', c: '#4e2a84' },
  { id: 'kbank', n: 'กสิกรไทย', a: 'K', c: '#00a651' },
  { id: 'bay', n: 'กรุงศรี', a: 'BAY', c: '#ffc425', t: '#4a3500' },
  { id: 'bbl', n: 'กรุงเทพ', a: 'BBL', c: '#1e4598' },
  { id: 'ktb', n: 'กรุงไทย', a: 'KTB', c: '#00a6e6' },
];
const API = S.api || S.payApi || S.chatApi || S.orderWebhook || '';
const bankMode = S.bankPay === 'live' && API ? 'live' : S.bankPay === 'demo' ? 'demo' : 'off';
const bankOf = id => BANKS.find(b => b.id === id) || BANKS[0];
const bankDot = b => `<i class="bdot" style="background:${b.c};color:${b.t || '#fff'}">${b.a}</i>`;
$('banks').innerHTML = BANKS.map((b, i) => `<label class="bank"><input type="radio" name="bank" id="bank-${b.id}" value="${b.id}" ${i ? '' : 'checked'}>${bankDot(b)}<span>${b.n}</span></label>`).join('');
if (bankMode === 'off') { $('payBankWrap').hidden = true; $('payQr').checked = true; }
if (bankMode === 'demo') $('payDemo').hidden = false;
const payPick = () => { const bank = $('payBank').checked; $('banks').hidden = !bank; $('coBtn').textContent = bank ? 'ไปที่แอปธนาคาร' : 'ยืนยันคำสั่งซื้อ'; };
$('coForm').addEventListener('change', e => { if (e.target.name === 'pay') payPick(); });
payPick();

function saveOrder(o) { const list = store.get('kjf-orders', []); const i = list.findIndex(x => x.no === o.no); if (i >= 0) list[i] = o; else list.unshift(o); store.set('kjf-orders', list.slice(0, 30)); }
const getOrder = no => store.get('kjf-orders', []).find(x => x.no === no);
async function api(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'ระบบชำระเงินขัดข้อง');
  return j;
}
const platform = () => /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'IOS' : /Android/.test(navigator.userAgent) ? 'ANDROID' : '';

$('coForm').onsubmit = async e => {
  e.preventDefault();
  if (!cart.length) return;
  const v = k => $('b' + k).value.trim();
  if (!v('Email') && !v('Line')) { $('coHint').classList.add('err'); $('bEmail').focus(); return; }
  const b = { Name: v('Name'), School: v('School'), Email: v('Email'), Line: v('Line'), Phone: v('Phone') };
  store.set('kjf-buyer', b);
  const t = totals();
  const pay = t.total > 0 ? ($('payBank').checked && bankMode !== 'off' ? 'bank' : 'qr') : 'free';
  const bank = pay === 'bank' ? $('coForm').querySelector('input[name=bank]:checked').value : '';
  const order = { no: newOrderNo(), at: localStamp(), buyer: b, note: v('Note'), items: cart.map(x => { const l = lineOf(x); return { id: x.id, plan: x.plan || 0, name: l.name, price: l.price }; }), coupon: t.pct ? coupon : '', discount: t.disc, total: t.total, pay, bank, status: pay === 'free' ? 'รอรับไฟล์' : 'รอชำระเงิน' };

  if (pay === 'bank' && bankMode === 'live') {
    const btn = $('coBtn'); btn.disabled = true; btn.textContent = 'กำลังเชื่อมต่อธนาคาร...';
    try {
      const r = await api({ action: 'charge', order, bank, platform: platform(), returnBase: location.origin + location.pathname });
      order.no = r.no || order.no; order.key = r.key; order.chargeId = r.chargeId; order.total = r.amount ?? order.total;
      saveOrder(order); cart = []; coupon = ''; couponPct = 0; saveCart();
      location.href = r.authorizeUri; // เปิดหน้ายืนยันของธนาคาร / แอปธนาคารบนมือถือ
      return;
    } catch (err) {
      btn.disabled = false; payPick();
      $('coHint').textContent = 'เชื่อมต่อธนาคารไม่สำเร็จ: ' + err.message + ' ลองใหม่หรือเลือกสแกน QR'; $('coHint').classList.add('err');
      return;
    }
  }
  if (API && pay !== 'bank') {
    // บันทึกคำสั่งซื้อที่เซิร์ฟเวอร์ (เซิร์ฟเวอร์คิดยอดเองและออกเลขคำสั่งซื้อ)
    const btn = $('coBtn'); btn.disabled = true; btn.textContent = 'กำลังบันทึกคำสั่งซื้อ...';
    try { const r = await api({ action: 'order', order }); order.no = r.no || order.no; order.key = r.key; order.total = r.total ?? order.total; if (r.status) order.status = r.status; if (r.files) order.files = r.files; order.synced = true; }
    catch (err) {
      btn.disabled = false; payPick();
      $('coHint').textContent = 'บันทึกคำสั่งซื้อไม่สำเร็จ: ' + err.message; $('coHint').classList.add('err');
      return;
    }
    btn.disabled = false;
  }
  saveOrder(order);
  cart = []; coupon = ''; couponPct = 0; saveCart(); renderAll();
  $('bNote').value = '';
  $('co').close();
  if (pay === 'bank') showBankDemo(order); else showOrder(order);
};

// โหมดทดลอง: จำลองหน้ายืนยันในแอปธนาคาร ไม่มีการตัดเงินจริง
function showBankDemo(o) {
  const b = bankOf(o.bank);
  $('doneBody').innerHTML = `<div class="stepbar">${PG.steps({ current: 3, labels: STEPS })}</div><div class="paid"><div class="phone" style="--bk:${b.c};--bt:${b.t || '#fff'}"><div class="phead">${bankDot(b)}<b>${b.n}</b></div>
    <div class="pbody"><small>ชำระเงินให้</small><b>${esc(S.name)}</b><small>ยอดเงิน</small><div class="amt">฿${baht(o.total)}</div><small>อ้างอิง ${esc(o.no)}</small>
    <button type="button" class="pok" id="demoOk">ยืนยันการชำระ</button><button type="button" class="pno" id="demoNo">ยกเลิก</button></div></div>
    <div><span class="meta">โหมดทดลอง ไม่มีการตัดเงินจริง</span><div class="ono">ยืนยันในแอป${b.n}</div>
    <p style="color:var(--sub);margin-top:8px">เมื่อเชื่อมระบบตัดเงินจริง ปุ่มนี้จะเปิดแอปธนาคารบนมือถือของผู้ซื้อ ผู้ซื้อกดยืนยันในแอป แล้วระบบกลับมาที่ร้านพร้อมผลการชำระทันที โดยไม่ต้องส่งสลิป</p></div></div>`;
  $('demoOk').onclick = () => { o.status = 'ชำระแล้ว'; o.paidAt = localStamp(); saveOrder(o); showOrder(o); };
  $('demoNo').onclick = () => { o.status = 'ยกเลิกการชำระ'; saveOrder(o); showOrder(o); };
  openDlg($('done'));
}

// กลับมาจากแอปธนาคาร (#pay-เลขคำสั่งซื้อ): ตรวจผลกับระบบตัดเงิน
async function checkPay(no, tries = 0) {
  const o = getOrder(no); if (!o) return;
  showOrder(o, 'กำลังตรวจสอบผลการชำระเงินกับธนาคาร...');
  if (!o.chargeId || bankMode !== 'live') return;
  try {
    const r = await api({ action: 'status', chargeId: o.chargeId, no });
    if (r.orderStatus) o.status = r.orderStatus;
    if (r.files) o.files = r.files;
    if (r.status === 'successful') o.paidAt = o.paidAt || localStamp();
    saveOrder(o);
    if (r.status === 'pending' && tries < 20) { showOrder(o, 'รอธนาคารยืนยัน...'); setTimeout(() => checkPay(no, tries + 1), 3000); return; }
    showOrder(o);
  } catch (err) { showOrder(o, 'ตรวจสอบไม่สำเร็จ: ' + err.message); }
}

// พร้อมเพย์ (มาตรฐาน EMVCo QR)
function tlv(id, v) { return id + String(v.length).padStart(2, '0') + v; }
function crc16(s) { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; c &= 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
function promptpayPayload(id, amount) {
  const d = String(id).replace(/\D/g, '');
  let acc;
  if (d.length === 10) acc = tlv('01', '0066' + d.slice(1));
  else if (d.length === 13) acc = tlv('02', d);
  else if (d.length === 15) acc = tlv('03', d);
  else return '';
  let s = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('29', tlv('00', 'A000000677010111') + acc) + tlv('53', '764') + (amount ? tlv('54', amount.toFixed(2)) : '') + tlv('58', 'TH') + '6304';
  return s + crc16(s);
}
function qrSVG(text) { if (typeof qrcode !== 'function') return ''; const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
function orderText(o) {
  return [`คำสั่งซื้อ ${o.no} (${o.at})`, `ผู้ซื้อ: ${o.buyer.Name}${o.buyer.School ? ' · ' + o.buyer.School : ''}`, ...o.items.map(i => `- ${i.name} ${i.price ? '฿' + baht(i.price) : 'ฟรี'}`), o.discount ? `ส่วนลด: ฿${baht(o.discount)}` : '', `ยอดชำระ: ฿${baht(o.total)}`, `รับไฟล์ทาง: ${[o.buyer.Email, o.buyer.Line && 'LINE ' + o.buyer.Line].filter(Boolean).join(', ')}`, o.note ? `หมายเหตุ: ${o.note}` : ''].filter(Boolean).join('\n');
}
const isPaid = o => ['ชำระแล้ว', 'ส่งไฟล์แล้ว'].includes(o.status) || (SERVER && o.status === 'รอรับไฟล์');
const fileBtns = o => (o.files || []).length ? `<div class="files">${o.files.map(f => `<a class="mlink" href="${esc(f.link)}" target="_blank" rel="noopener">เปิดไฟล์ ${esc(f.name)} ใน Google Drive</a>`).join('')}</div>` : '';
function showOrder(o, checking) {
  const paid = isPaid(o);
  const payload = o.total > 0 && !paid && S.promptpay ? promptpayPayload(S.promptpay, o.total) : '';
  const qr = payload ? qrSVG(payload) : '';
  const b = o.bank ? bankOf(o.bank) : null;
  let left, msg;
  if (o.total <= 0) {
    left = `<div class="noqr"><div><b style="color:var(--ink)">ไม่ต้องชำระเงิน</b><p>${(o.files || []).length ? 'เปิดไฟล์ได้ทันทีที่ปุ่มด้านขวา' : 'ร้านจะส่งไฟล์ให้ทางอีเมลหรือ LINE ที่ให้ไว้'}</p></div></div>`;
    msg = (o.files || []).length ? 'ลิงก์นี้เปิดได้อีกครั้งที่ “คำสั่งซื้อของฉัน”' : 'ส่งเลขคำสั่งซื้อให้ร้านเพื่อรับไฟล์';
  } else if (paid) {
    left = `<div class="okbox"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M14 25l7 7 13-15"/></svg><b>ชำระเงินสำเร็จ</b><span>฿${baht(o.total)}${b ? ' · ' + b.n : ''}</span></div>`;
    msg = (o.files || []).length ? 'ร้านยืนยันยอดแล้ว เปิดไฟล์ได้ที่ปุ่มด้านล่าง และส่งลิงก์ไปทางอีเมลแล้ว' : 'ร้านได้รับเงินแล้ว จะส่งลิงก์ไฟล์ให้ทางอีเมลหรือ LINE ภายในวัน';
  } else if (checking) {
    left = `<div class="noqr"><div><span class="spin" aria-hidden="true"></span><p>${esc(checking)}</p></div></div>`;
    msg = 'อย่าเพิ่งปิดหน้านี้';
  } else {
    left = qr ? `<div class="qrbox"><div class="pp">PromptPay</div>${qr}<div class="amt">฿${baht(o.total)}</div><small>${esc(S.promptpayName || S.name)}</small></div>`
      : `<div class="noqr"><p>ร้านยังไม่ได้ตั้งค่าเลขพร้อมเพย์<br>โปรดติดต่อร้านเพื่อรับช่องทางชำระเงิน</p></div>`;
    msg = (o.pay === 'bank' ? `การชำระผ่านแอปยังไม่สำเร็จ (${esc(o.status)}) สแกน QR นี้แทนได้ ` : '') + (SERVER && o.key
      ? 'สแกน QR ด้วยแอปธนาคาร แล้วแนบสลิปด้านล่าง เมื่อร้านยืนยันยอด ลิงก์ Google Drive จะขึ้นที่หน้านี้และส่งไปทางอีเมล'
      : 'สแกน QR ด้วยแอปธนาคาร แล้วส่งสลิปพร้อมเลขคำสั่งซื้อให้ร้าน' + (S.line ? ' ทาง LINE ' + esc(S.line) : ''));
  }
  const retry = !paid && !checking && o.pay === 'bank' && o.chargeId && bankMode === 'live' ? '<button type="button" class="outline" id="reCheck">ตรวจผลอีกครั้ง</button>' : '';
  const got = (o.files || []).length > 0 || o.status === 'ส่งไฟล์แล้ว';
  $('doneBody').innerHTML = `<div class="stepbar">${PG.steps({ current: paid || o.total <= 0 ? 4 : 3, labels: STEPS, done: got })}</div><div class="paid">${left}<div><span class="meta">เลขคำสั่งซื้อ · ${esc(o.status)}</span><div class="ono">${esc(o.no)}</div>
  <ul class="olist">${o.items.map(i => `<li><span>${esc(i.name)}</span><span>${i.price ? '฿' + baht(i.price) : 'ฟรี'}</span></li>`).join('')}${o.discount ? `<li><span>ส่วนลด</span><span>−฿${baht(o.discount)}</span></li>` : ''}<li><b>ยอดชำระ</b><b>฿${baht(o.total)}</b></li></ul>
  <p style="color:var(--sub)">${msg}</p>
  ${fileBtns(o)}
  ${SERVER && o.key && o.total > 0 && !paid && !checking && o.pay !== 'bank' ? `<div class="slipup">${o.slip ? '<b>✓ ส่งสลิปแล้ว</b><span>รอร้านตรวจยอด หน้านี้จะอัปเดตเองเมื่อยืนยันแล้ว</span>' : '<b>แนบสลิปโอนเงิน</b><span>ช่วยให้ร้านยืนยันยอดได้เร็วขึ้น</span>'}<label class="outline filebtn">${o.slip ? 'ส่งสลิปใหม่' : 'เลือกรูปสลิป'}<input type="file" accept="image/*" id="slipIn" hidden></label></div>` : ''}
  <div class="btns">${qr ? '<button type="button" class="primary" id="saveQr">บันทึกรูป QR</button>' : ''}${retry}<button type="button" class="outline" id="cpOrder">คัดลอกรายละเอียด</button>${S.lineUrl && !paid && !checking && o.total > 0 && !(SERVER && o.key) ? `<a class="outline" href="${esc(S.lineUrl)}" target="_blank" rel="noopener">ส่งสลิปทาง LINE</a>` : ''}</div>
  ${qr ? '<p class="hint" style="margin-top:10px">ใช้มือถือเครื่องเดียว: บันทึกรูป QR แล้วเปิดแอปธนาคาร เลือกสแกนจากรูปภาพ</p>' : ''}
  ${S.email && !paid ? `<p class="hint" style="margin-top:6px">หรือส่งอีเมลมาที่ ${esc(S.email)}</p>` : ''}</div></div>`;
  $('cpOrder').onclick = () => copy(orderText(o));
  if (qr) $('saveQr').onclick = () => saveQr(payload, o);
  if (retry) $('reCheck').onclick = () => checkPay(o.no);
  if ($('slipIn')) $('slipIn').onchange = e => sendSlip(o, e.target.files[0]);
  openDlg($('done'));
  watchOrder(o, paid || checking);
}
// ส่งสลิป (ย่อรูปก่อนส่ง)
async function sendSlip(o, file) {
  if (!file) return;
  const box = $('doneBody').querySelector('.slipup'); if (box) box.classList.add('busy');
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    await api({ action: 'slip', no: o.no, key: o.key, image: c.toDataURL('image/jpeg', 0.85) });
    o.slip = true; saveOrder(o); toast('ส่งสลิปแล้ว ร้านจะยืนยันยอดโดยเร็ว'); showOrder(o);
  } catch (err) { toast(err.message || 'ส่งสลิปไม่สำเร็จ'); if (box) box.classList.remove('busy'); }
}
// รอร้านยืนยันยอด: ตรวจสถานะทุก 15 วินาทีขณะเปิดหน้าคำสั่งซื้อ
let watchT;
function watchOrder(o, stop) {
  clearTimeout(watchT);
  if (stop || !SERVER || !o.key || o.total <= 0) return;
  watchT = setTimeout(async () => {
    if (!$('done').open) return;
    try {
      const r = await api({ action: 'track', no: o.no, key: o.key });
      if (r.status !== o.status || (r.files || []).length !== (o.files || []).length) { o.status = r.status; o.files = r.files || []; saveOrder(o); showOrder(o); if (isPaid(o)) toast('ร้านยืนยันยอดแล้ว เปิดไฟล์ได้เลย'); return; }
    } catch { }
    watchOrder(o);
  }, 15000);
}
// บันทึก QR เป็นรูป PNG (พร้อมยอดเงิน) ให้เปิดสแกนจากแกลเลอรีในแอปธนาคาร
function saveQr(payload, o) {
  const q = qrcode(0, 'M'); q.addData(payload); q.make();
  const n = q.getModuleCount(), cell = 10, pad = 40, w = n * cell + pad * 2, c = document.createElement('canvas');
  c.width = w; c.height = w + 70;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(pad + k * cell, pad + r * cell, cell, cell);
  x.font = '600 30px Anuphan, sans-serif'; x.textAlign = 'center'; x.fillText('฿' + baht(o.total) + '  ' + o.no, w / 2, w + 36);
  const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'promptpay-' + o.no + '.png';
  document.body.append(a); a.click(); a.remove();
  toast('บันทึกรูป QR แล้ว เปิดแอปธนาคารเพื่อสแกนจากรูปได้เลย');
}
function copy(text) {
  const ok = () => toast('คัดลอกแล้ว นำไปวางในแชทได้เลย');
  const fallback = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch { toast('คัดลอกไม่สำเร็จ'); } ta.remove(); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
}
let ordPage = 1;
const ORD_SIZE = 4;
function renderOrders(msg = '') {
  const orders = store.get('kjf-orders', []), ordPages = Math.max(1, Math.ceil(orders.length / ORD_SIZE));
  ordPage = Math.min(ordPage, ordPages);
  const ordFrom = (ordPage - 1) * ORD_SIZE;
  const track = API ? `<form class="track" id="trackForm"><b>ติดตามคำสั่งซื้อ</b><span class="hint">ใช้ได้กับคำสั่งซื้อจากทุกเครื่อง</span>
    <div class="two"><label class="sr" for="tNo">เลขคำสั่งซื้อ</label><input id="tNo" placeholder="เลขคำสั่งซื้อ เช่น KJF690101-123456" autocomplete="off"><label class="sr" for="tContact">อีเมลหรือ LINE ที่ใช้สั่งซื้อ</label><input id="tContact" placeholder="อีเมลหรือ LINE ที่ใช้สั่งซื้อ"></div>
    <button class="outline" type="submit">ตรวจสถานะ</button>${msg}</form>` : '';
  $('ordBody').innerHTML = track + (orders.length ? orders.slice(ordFrom, ordFrom + ORD_SIZE).map((o, j) => { const i = ordFrom + j; return `<div class="ord"><header><b>${esc(o.no)}</b><small>${esc(o.at)} · <span class="st">${esc(o.status)}</span></small></header><span>${o.items.map(x => esc(x.name)).join(', ')}</span>
    ${(o.files || []).length ? `<div class="files">${o.files.map(f => `<a class="mlink" href="${esc(f.link)}" target="_blank" rel="noopener">ดาวน์โหลด ${esc(f.name)}</a>`).join('')}</div>` : ''}
    <div class="buy"><span class="price">฿${baht(o.total)}</span><span class="row">${API && o.synced !== false ? `<button type="button" class="ghost" data-sync="${i}">อัปเดตสถานะ</button>` : ''}<button type="button" class="add" data-ord="${i}">${o.total > 0 && !isPaid(o) ? 'ชำระเงิน' : 'ดูรายละเอียด'}</button></span></div></div>`; }).join('') + `<div class="pgwrap" id="ordPager">${PG.bordered({ page: ordPage, pages: ordPages, label: 'หน้าคำสั่งซื้อ' })}</div>` + `<p class="hint" style="padding:0 18px 18px">เก็บไว้ในเบราว์เซอร์เครื่องนี้ ${orders.length} รายการ</p>`
    : '<div class="blank"><p>ยังไม่มีคำสั่งซื้อจากเครื่องนี้</p></div>');
  if ($('ordPager')) PG.bind($('ordPager'), n => { ordPage = n; renderOrders(); $('ordPager').querySelector('[aria-current]')?.focus(); });
  $('ordBody').querySelectorAll('[data-ord]').forEach(b => b.onclick = () => { $('orders').close(); showOrder(orders[+b.dataset.ord]); });
  $('ordBody').querySelectorAll('[data-sync]').forEach(b => b.onclick = async () => {
    const o = orders[+b.dataset.sync]; b.disabled = true; b.textContent = 'กำลังตรวจ...';
    try { const r = await api({ action: 'track', no: o.no, key: o.key, contact: o.buyer.Email || o.buyer.Line }); o.status = r.status; o.files = r.files || []; if (r.slip) o.slip = true; saveOrder(o); renderOrders(); toast('สถานะล่าสุด: ' + r.status); }
    catch (err) { b.disabled = false; b.textContent = 'อัปเดตสถานะ'; toast(err.message); }
  });
  const f = $('trackForm');
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const no = $('tNo').value.trim().toUpperCase(), contact = $('tContact').value.trim();
    if (!no || !contact) return;
    try {
      const r = await api({ action: 'track', no, contact });
      renderOrders(`<div class="tres"><b>${esc(r.no)}</b> · ${esc(r.status)} · ฿${baht(r.total)}${(r.files || []).map(x => `<a class="mlink" href="${esc(x.link)}" target="_blank" rel="noopener">ดาวน์โหลด ${esc(x.name)}</a>`).join('')}</div>`);
    } catch (err) { renderOrders(`<p class="hint err">${esc(err.message)}</p>`); }
  };
}
$('ordersBtn').onclick = () => { ordPage = 1; renderOrders(); openDlg($('orders')); };

// ---------- ท้ายเว็บ ----------
let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }
$('footTag').textContent = S.tagline || '';
$('copy').textContent = `© ${new Date().getFullYear() + 543} ${S.name || 'ครูไทยใจฟู'} · สงวนลิขสิทธิ์สื่อทุกชิ้น`;
const contacts = [
  S.line && (S.lineUrl ? `<a href="${esc(S.lineUrl)}" target="_blank" rel="noopener">LINE ${esc(S.line)}</a>` : 'LINE ' + esc(S.line)),
  S.phone && 'โทร ' + esc(S.phone),
  S.email && esc(S.email),
  S.ownerName && esc(S.ownerName),
  S.address && esc(S.address),
  S.facebook && `<a href="${esc(S.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
].filter(Boolean);
$('contact').innerHTML = (contacts.length ? contacts : ['ใส่ช่องทางติดต่อได้ที่ไฟล์ data.js']).map(c => `<li>${c}</li>`).join('');
if (S.sampleNote === false) $('sampleNote').hidden = true;
document.title = S.name || document.title;

// ---------- แชท popup ----------
// ผู้ช่วยตอบคำถามจากข้อมูลร้านทันที และส่งต่อแอดมินผ่าน Google Sheets (chatApi) หรือ LINE
const chatApi = API;
let chatLog = store.get('kjf-chat', []);
let room = store.get('kjf-room', '');
if (!room) { room = 'R' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); store.set('kjf-room', room); }
let lastRow = store.get('kjf-chat-row', 0), adminMode = store.get('kjf-chat-admin', false), pollT = null;
const QUICK = ['แนะนำสื่อ ป.1', 'ระบบสหกรณ์', 'จ่ายเงินยังไง', 'รับไฟล์ยังไง', 'สถานะคำสั่งซื้อ', 'คุยกับแอดมิน'];
const lineMsgUrl = text => S.line && S.line.startsWith('@') ? `https://line.me/R/oaMessage/${encodeURIComponent(S.line)}/?${encodeURIComponent(text)}` : S.lineUrl || '';
function chatTime(d = new Date()) { const z = n => String(n).padStart(2, '0'); return z(d.getHours()) + ':' + z(d.getMinutes()); }
function pushMsg(m) { m.t = m.t || chatTime(); chatLog.push(m); chatLog = chatLog.slice(-60); store.set('kjf-chat', chatLog); drawMsgs(); }
function miniCard(p) { return `<div class="mini">${cover(p, false)}<div><b>${esc(p.name)}</b>${priceHTML(p)}<div class="mbtn"><button type="button" data-open="${esc(p.id)}">ดูรายละเอียด</button>${p.plans || p.priceFrom ? '' : `<button type="button" data-add="${esc(p.id)}">${minPrice(p) === 0 ? 'รับฟรี' : 'ใส่ตะกร้า'}</button>`}</div></div></div>`; }
function drawMsgs() {
  $('msgs').innerHTML = chatLog.map(m => {
    const who = m.from === 'me' ? 'me' : m.from === 'admin' ? 'admin' : 'bot';
    const tag = who === 'admin' ? '<small class="who">แอดมิน</small>' : '';
    const cards = (m.cards || []).map(byId).filter(Boolean).map(miniCard).join('');
    const links = (m.links || []).map(l => `<a class="mlink" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('');
    const acts = (m.acts || []).map(a => `<button type="button" class="mlink" data-chat="${esc(a.do)}">${esc(a.label)}</button>`).join('');
    return `<div class="msg ${who}">${tag}<p>${esc(m.text).replace(/\n/g, '<br>')}</p>${cards ? `<div class="cards">${cards}</div>` : ''}${links || acts ? `<div class="mlinks">${acts}${links}</div>` : ''}<time>${esc(m.t)}</time></div>`;
  }).join('');
  $('msgs').scrollTop = $('msgs').scrollHeight;
  $('chatQuick').innerHTML = QUICK.map(q => `<button type="button" data-say="${esc(q)}">${esc(q)}</button>`).join('');
  $('chatState').textContent = adminMode ? 'ส่งต่อแอดมินแล้ว · ' + (S.hours || 'ตอบในเวลาทำการ') : 'ผู้ช่วยตอบทันที · แอดมินตอบในเวลาทำการ';
}
const has = (t, ...w) => w.some(x => t.includes(x));
function findProducts(t) {
  const lv = Object.entries({ 'อนุบาล': 'k', 'ป.1': 'p1', 'ป.2': 'p1', 'ป.3': 'p1', 'ป.4': 'p4', 'ป.5': 'p4', 'ป.6': 'p4', 'ม.1': 'm1', 'ม.2': 'm1', 'ม.3': 'm1', 'ม.4': 'm4', 'ม.5': 'm4', 'ม.6': 'm4' }).find(([k]) => t.includes(k));
  const words = t.replace(/แนะนำ|อยากได้|มี|ไหม|มั้ย|ครับ|ค่ะ|คะ|หน่อย|ขอ|ดู|สื่อ|ป\.\d|ม\.\d|อนุบาล/g, ' ').split(/\s+/).filter(w => w.length > 1);
  let list = P.filter(p => (!lv || p.levels.includes(lv[1])) && (!words.length || words.some(w => (p.name + p.short + p.subject + p.details.join('')).includes(w))));
  if (!list.length && lv) list = P.filter(p => p.levels.includes(lv[1]));
  return list.slice(0, 3);
}
function botReply(raw) {
  const t = raw.toLowerCase();
  const sys = P.filter(p => p.cat === 'system');
  if (has(t, 'แอดมิน', 'คนจริง', 'เจ้าหน้าที่', 'ติดต่อร้าน', 'คุยกับร้าน')) return toAdmin();
  if (has(t, 'สถานะ', 'คำสั่งซื้อ', 'ออเดอร์', 'kjf')) {
    const o = store.get('kjf-orders', [])[0];
    if (!o) return { text: 'ยังไม่พบคำสั่งซื้อจากเครื่องนี้ ถ้าสั่งจากเครื่องอื่น พิมพ์เลขคำสั่งซื้อแล้วกด “คุยกับแอดมิน” ได้เลย' };
    return { text: `คำสั่งซื้อล่าสุด ${o.no}\nสถานะ: ${o.status} · ยอด ฿${baht(o.total)}`, acts: [{ label: 'เปิดคำสั่งซื้อ', do: 'order:' + o.no }] };
  }
  if (has(t, 'จ่าย', 'โอน', 'ชำระ', 'ธนาคาร', 'พร้อมเพย์', 'qr', 'ตัดเงิน', 'สลิป')) return { text: 'ชำระได้ 2 แบบ\n1) แอปธนาคาร ตัดเงินอัตโนมัติ (ไทยพาณิชย์ กสิกรไทย กรุงศรี กรุงเทพ กรุงไทย) กดยืนยันในแอป ไม่ต้องส่งสลิป\n2) สแกน QR พร้อมเพย์ ได้ทุกธนาคาร แล้วส่งสลิปให้ร้าน\nเลือกได้ตอนกดสั่งซื้อในตะกร้าค่ะ' };
  if (has(t, 'รับไฟล์', 'ดาวน์โหลด', 'ส่งไฟล์', 'ได้ไฟล์', 'กี่วัน')) return { text: 'ชำระเงินแล้ว ร้านส่งลิงก์ดาวน์โหลดไปที่อีเมลหรือ LINE ที่กรอกไว้ ปกติภายในวันเดียวกันค่ะ' };
  if (has(t, 'ใบเสร็จ', 'ใบกำกับ', 'ในนามโรงเรียน')) return { text: 'ออกใบเสร็จในนามโรงเรียนได้ค่ะ กรอกชื่อโรงเรียนและเขียนในช่องหมายเหตุตอนสั่งซื้อ ร้านจะส่งใบเสร็จพร้อมไฟล์' };
  if (has(t, 'คูปอง', 'ส่วนลด', 'โปร', 'ลดราคา')) { const sale = P.filter(p => p.was).slice(0, 3).map(p => p.id); return { text: 'ใส่รหัสคูปองได้ที่หน้าตะกร้าค่ะ ตอนนี้มีรายการลดราคาอยู่ด้วย', cards: sale }; }
  if (has(t, 'ฟรี')) return { text: 'รายการที่รับได้ฟรีค่ะ', cards: P.filter(p => minPrice(p) === 0).map(p => p.id) };
  if (has(t, 'ทดลอง', 'เดโม', 'demo')) return { text: 'ระบบสหกรณ์ CoopOne ทดลองใช้ได้ทันทีค่ะ ระบบอื่นขอดูตัวอย่างกับแอดมินได้', cards: ['coopone'] };
  if (has(t, 'รายเดือน', 'ลิขสิทธิ์', 'กี่เครื่อง')) return { text: 'ระบบโรงเรียนไม่มีค่ารายเดือน จ่ายครั้งเดียวต่อ 1 โรงเรียน ใช้ได้ทุกเครื่องในโรงเรียนค่ะ' };
  if (has(t, 'ทำเว็บ', 'เว็บไซต์', 'แฟ้มผลงาน', 'จ้าง', 'ตามสั่ง', 'pa', 'วิทยฐานะ')) return { text: 'รับทำเว็บแฟ้มผลงานครู เว็บโรงเรียน และระบบตามสั่งค่ะ', cards: P.filter(p => p.cat === 'service').map(p => p.id), acts: [{ label: 'คุยรายละเอียดกับแอดมิน', do: 'admin' }] };
  if (has(t, 'ระบบ', 'สหกรณ์', 'เช็คชื่อ', 'คะแนน', 'ปพ', 'ออม', 'ห้องสมุด')) { const f = findProducts(t).filter(p => p.cat !== 'material'); return { text: f.length ? 'ระบบที่น่าจะตรงกับที่ต้องการค่ะ' : 'ระบบโรงเรียนที่ร้านมีค่ะ', cards: (f.length ? f : sys.slice(0, 3)).map(p => p.id) }; }
  if (has(t, 'สวัสดี', 'hello', 'hi')) return { text: `สวัสดีค่ะ ยินดีต้อนรับสู่${S.name || 'ร้าน'} ถามเรื่องสื่อ ระบบ หรือการสั่งซื้อได้เลยค่ะ` };
  if (has(t, 'ขอบคุณ')) return { text: 'ยินดีค่ะ ขอให้สอนสนุก ใจฟูทุกวันนะคะ' };
  const f = findProducts(t);
  if (f.length) return { text: 'ลองดูรายการเหล่านี้ค่ะ', cards: f.map(p => p.id) };
  return { text: 'ผู้ช่วยยังตอบเรื่องนี้ไม่ได้ ส่งต่อให้แอดมินไหมคะ', acts: [{ label: 'ส่งต่อแอดมิน', do: 'admin:' + raw }] };
}
function toAdmin(first) {
  adminMode = true; store.set('kjf-chat-admin', true);
  const last = first || [...chatLog].reverse().find(m => m.from === 'me' && !/แอดมิน/.test(m.text))?.text || '';
  const line = lineMsgUrl(`สวัสดีค่ะ สอบถามจากเว็บ (ห้อง ${room})${last ? ': ' + last : ''}`);
  const links = line ? [{ label: 'คุยต่อทาง LINE', href: line }] : [];
  if (chatApi) {
    if (first) sendAdmin(first);
    startPoll();
    return { text: `ส่งต่อแอดมินแล้วค่ะ พิมพ์ข้อความต่อได้เลย แอดมินจะตอบในหน้าต่างนี้ (${S.hours || 'ในเวลาทำการ'})\nทิ้งอีเมลหรือเบอร์โทรไว้ด้วยก็ได้ค่ะ`, links };
  }
  const c = [S.phone && 'โทร ' + S.phone, S.email && 'อีเมล ' + S.email].filter(Boolean).join(' · ');
  if (!links.length && !c) return { text: 'ร้านยังไม่ได้ตั้งค่าช่องทางติดต่อแอดมิน (ตั้งค่าที่ data.js)' };
  return { text: 'ติดต่อแอดมินได้ทางนี้ค่ะ' + (c ? '\n' + c : ''), links };
}
async function sendAdmin(text) {
  try {
    const b = store.get('kjf-buyer', {});
    await fetch(chatApi, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'chat', room, text, name: b.Name || '', contact: b.Email || b.Line || b.Phone || '', page: location.href.split('#')[0] }) });
  } catch { pushMsg({ from: 'bot', text: 'ส่งข้อความถึงแอดมินไม่สำเร็จ ลองใหม่อีกครั้ง หรือคุยทาง LINE ค่ะ' }); }
}
async function poll() {
  if (!chatApi || !adminMode) return;
  try {
    const r = await fetch(chatApi, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'chatPoll', room, after: lastRow }) });
    const j = await r.json();
    (j.replies || []).forEach(m => { pushMsg({ from: 'admin', text: String(m.text) }); lastRow = Math.max(lastRow, m.row); });
    store.set('kjf-chat-row', lastRow);
    if ((j.replies || []).length && $('chat').hidden) $('chatDot').hidden = false;
  } catch {}
}
function startPoll() { clearInterval(pollT); if (chatApi && adminMode) { poll(); pollT = setInterval(poll, $('chat').hidden ? 30000 : 8000); } }
function say(text) {
  text = text.trim(); if (!text) return;
  pushMsg({ from: 'me', text });
  if (adminMode && chatApi && !/^(แนะนำ|จ่ายเงินยังไง|รับไฟล์ยังไง|สถานะคำสั่งซื้อ|ระบบสหกรณ์)/.test(text)) { sendAdmin(text); return; }
  setTimeout(() => pushMsg({ from: 'bot', ...botReply(text) }), 350);
}
function openChat(open) {
  $('chat').hidden = !open; $('chatFab').setAttribute('aria-expanded', open);
  document.body.classList.toggle('chatting', open);
  if (open) {
    $('chatDot').hidden = true;
    if (!chatLog.length) pushMsg({ from: 'bot', text: `สวัสดีค่ะ ${S.name || 'ร้าน'}ยินดีช่วยเลือกสื่อและระบบให้ค่ะ\nเลือกหัวข้อด้านล่าง หรือพิมพ์ถามได้เลย เช่น “ใบงาน ป.1” “จ่ายผ่านแอปธนาคารได้ไหม”` });
    else drawMsgs();
    setTimeout(() => $('chatIn').focus(), 50);
  }
  startPoll();
}
$('chatFab').onclick = () => openChat($('chat').hidden);
$('chatClose').onclick = () => openChat(false);
$('chatForm').onsubmit = e => { e.preventDefault(); say($('chatIn').value); $('chatIn').value = ''; };
$('chat').addEventListener('click', e => {
  const q = e.target.closest('[data-say]'); if (q) return say(q.dataset.say);
  const a = e.target.closest('[data-chat]'); if (!a) return;
  const d = a.dataset.chat;
  if (d.startsWith('order:')) { const o = getOrder(d.slice(6)); if (o) showOrder(o); }
  else if (d.startsWith('admin')) { pushMsg({ from: 'me', text: 'คุยกับแอดมิน' }); pushMsg({ from: 'bot', ...toAdmin(d.slice(6)) }); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chat').hidden && !document.querySelector('dialog[open]')) openChat(false); });
startPoll();

// ---------- ข่าวและโปรโมชัน (โพสจากหน้าแอดมิน) ----------
const POSTS = window.POSTS || [];
function postLink(p) {
  if (!p.link) return '';
  const own = p.link.startsWith('#');
  return `<a class="primary" href="${esc(p.link)}"${own ? '' : ' target="_blank" rel="noopener"'}>${esc(p.link_text || 'ดูรายละเอียด')}</a>`;
}
function openPost(id) {
  const p = POSTS.find(x => String(x.id) === String(id)); if (!p) return;
  $('postTitle').textContent = p.tag || 'ข่าว';
  $('postBody').innerHTML = `<article class="postfull">${p.image ? `<img src="${esc(p.image)}" alt="">` : ''}<div><span class="meta">${esc(p.at || '')}</span><h3>${esc(p.title)}</h3>${String(p.body || '').split(/\n{2,}/).map(t => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}<div class="btns">${postLink(p)}</div></div></article>`;
  const a = $('postBody').querySelector('a[href^="#"]'); if (a) a.addEventListener('click', () => $('postDlg').close());
  openDlg($('postDlg'));
}
if (POSTS.length) {
  $('news').hidden = false;
  $('newsList').innerHTML = POSTS.slice(0, 9).map(p => `<button type="button" class="ncard" data-post="${esc(p.id)}">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : `<span class="nimg">${esc(p.tag || 'ข่าว')}</span>`}<span class="ntxt"><small>${esc(p.tag || 'ข่าว')} · ${esc(String(p.at || '').slice(0, 10))}</small><b>${esc(p.title)}</b><span>${esc(String(p.body || '').slice(0, 110))}${String(p.body || '').length > 110 ? '…' : ''}</span></span></button>`).join('');
  $('newsList').onclick = e => { const b = e.target.closest('[data-post]'); if (b) openPost(b.dataset.post); };
  const pin = POSTS.find(p => p.pinned);
  if (pin && store.get('kjf-annc-x', '') !== String(pin.id) + pin.title) {
    $('annc').hidden = false;
    $('annc').innerHTML = `<div class="wrap"><button type="button" class="alink" data-post="${esc(pin.id)}"><b>${esc(pin.tag || 'ประกาศ')}</b> ${esc(pin.title)} ›</button><button type="button" class="ax" aria-label="ปิดประกาศ">×</button></div>`;
    $('annc').querySelector('.alink').onclick = () => openPost(pin.id);
    $('annc').querySelector('.ax').onclick = () => { $('annc').hidden = true; store.set('kjf-annc-x', String(pin.id) + pin.title); };
  }
}

saveCart(); renderAll(); route();

// ---------- ข่าว: สไลด์พร้อมแถบความคืบหน้า (Progress) ----------
if (POSTS.length) PG.carousel($('newsList'), $('newsPager'), { style: 'progress', label: 'เลื่อนดูข่าว' });

// ---------- ระบบโรงเรียน: Orbit Gallery + จุดบอกตำแหน่ง (Dots) ----------
// การ์ดกลางเด่น การ์ดข้าง ๆ ย่อและจางลงตามระยะห่างจากกึ่งกลาง
sysCar = PG.carousel($('sysGrid'), $('sysPager'), {
  center: true, label: 'เลื่อนดูระบบโรงเรียน',
  onMove(items, box) {
    const mid = box.left + box.width / 2;
    items.forEach(el => {
      const r = el.getBoundingClientRect(), d = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / r.width);
      el.style.setProperty('--s', (1 - d * 0.1).toFixed(3));
      el.style.setProperty('--o', (1 - d * 0.3).toFixed(3));
      el.classList.toggle('focus', d < 0.3);
    });
  },
});
// เปิดหน้ามาแล้วให้การ์ดแรกอยู่กลาง
requestAnimationFrame(() => sysCar.go(1));

// ---------- แถบหมวดเลื่อนได้ (Marquee Rows) ----------
{
  const mats = P.filter(p => p.cat === 'material'), half = Math.ceil(mats.length / 2);
  const chip = (p, dup) => `<button type="button" class="mq-chip" data-open="${esc(p.id)}"${dup ? ' tabindex="-1"' : ''}><i style="background:${esc(p.color || '#e6287a')}"></i>${esc(p.name)}</button>`;
  const quick = [...new Set([...Object.values(LEVELS).filter(l => l !== 'ทุกระดับ'), ...P.filter(p => p.cat === 'material').map(p => p.subject)])];
  const qchip = (t, dup) => `<button type="button" class="mq-chip q" data-q="${esc(t)}"${dup ? ' tabindex="-1"' : ''}>#${esc(t)}</button>`;
  const row = (list, fn, rev) => list.length ? `<div class="mq-row${rev ? ' rev' : ''}"><div class="mq-track">${list.map(x => fn(x, false)).join('')}<span class="mq-dup" aria-hidden="true">${list.map(x => fn(x, true)).join('')}</span></div></div>` : '';
  $('marquee').innerHTML = row(mats.slice(0, half), chip) + row(quick, qchip, true) + row(mats.slice(half), chip);
  $('marqueeBox').hidden = !mats.length;
}

// ---------- จุดเด่นของร้าน (Bento Grid) ----------
{
  const mats = P.filter(p => p.cat === 'material'), sys = P.filter(p => p.cat === 'system'), free = P.filter(p => minPrice(p) === 0 && !p.priceFrom);
  $('btPages').innerHTML = mats.slice(0, 3).map((p, i) => `<span style="--r:${(i - 1) * 7}deg">${samplePage(p, i % 3)}</span>`).join('');
  const lvKeys = Object.keys(LEVELS).filter(k => k !== 'all'), used = lvKeys.filter(k => mats.some(p => p.levels.includes(k) || p.levels.includes('all')));
  const L0 = used.length ? LEVELS[used[0]].split('–')[0] : '', L1 = used.length ? LEVELS[used.at(-1)].replace(/\d–(\d)$/, '$1') : '';
  const lvText = !used.length ? '' : used.length === 1 ? LEVELS[used[0]] : L0 + '–' + L1;
  $('btStats').innerHTML = [[mats.length, 'ชุดสื่อการสอน'], [sys.length, 'ระบบโรงเรียน'], [lvText, 'ระดับชั้น']].filter(x => x[0]).map(([n, l]) => `<div><b${typeof n === 'string' ? ' class="txt"' : ''}>${esc(n)}</b><span>${l}</span></div>`).join('');
  if (bankMode === 'off') { $('btPayTitle').textContent = 'สแกน QR พร้อมเพย์ ยอดตรง'; $('btPayText').textContent = 'ใช้ได้กับทุกธนาคาร แนบสลิปในหน้าคำสั่งซื้อ ร้านยืนยันแล้วรับไฟล์ทันที'; $('btBanks').innerHTML = '<span class="qr">QR</span>'; }
  else $('btBanks').innerHTML = BANKS.map(b => `<span style="background:${b.c};color:${b.t || '#fff'}" title="${esc(b.n)}">${esc(b.a)}</span>`).join('') + '<span class="qr">QR</span>';
  if (free.length) $('btFree').textContent = free.length + ' ชุด';
  else { const low = Math.min(...mats.map(minPrice).filter(n => n > 0)); const f = $('bento').querySelector('.bt-free'); if (isFinite(low)) { f.dataset.q = ''; f.removeAttribute('data-q'); f.onclick = () => { F.sort = 'low'; $('sort').value = 'low'; renderAll(); $('materials').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' }); }; $('btFree').textContent = '฿' + baht(low); f.querySelector('b').textContent = 'ราคาเริ่มต้น'; f.querySelector('.bt-s').textContent = 'เรียงราคาจากน้อยไปมาก'; } else f.hidden = true; }
  const pin = POSTS.find(p => p.pinned) || POSTS[0];
  if (pin) { const t = $('btPromo'); t.href = '#news'; t.querySelector('.bt-k').textContent = pin.tag || 'ข่าว'; t.querySelector('b').textContent = pin.title; t.querySelector('.bt-s').textContent = String(pin.body || '').slice(0, 90); t.onclick = e => { e.preventDefault(); openPost(pin.id); }; t.classList.add('hot'); }
  if (S.hours) $('btHours').textContent = 'ผู้ช่วยตอบทันที แอดมินตอบ ' + S.hours;
  $('btChat').onclick = () => openChat(true);
}

// ---------- ก่อน/หลังใช้ระบบ (Before/After) ----------
{
  const ba = $('baRange');
  if (ba) {
    const set = v => { $('ba').style.setProperty('--x', v + '%'); ba.setAttribute('aria-valuetext', v < 50 ? 'เห็นแบบเดิมมากกว่า' : 'เห็นแบบใช้ระบบมากกว่า'); };
    ba.oninput = e => set(e.target.value); set(ba.value);
    // ลากหรือแตะตรงไหนของภาพก็ได้ (ช่องเลื่อนยังใช้ปุ่มลูกศรบนแป้นพิมพ์ได้)
    const box = $('ba');
    const at = e => { const r = box.getBoundingClientRect(); ba.value = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100))); set(ba.value); };
    box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); box.classList.add('drag'); at(e); e.preventDefault(); ba.focus({ preventScroll: true }); });
    box.addEventListener('pointermove', e => { if (box.classList.contains('drag')) at(e); });
    const end = () => box.classList.remove('drag');
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    const coop = byId('coopone');
    if (!coop) $('baBox').hidden = true;
    else $('baCta').onclick = () => openProduct('coopone');
  }
}
}
