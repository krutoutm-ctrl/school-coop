// ===== ตัวแบ่งหน้าและตัวบอกขั้นตอน ใช้ร่วมกันทั้งหน้าร้าน =====
// pills      1 2 (3) 4 5 … 9       รายการสื่อการสอน
// bordered   ← 1 [2] 3 4 5 →       คำสั่งซื้อของฉัน
// track      ปก 1 2 3 + แถบใต้     ตัวอย่างหน้าในรายละเอียดสินค้า
// dots       « ● ▬ ● »             สไลด์ระบบโรงเรียน (มือถือ)
// progress   ‹ ▬▬▬──  2 / 3 ›     สไลด์ข่าวและโปรโมชัน
// steps      ①─②─③┄④               ขั้นตอนสั่งซื้อ
window.KJFPager = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', first: 'M18 5l-7 7 7 7M11 5l-7 7 7 7', last: 'M6 5l7 7-7 7M13 5l7 7-7 7', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6' };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  const arrow = (to, disabled, label, ic) => `<button type="button" class="pg-arr" data-pg="${to}" ${disabled ? 'disabled' : ''} aria-label="${label}">${svg(ic)}</button>`;
  const num = (n, page, cls = 'pg-n', label = n) => `<button type="button" class="${cls}" data-pg="${n}" aria-label="หน้า ${n}"${n === page ? ' aria-current="page"' : ''}>${label}</button>`;
  const wrap = (kind, label, inner) => `<nav class="pg pg-${kind}" aria-label="${esc(label)}">${inner}</nav>`;

  // 1 … 4 5 6 … 9  (แสดงหน้าแรก หน้าสุดท้าย และรอบหน้าปัจจุบัน)
  function range(page, pages) {
    if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
    const out = [1], a = Math.max(2, Math.min(page - 1, pages - 4)), b = Math.min(pages - 1, Math.max(page + 1, 5));
    if (a > 2) out.push('…');
    for (let i = a; i <= b; i++) out.push(i);
    if (b < pages - 1) out.push('…');
    out.push(pages);
    return out;
  }
  const pills = ({ page, pages, label = 'เปลี่ยนหน้า' }) => pages < 2 ? '' : wrap('pills', label,
    arrow(page - 1, page <= 1, 'หน้าก่อนหน้า', 'prev') + range(page, pages).map(n => n === '…' ? '<span class="pg-gap" aria-hidden="true">…</span>' : num(n, page)).join('') + arrow(page + 1, page >= pages, 'หน้าถัดไป', 'next'));
  const bordered = ({ page, pages, label = 'เปลี่ยนหน้า' }) => pages < 2 ? '' : wrap('bordered', label,
    arrow(page - 1, page <= 1, 'หน้าก่อนหน้า', 'left') + `<span class="pg-box">${range(page, pages).map(n => n === '…' ? '<span class="pg-gap" aria-hidden="true">…</span>' : num(n, page)).join('')}</span>` + arrow(page + 1, page >= pages, 'หน้าถัดไป', 'right'));
  // labels: ชื่อแต่ละหน้า เช่น ['ปก', '1', '2', '3']
  const track = ({ page, labels, label = 'เลือกหน้า' }) => labels.length < 2 ? '' : wrap('track', label,
    arrow(page - 1, page <= 1, 'หน้าก่อนหน้า', 'prev') + `<span class="pg-rail" style="--n:${labels.length};--i:${page - 1}">${labels.map((l, i) => num(i + 1, page, 'pg-t', esc(l))).join('')}<i aria-hidden="true"></i></span>` + arrow(page + 1, page >= labels.length, 'หน้าถัดไป', 'next'));
  const dots = ({ page, pages, label = 'เลื่อนดู' }) => pages < 2 ? '' : wrap('dots', label,
    arrow(1, page <= 1, 'ไปหน้าแรก', 'first') + `<span class="pg-dots">${Array.from({ length: pages }, (_, i) => num(i + 1, page, 'pg-d', '')).join('')}</span>` + arrow(pages, page >= pages, 'ไปหน้าสุดท้าย', 'last'));
  const progress = ({ page, pages, label = 'เลื่อนดู' }) => pages < 2 ? '' : wrap('progress', label,
    arrow(page - 1, page <= 1, 'ก่อนหน้า', 'prev') + `<span class="pg-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${pages}" aria-valuenow="${page}" aria-label="หน้า ${page} จาก ${pages}"><i style="width:${page / pages * 100}%"></i></span><span class="pg-of"><b>${page}</b> / ${pages}</span>` + arrow(page + 1, page >= pages, 'ถัดไป', 'next'));
  // ขั้นตอน: current เริ่มที่ 1, done = ทำครบทุกขั้นแล้ว
  const steps = ({ current, labels, done = false, label = 'ขั้นตอนการสั่งซื้อ' }) => `<ol class="pg-steps" aria-label="${esc(label)}">${labels.map((l, i) => {
    const n = i + 1, st = done || n < current ? 'done' : n === current ? 'now' : 'next';
    return `<li class="${st}"${st === 'now' ? ' aria-current="step"' : ''}><span class="pg-c">${st === 'done' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : n}</span><small>${esc(l)}</small></li>`;
  }).join('')}</ol>`;

  // คลิกและปุ่มลูกศรบนแป้นพิมพ์
  function bind(el, onGo) {
    el.onclick = e => { const b = e.target.closest('[data-pg]'); if (b && !b.disabled && el.contains(b)) onGo(Number(b.dataset.pg)); };
    el.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || !e.target.closest('.pg')) return;
      const cur = el.querySelector('[aria-current="page"]'), bar = el.querySelector('[aria-valuenow]');
      const now = cur ? Number(cur.dataset.pg) : bar ? Number(bar.getAttribute('aria-valuenow')) : 0;
      const max = bar ? Number(bar.getAttribute('aria-valuemax')) : Math.max(0, ...[...el.querySelectorAll('[data-pg]')].map(x => Number(x.dataset.pg)));
      const to = now + (e.key === 'ArrowLeft' ? -1 : 1);
      if (!now || to < 1 || to > max) return;
      e.preventDefault(); onGo(to);
      requestAnimationFrame(() => { const c = el.querySelector('[aria-current="page"]'); if (c) c.focus(); });
    };
  }

  // สไลด์แนวนอน (scroll-snap) พร้อมตัวบอกหน้า: style = dots | progress
  // center: true = ทีละการ์ด วางกึ่งกลาง (Orbit Gallery) และเรียก onMove ให้ปรับขนาดการ์ดรอบ ๆ
  // เมื่อการ์ดแสดงได้ครบในหน้าเดียว ตัวบอกหน้าจะซ่อนเอง
  function carousel(trackEl, navEl, { style = 'dots', label, center = false, onMove } = {}) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const items = () => [...trackEl.children].filter(x => x.offsetParent !== null && !x.classList.contains('empty'));
    const rect = el => el.getBoundingClientRect();
    const per = () => { if (center) return 1; const it = items(); if (!it.length) return 1; const w = rect(it[0]).width; return Math.max(1, Math.round((trackEl.clientWidth + 1) / (w + 1)) || 1); };
    const pageCount = () => trackEl.scrollWidth - trackEl.clientWidth < 4 ? 1 : Math.ceil(items().length / per());
    const current = () => {
      const it = items(); if (!it.length) return 1;
      const tr = rect(trackEl);
      if (center) {
        const mid = tr.left + tr.width / 2; let best = 0, d = Infinity;
        it.forEach((n, i) => { const r = rect(n), x = Math.abs(r.left + r.width / 2 - mid); if (x < d) { d = x; best = i; } });
        return best + 1;
      }
      if (trackEl.scrollLeft >= trackEl.scrollWidth - trackEl.clientWidth - 4) return pageCount();
      let idx = 0; it.forEach((n, i) => { if (rect(n).left <= tr.left + 8) idx = i; });
      return Math.min(pageCount(), Math.floor(idx / per()) + 1);
    };
    let last = '';
    const render = () => {
      if (onMove) onMove(items(), rect(trackEl));
      const pages = pageCount(), page = current(), key = pages + ':' + page;
      if (key === last) return; last = key;
      navEl.innerHTML = (style === 'progress' ? progress : dots)({ page, pages, label });
      navEl.hidden = pages < 2;
    };
    const go = n => {
      const it = items(), target = it[Math.min(it.length - 1, (Math.max(1, n) - 1) * per())];
      if (!target) return;
      const off = rect(target).left - rect(trackEl).left + trackEl.scrollLeft;
      const left = center ? off - (trackEl.clientWidth - rect(target).width) / 2 : off - parseFloat(getComputedStyle(trackEl).paddingLeft || 0);
      trackEl.scrollTo({ left, behavior: reduce.matches ? 'auto' : 'smooth' });
    };
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
    trackEl.addEventListener('scroll', later, { passive: true });
    addEventListener('resize', () => { last = ''; later(); });
    // การ์ดด้านข้าง: คลิกแรกเลื่อนมากลาง (ไม่กดปุ่มในการ์ด) การ์ดกลางกดปุ่มได้ตามปกติ
    trackEl.addEventListener('click', e => {
      if (!center || e.detail === 0) return; // e.detail 0 = กดด้วยแป้นพิมพ์ ให้ทำงานตามปกติ
      let card = e.target; while (card && card.parentElement !== trackEl) card = card.parentElement;
      const i = items().indexOf(card);
      if (i >= 0 && i + 1 !== current()) { e.preventDefault(); e.stopPropagation(); go(i + 1); }
    }, true);
    bind(navEl, go);
    render();
    return { refresh: () => { last = ''; render(); }, go };
  }

  return { range, pills, bordered, track, dots, progress, steps, bind, carousel };
})();
