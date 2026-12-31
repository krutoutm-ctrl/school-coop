// ===== ครูไทยใจฟู — หน้าร้าน =====
{
const S = window.SHOP || {};
const P = window.PRODUCTS || [];
const $ = id => document.getElementById(id);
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
const lineOf = x => { const p = byId(x.id); const pl = p.plans ? p.plans[x.plan || 0] : null; return { p, name: p.name + (pl ? ` (${pl.n})` : ''), price: pl ? pl.p : p.price }; };
const inCart = id => cart.some(x => x.id === id);
function totals() {
  const sub = cart.reduce((s, x) => s + lineOf(x).price, 0);
  const pct = (S.coupons || {})[coupon] || 0;
  const disc = Math.round(sub * pct) / 100;
  return { sub, pct, disc, total: Math.max(0, sub - disc) };
}
function saveCart() { store.set('kjf-cart', cart); store.set('kjf-coupon', coupon); $('cartCount').textContent = cart.length; }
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
let query = '';
const match = p => !query || (p.name + ' ' + p.short + ' ' + p.subject + ' ' + p.levels.map(l => LEVELS[l]).join(' ') + ' ' + (p.details || []).join(' ')).toLowerCase().includes(query.toLowerCase());
function renderAll() {
  let mats = P.filter(p => p.cat === 'material' && match(p) && (!F.lv || p.levels.includes(F.lv) || p.levels.includes('all')) && (!F.subj || p.subject === F.subj));
  if (F.sort === 'low') mats.sort((a, b) => minPrice(a) - minPrice(b));
  if (F.sort === 'high') mats.sort((a, b) => minPrice(b) - minPrice(a));
  if (F.sort === 'new') mats.sort((a, b) => (b.badge === 'ใหม่') - (a.badge === 'ใหม่'));
  $('matGrid').innerHTML = mats.map(matCard).join('');
  $('matEmpty').hidden = mats.length > 0;
  const sys = P.filter(p => p.cat === 'system' && match(p));
  $('sysGrid').innerHTML = sys.length ? sys.map(sysCard).join('') : '<p class="empty">ไม่พบระบบที่ตรงกับการค้นหา</p>';
  const svc = P.filter(p => p.cat === 'service' && match(p));
  $('svcGrid').innerHTML = svc.length ? svc.map(svcCard).join('') : '<p class="empty">ไม่พบบริการที่ตรงกับการค้นหา</p>';
  $('levels').innerHTML = [['', 'ทุกระดับชั้น'], ...Object.entries(LEVELS).filter(([k]) => k !== 'all')].map(([k, v]) => `<button type="button" data-lv="${k}" aria-pressed="${F.lv === k}">${v}</button>`).join('');
  store.set('kjf-filter', F);
}
const subjects = [...new Set(P.filter(p => p.cat === 'material').map(p => p.subject))];
$('subj').innerHTML += subjects.map(s => `<option>${esc(s)}</option>`).join('');
$('subj').value = F.subj; $('sort').value = F.sort;
$('subj').onchange = e => { F.subj = e.target.value; renderAll(); };
$('sort').onchange = e => { F.sort = e.target.value; renderAll(); };
$('clearF').onclick = () => { F.lv = ''; F.subj = ''; query = ''; $('q').value = ''; $('subj').value = ''; renderAll(); };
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
  $('pdBody').innerHTML = `<div class="pdgrid"><div><div class="cover">${cover(p)}</div>${p.cat === 'material' ? `<div class="thumbs" aria-label="ตัวอย่างหน้า">${[0, 1, 2].map(i => samplePage(p, i)).join('')}</div>` : ''}</div>
  <div><span class="meta">${esc(p.subject)} · ${p.levels.map(l => LEVELS[l]).join(', ')}</span><h3 id="pdName">${esc(p.name)}</h3><p style="margin-top:8px;color:var(--sub)">${esc(p.short)}</p>
  <dl class="specs"><dt>รูปแบบ</dt><dd>${esc(p.format)}</dd><dt>${p.cat === 'material' ? 'จำนวน' : 'ขอบเขต'}</dt><dd>${esc(p.pages)}</dd></dl>
  <b>${p.cat === 'material' ? 'ในชุดนี้มี' : 'ความสามารถ'}</b><ul>${p.details.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
  ${plans}
  <div class="pdbuy">${plans ? '' : priceHTML(p)}${isSvcQuote ? '' : `<button type="button" class="primary" id="pdAdd">${cur ? 'อัปเดตตะกร้า' : (minPrice(p) === 0 ? 'รับฟรี' : 'ใส่ตะกร้า')}</button>`}${demoBtn(p)}${isSvcQuote ? contact || `<span class="hint">ติดต่อร้านเพื่อประเมินราคา${S.phone ? ' โทร ' + esc(S.phone) : ''}</span>` : ''}</div></div></div>`;
  const b = $('pdAdd');
  if (b) b.onclick = () => { const r = $('pdBody').querySelector('input[name=plan]:checked'); add(p.id, r ? +r.value : 0); $('pd').close(); };
  openDlg($('pd'));
  if (location.hash !== '#p-' + id) history.replaceState(null, '', '#p-' + id);
}
$('pd').addEventListener('close', () => { if (location.hash.startsWith('#p-')) history.replaceState(null, '', location.pathname + location.search); });
function route() { const h = location.hash.slice(1); if (h.startsWith('p-')) openProduct(h.slice(2)); }
addEventListener('hashchange', route);

// ตะกร้า
function renderCart() {
  const t = totals();
  if (!cart.length) { $('cartBody').innerHTML = `<div class="blank"><p>ยังไม่มีสินค้าในตะกร้า</p><button type="button" class="primary" data-close>เลือกสื่อการสอน</button></div>`; return; }
  $('cartBody').innerHTML = `<div class="items">${cart.map(x => { const l = lineOf(x); return `<div class="it">${cover(l.p, false)}<div><b>${esc(l.name)}</b><small>${esc(l.p.format)}</small></div><div style="text-align:right"><b>${l.price ? '฿' + baht(l.price) : 'ฟรี'}</b><button type="button" class="rm" data-rm="${esc(x.id)}">ลบ</button></div></div>`; }).join('')}</div>
  <div class="cfoot"><form class="coupon" id="cpForm"><label class="sr" for="cp">รหัสคูปอง</label><input id="cp" placeholder="รหัสคูปองส่วนลด" value="${esc(coupon)}" autocomplete="off"><button class="outline" type="submit">ใช้คูปอง</button></form>
  <div class="sumrow"><span>รวม ${cart.length} รายการ</span><span>฿${baht(t.sub)}</span></div>
  ${t.pct ? `<div class="sumrow disc"><span>คูปอง ${esc(coupon)} ลด ${t.pct}%</span><span>−฿${baht(t.disc)}</span></div>` : ''}
  <div class="sumrow tot"><span>ยอดชำระ</span><span>฿${baht(t.total)}</span></div>
  <button type="button" class="primary" id="toCo">สั่งซื้อ</button></div>`;
  $('cpForm').onsubmit = e => {
    e.preventDefault(); const v = $('cp').value.trim();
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
function openCheckout() { $('cart').close(); $('coSum').innerHTML = sumHTML(totals()); $('coHint').classList.remove('err'); openDlg($('co')); }
function localStamp(d = new Date()) { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }
function newOrderNo() { const d = new Date(), z = n => String(n).padStart(2, '0'); return 'KJF' + String(d.getFullYear() + 543).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + '-' + String(Math.floor(Math.random() * 9000) + 1000); }
$('coForm').onsubmit = e => {
  e.preventDefault();
  if (!cart.length) return;
  const v = k => $('b' + k).value.trim();
  if (!v('Email') && !v('Line')) { $('coHint').classList.add('err'); $('bEmail').focus(); return; }
  const b = { Name: v('Name'), School: v('School'), Email: v('Email'), Line: v('Line'), Phone: v('Phone') };
  store.set('kjf-buyer', b);
  const t = totals();
  const order = { no: newOrderNo(), at: localStamp(), buyer: b, note: v('Note'), items: cart.map(x => { const l = lineOf(x); return { id: x.id, name: l.name, price: l.price }; }), coupon: t.pct ? coupon : '', discount: t.disc, total: t.total, status: t.total > 0 ? 'รอชำระเงิน' : 'รอรับไฟล์' };
  const orders = store.get('kjf-orders', []); orders.unshift(order); store.set('kjf-orders', orders.slice(0, 30));
  if (S.orderWebhook) fetch(S.orderWebhook, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(order) }).catch(() => {});
  cart = []; coupon = ''; saveCart(); renderAll();
  $('bNote').value = '';
  $('co').close();
  showOrder(order);
};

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
function showOrder(o) {
  const payload = o.total > 0 && S.promptpay ? promptpayPayload(S.promptpay, o.total) : '';
  const qr = payload ? qrSVG(payload) : '';
  const left = o.total <= 0
    ? `<div class="noqr"><div><b style="color:var(--ink)">ไม่ต้องชำระเงิน</b><p>ร้านจะส่งไฟล์ให้ทางอีเมลหรือ LINE ที่ให้ไว้</p></div></div>`
    : qr ? `<div class="qrbox"><div class="pp">PromptPay</div>${qr}<div class="amt">฿${baht(o.total)}</div><small>${esc(S.promptpayName || S.name)}</small></div>`
      : `<div class="noqr"><p>ร้านยังไม่ได้ตั้งค่าเลขพร้อมเพย์<br>โปรดติดต่อร้านเพื่อรับช่องทางชำระเงิน</p></div>`;
  $('doneBody').innerHTML = `<div class="paid">${left}<div><span class="meta">เลขคำสั่งซื้อ</span><div class="ono">${esc(o.no)}</div>
  <ul class="olist">${o.items.map(i => `<li><span>${esc(i.name)}</span><span>${i.price ? '฿' + baht(i.price) : 'ฟรี'}</span></li>`).join('')}${o.discount ? `<li><span>ส่วนลด</span><span>−฿${baht(o.discount)}</span></li>` : ''}<li><b>ยอดชำระ</b><b>฿${baht(o.total)}</b></li></ul>
  <p style="color:var(--sub)">${o.total > 0 ? 'สแกน QR ด้วยแอปธนาคาร แล้วส่งสลิปพร้อมเลขคำสั่งซื้อให้ร้าน' : 'ส่งเลขคำสั่งซื้อให้ร้านเพื่อรับไฟล์'}${S.line ? ' ทาง LINE ' + esc(S.line) : ''}</p>
  <div class="btns"><button type="button" class="outline" id="cpOrder">คัดลอกรายละเอียด</button>${S.lineUrl ? `<a class="primary" href="${esc(S.lineUrl)}" target="_blank" rel="noopener">ส่งสลิปทาง LINE</a>` : ''}</div>
  ${S.email ? `<p class="hint" style="margin-top:10px">หรือส่งอีเมลมาที่ ${esc(S.email)}</p>` : ''}</div></div>`;
  $('cpOrder').onclick = () => copy(orderText(o));
  openDlg($('done'));
}
function copy(text) {
  const ok = () => toast('คัดลอกแล้ว นำไปวางในแชทได้เลย');
  const fallback = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch { toast('คัดลอกไม่สำเร็จ'); } ta.remove(); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
}
$('ordersBtn').onclick = () => {
  const orders = store.get('kjf-orders', []);
  $('ordBody').innerHTML = orders.length ? orders.map((o, i) => `<div class="ord"><header><b>${esc(o.no)}</b><small>${esc(o.at)} · ${esc(o.status)}</small></header><span>${o.items.map(x => esc(x.name)).join(', ')}</span><div class="buy"><span class="price">฿${baht(o.total)}</span><button type="button" class="add" data-ord="${i}">${o.total > 0 ? 'ดู QR ชำระเงิน' : 'ดูรายละเอียด'}</button></div></div>`).join('') + '<p class="hint" style="padding:0 18px 18px">รายการนี้เก็บไว้ในเบราว์เซอร์เครื่องนี้เท่านั้น</p>'
    : '<div class="blank"><p>ยังไม่มีคำสั่งซื้อจากเครื่องนี้</p></div>';
  $('ordBody').querySelectorAll('[data-ord]').forEach(b => b.onclick = () => { $('orders').close(); showOrder(orders[+b.dataset.ord]); });
  openDlg($('orders'));
};

// ---------- ท้ายเว็บ ----------
let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }
$('footTag').textContent = S.tagline || '';
$('copy').textContent = `© ${new Date().getFullYear() + 543} ${S.name || 'ครูไทยใจฟู'} · สงวนลิขสิทธิ์สื่อทุกชิ้น`;
const contacts = [
  S.line && (S.lineUrl ? `<a href="${esc(S.lineUrl)}" target="_blank" rel="noopener">LINE ${esc(S.line)}</a>` : 'LINE ' + esc(S.line)),
  S.phone && 'โทร ' + esc(S.phone),
  S.email && esc(S.email),
  S.facebook && `<a href="${esc(S.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
].filter(Boolean);
$('contact').innerHTML = (contacts.length ? contacts : ['ใส่ช่องทางติดต่อได้ที่ไฟล์ data.js']).map(c => `<li>${c}</li>`).join('');
if (S.sampleNote === false) $('sampleNote').hidden = true;
document.title = S.name || document.title;

saveCart(); renderAll(); route();
}
