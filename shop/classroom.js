// ===== ตัวการ์ตูนห้องเรียน: ครู นักเรียน และภาพปกสินค้า (SVG ล้วน ไม่ใช้ไฟล์รูป) =====
window.KJFArt = (() => {
  const K = '#3a1c2c'; // สีเส้นขอบการ์ตูน
  const L = (w = 4) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const SKIN = { a: ['#ffdcc2', '#f6bf9f'], b: ['#f2c094', '#dca070'], c: ['#d99a6c', '#bd7c50'] };

  // หน้ายิ้ม ใช้ได้ทั้งคนและสิ่งของ
  const face = (x, y, s = 1, mood = 'smile') => {
    const eye = mood === 'happy'
      ? `<path d="M-19 1q5-8 10 0M9 1q5-8 10 0" fill="none" ${L(3.6)}/>`
      : `<g class="blink"><ellipse cx="-14" cy="0" rx="4.4" ry="5.6" fill="${K}"/><ellipse cx="14" cy="0" rx="4.4" ry="5.6" fill="${K}"/><circle cx="-12.4" cy="-2" r="1.7" fill="#fff"/><circle cx="15.6" cy="-2" r="1.7" fill="#fff"/></g>`;
    const mouth = mood === 'open' || mood === 'happy' ? `<path d="M-8 8h16q-1 12-8 12t-8-12z" fill="#c2334f" ${L(3)}/><path d="M-4 17q4-4 8 0-4 4-8 0z" fill="#ff9db0"/>` : `<path d="M-7 9q7 8 14 0" fill="none" ${L(3.2)}/>`;
    return `<g transform="translate(${x} ${y}) scale(${s})">${eye}<ellipse cx="-25" cy="10" rx="6.5" ry="4.2" fill="#ff8fae" opacity=".75"/><ellipse cx="25" cy="10" rx="6.5" ry="4.2" fill="#ff8fae" opacity=".75"/>${mouth}</g>`;
  };

  const HAIR = {
    short: c => ['', `<path d="M52 92C42 34 76 24 104 26c34 2 52 24 44 66-5-8-8-14-9-22-16 2-32-2-44-12-6 12-20 18-34 20-3 4-6 8-9 14z" fill="${c}" ${L()}/>`],
    spiky: c => ['', `<path d="M52 90C46 66 50 52 58 44l-6-14 20 4 6-16 16 12 14-14 8 16 20-6-4 18c12 10 20 26 16 46-5-6-8-12-9-20-24 4-54 4-78 0-2 8-5 14-9 20z" fill="${c}" ${L()}/>`],
    bob: c => [`<path d="M44 84C40 40 70 22 100 22s60 18 56 62c0 18 2 32 6 42-20 8-104 8-124 0 4-10 6-24 6-42z" fill="${c}" ${L()}/>`,
      `<path d="M55 84c-4-34 18-50 45-50s49 16 45 50c-3-6-5-10-6-16-26 4-52 4-78 0-1 6-3 10-6 16z" fill="${c}" ${L()}/>`],
    tails: c => [`<path d="M50 74C22 62 12 92 24 122c10 6 24-2 30-18zM150 74c28-12 38 18 26 48-10 6-24-2-30-18z" fill="${c}" ${L()}/><circle cx="100" cy="76" r="53" fill="${c}" ${L()}/>`,
      `<path d="M53 86C46 48 72 32 100 32s54 16 47 54c-10-6-18-16-22-28-16 14-44 20-58 12-4 6-8 12-14 16z" fill="${c}" ${L()}/><g fill="#ff5f95" ${L(3.4)}><path d="M44 74l-15-9v19zM44 74l12-12 2 19z"/><path d="M156 74l15-9v19zM156 74l-12-12-2 19z"/></g>`],
    hijab: c => [`<path d="M40 86C38 40 68 20 100 20s62 20 60 66c0 26 10 44 14 62H26c4-18 14-36 14-62z" fill="${c}" ${L()}/>`, ''],
  };

  // นักเรียนนั่งโต๊ะ หันหน้าเข้าหาคนดู
  function kid({ hair = 'short', hc = '#3b2a2a', skin = 'a', mood = 'smile', raise = false, girl = false, prop = 'book', desk = true, cls = '' } = {}) {
    const [sk, sd] = SKIN[skin], [back, front] = HAIR[hair](hair === 'hijab' ? '#fff' : hc);
    const props = {
      book: `<path d="M62 182q20-12 38 0 18-12 38 0v-26q-20-10-38 2-18-12-38-2z" fill="#fff" ${L(3.6)}/><path d="M100 158v24" ${L(3)}/><path d="M71 164q11-4 20 2M71 172q11-4 20 2M109 166q11-6 20-2M109 174q11-6 20-2" fill="none" stroke="#8fc9ec" stroke-width="2.6" stroke-linecap="round"/>`,
      apple: `<path d="M150 184c-10 0-15-8-15-16s7-12 15-9c8-3 15 1 15 9s-5 16-15 16z" fill="#ff5a5f" ${L(3.4)}/><path d="M150 159q0-7 6-10" fill="none" ${L(3)}/>`,
      pencils: `<g ${L(3.2)}><path d="M40 160l5-26 5 26z" fill="#ffd34d"/><path d="M50 160l8-22 3 23z" fill="#5bb8f0"/><rect x="35" y="156" width="28" height="28" rx="4" fill="#ff8fb8"/></g>`,
      laptop: `<g ${L(3.6)}><path d="M64 184l-6-36q0-4 4-4h76q4 0 4 4l-6 36z" fill="#e9e6f2"/></g><path d="M100 170c-7-5-9-8-9-11a4.5 4.5 0 0 1 9-1.5 4.5 4.5 0 0 1 9 1.5c0 3-2 6-9 11z" fill="#ff5f95"/>`,
    };
    const arm = raise ? `<g class="wave"><path d="M140 158q22-18 24-56" fill="none" stroke="${K}" stroke-width="25" stroke-linecap="round"/><path d="M140 158q22-18 24-56" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/><path d="M164 102v-14" stroke="${K}" stroke-width="24" stroke-linecap="round"/><path d="M164 104v-16" stroke="${sk}" stroke-width="16" stroke-linecap="round"/><path d="M158 82v-9M164 80v-11M170 82v-9" stroke="${K}" stroke-width="10" stroke-linecap="round"/><path d="M158 84v-11M164 84v-13M170 84v-11" stroke="${sk}" stroke-width="4.6" stroke-linecap="round"/></g>` : '';
    const neck = girl ? `<path d="M100 146l-17-8v18zM100 146l17-8v18z" fill="#2f4f9e" ${L(3.2)}/><circle cx="100" cy="147" r="4.5" fill="#2f4f9e" ${L(3)}/>` : `<path d="M86 136l14 14 14-14" fill="none" ${L(3.4)}/>`;
    return `<svg class="kid ${cls}" viewBox="0 0 200 226" aria-hidden="true">${back}${arm}
      <path d="M44 196c0-44 18-60 56-60s56 16 56 60z" fill="#fff" ${L()}/><path d="M144 196c0-22-3-36-9-45 14 8 21 22 21 45z" fill="#dfe6f3"/>
      ${hair === 'hijab' ? `<path d="M58 128q42 34 84 0l12 32q-54 26-108 0z" fill="#fff" ${L()}/>` : `<path d="M88 122h24v14q-12 10-24 0z" fill="${sd}"/>${neck}`}
      ${hair === 'hijab' ? '' : `<circle cx="54" cy="92" r="9" fill="${sk}" ${L()}/><circle cx="146" cy="92" r="9" fill="${sk}" ${L()}/>`}
      <path d="M100 44c32 0 46 20 46 44s-18 44-46 44-46-20-46-44 14-44 46-44z" fill="${sk}" ${L()}/>${face(100, 96, 1, mood)}${front}
      ${desk ? `${props[prop] || ''}<rect x="24" y="200" width="12" height="40" fill="#c97f3e" ${L()}/><rect x="164" y="200" width="12" height="40" fill="#c97f3e" ${L()}/><rect x="8" y="184" width="184" height="18" rx="6" fill="#f7b76a" ${L()}/><path d="M18 190h120" stroke="#ffdca6" stroke-width="3.4" stroke-linecap="round"/>` : ''}</svg>`;
  }

  // ครูใจฟู ถือไม้ชี้กระดาน
  const teacherHead = `<circle cx="150" cy="34" r="24" fill="#4a2c2a" ${L()}/><path d="M96 92C92 44 120 32 150 32s58 12 54 60c0 14-4 24-8 30h-92c-4-6-8-16-8-30z" fill="#4a2c2a" ${L()}/>
      <path d="M140 128h22v18q-11 9-22 0z" fill="#f6bf9f" ${L()}/><circle cx="106" cy="98" r="8" fill="#ffdcc2" ${L()}/><circle cx="196" cy="98" r="8" fill="#ffdcc2" ${L()}/>
      <path d="M151 54c31 0 45 20 45 43s-17 41-45 41-45-18-45-41 14-43 45-43z" fill="#ffdcc2" ${L()}/>
      ${face(151, 100, .98, 'open')}<g fill="none" ${L(3)}><circle cx="137" cy="100" r="12.5"/><circle cx="165" cy="100" r="12.5"/><path d="M149.5 99h3"/></g>
      <path d="M103 90c-2-32 20-44 48-44s50 12 48 44c-16-4-28-14-34-28-14 16-38 26-62 28z" fill="#4a2c2a" ${L()}/>
      <path d="M170 26l17-10v20zM170 26l-15-9 1 19z" fill="#ff5f95" ${L(3.4)}/>`;
  const teacher = () => `<svg class="teacher" viewBox="0 0 270 440" aria-hidden="true">
      <path d="M128 360v56M174 360v56" stroke="${K}" stroke-width="24" stroke-linecap="round"/><path d="M128 360v56M174 360v56" stroke="#ffdcc2" stroke-width="16" stroke-linecap="round"/>
      <path d="M108 432q-2-18 20-18 12 0 12 18zM162 432q0-18 12-18 22 0 20 18z" fill="#3a5bb0" ${L()}/>
      <path d="M100 262h102l16 112q-67 18-134 0z" fill="#3a5bb0" ${L()}/><path d="M130 268l-8 110M172 268l8 110" stroke="#2c478f" stroke-width="4" stroke-linecap="round"/>
      <g class="point"><path d="M108 176q-34 20-58-8" fill="none" stroke="${K}" stroke-width="32" stroke-linecap="round"/><path d="M108 176q-34 20-58-8" fill="none" stroke="#ff86b2" stroke-width="24" stroke-linecap="round"/><path d="M52 172L8 84" stroke="${K}" stroke-width="11" stroke-linecap="round"/><path d="M52 172L8 84" stroke="#f7b76a" stroke-width="4.5" stroke-linecap="round"/><circle cx="8" cy="82" r="7" fill="#ffd34d" ${L(3.4)}/><circle cx="48" cy="164" r="13" fill="#ffdcc2" ${L()}/></g>
      <path d="M98 270c-6-50-4-88 14-116q38-20 78 0c18 28 20 66 14 116q-53 14-106 0z" fill="#ff86b2" ${L()}/><path d="M196 262c5-40 2-74-12-102 8 2 12 6 16 14 8 28 8 60 4 90z" fill="#f0629a"/>
      <path d="M130 146l20 22 21-22 10 12-31 30-30-30z" fill="#fff" ${L(3.6)}/><path d="M128 232c-10-7-13-11-13-16a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 5-3 9-13 16z" fill="#fff" ${L(3)}/>
      <path d="M194 178q34 34 0 62" fill="none" stroke="${K}" stroke-width="30" stroke-linecap="round"/><path d="M194 178q34 34 0 62" fill="none" stroke="#ff86b2" stroke-width="22" stroke-linecap="round"/>
      <g ${L()}><rect x="150" y="222" width="52" height="66" rx="6" fill="#ffd34d" transform="rotate(-8 176 255)"/></g><path d="M162 244l24-3M163 256l18-2" ${L(3.2)}/><circle cx="194" cy="242" r="12" fill="#ffdcc2" ${L()}/>
      ${teacherHead}</svg>`;
  const teacherIcon = () => `<svg viewBox="84 4 134 148" aria-hidden="true">${teacherHead}</svg>`;

  // ---------- ภาพปกสินค้า ----------
  const shade = (hex, amt) => { const n = parseInt(hex.slice(1), 16), ch = s => Math.max(0, Math.min(255, ((n >> s) & 255) + amt)); return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0'); };
  const sh = (d, t = '') => `<g fill="${K}" opacity=".22" transform="translate(7 8)">${d}</g>`;
  const box = (x, y, w, h, r, f, rot = 0) => { const t = rot ? ` transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"` : ''; return `<rect x="${x + 7}" y="${y + 8}" width="${w}" height="${h}" rx="${r}" fill="${K}" opacity=".22"${t}/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${L()}${t}/>`; };
  const bar = (x, y, w, f = '#d9dbe8', h = 7) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${f}"/>`;
  const pencil = (x, y, rot, c = '#ffd34d') => `<g transform="translate(${x} ${y}) rotate(${rot})" ${L(3.6)}><path d="M-10-58h20v76l-10 22-10-22z" fill="${c}"/><path d="M-10 18h20l-10 22z" fill="#ffe3c2"/><path d="M-4 31h8l-4 9z" fill="${K}"/><path d="M-10-58v-8q0-8 10-8t10 8v8z" fill="#ff8fb8"/><path d="M-3-56v70" stroke="#fff" opacity=".7"/></g>`;
  const mono = 'font-family="Mali,Mitr,sans-serif" font-weight="700"';
  const ART = {
    sheet: c => box(158, 26, 128, 178, 10, shade(c, 90), 9) + `<g transform="rotate(-5 176 124)">${box(112, 30, 132, 182, 10, '#fff')}<rect x="128" y="46" width="62" height="15" rx="7.5" fill="${c}"/>${face(178, 96, 1.050, 'happy')}${bar(130, 136, 96)}${bar(130, 154, 78)}${bar(130, 172, 88)}<path d="M212 184l7 7 13-15" fill="none" stroke="#10a56f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>` + pencil(300, 142, 18),
    slides: c => `<path d="M200 184v24M150 222l50-20 50 20" fill="none" ${L(7)}/>` + box(84, 34, 232, 152, 12, '#fff') + `<rect x="76" y="26" width="248" height="18" rx="9" fill="#f7b76a" ${L()}/>${face(150, 108, 1.150)}<g ${L(3.6)}><rect x="214" y="122" width="20" height="42" rx="4" fill="${shade(c, 70)}"/><rect x="242" y="98" width="20" height="66" rx="4" fill="${c}"/><rect x="270" y="74" width="20" height="90" rx="4" fill="#ffd34d"/></g>${bar(112, 156, 78)}`,
    game: c => ['A', 'B', 'C'].map((l, i) => `<g transform="rotate(${-17 + i * 17} 200 250)">${box(150, 34, 100, 142, 14, '#fff')}<rect x="162" y="46" width="76" height="76" rx="10" fill="${['#ffd34d', shade(c, 90), '#8fe0b8'][i]}" ${L(3.4)}/>${i === 1 ? face(200, 78, .95, 'happy') : ''}<text x="200" y="${i === 1 ? 160 : 101}" text-anchor="middle" ${mono} font-size="${i === 1 ? 34 : 46}" fill="${K}">${l}</text>${i === 1 ? '' : bar(172, 142, 56)}</g>`).join(''),
    exam: c => `<g transform="rotate(-3 200 120)">${box(118, 22, 164, 194, 10, '#fff')}<rect x="134" y="38" width="76" height="14" rx="7" fill="${c}"/>${face(168, 82, .9)}${[0, 1, 2, 3].map(i => `<circle cx="146" cy="${124 + i * 23}" r="0"/>` + [0, 1, 2, 3].map(j => `<circle cx="${150 + j * 33}" cy="${124 + i * 23}" r="8.5" fill="${(i * 3 + j) % 4 === 1 ? K : '#fff'}" ${L(3)}/>`).join('')).join('')}</g><text x="226" y="92" ${mono} font-size="42" fill="#e5304f" transform="rotate(-10 246 76)">A+</text>` + pencil(316, 150, 22, '#8fd3f4'),
    plan: c => box(116, 30, 168, 188, 14, shade(c, -30)) + `<rect x="130" y="48" width="140" height="156" rx="8" fill="#fff" ${L(3.6)}/><rect x="166" y="18" width="68" height="28" rx="10" fill="#ffd34d" ${L()}/>${face(200, 82, .9, 'happy')}${[0, 1, 2].map(i => `<rect x="146" y="${116 + i * 28}" width="20" height="20" rx="5" fill="${i < 2 ? '#8fe0b8' : '#fff'}" ${L(3.2)}/>${i < 2 ? `<path d="M151 ${126 + i * 28}l4 4 8-9" fill="none" ${L(3.2)}/>` : ''}${bar(178, 123 + i * 28, 74 - i * 14)}`).join('')}`,
    poster: c => `<path d="M10 20Q200 74 390 20" fill="none" ${L(4)}/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const x = 34 + i * 47, y = 24 + Math.sin((i + .3) / 7.6 * Math.PI) * 22; return `<path d="M${x - 17} ${y}h34l-17 32z" fill="${['#fff', '#ffd34d', '#8fd3f4', '#8fe0b8'][i % 4]}" ${L(3.4)}/>`; }).join('')}` + box(106, 92, 188, 126, 14, '#fff') + `<text x="200" y="146" text-anchor="middle" ${mono} font-size="42" fill="${c}" stroke="${K}" stroke-width="1.5">ก–ฮ</text>${face(200, 176, .95, 'happy')}<path d="M116 100l12 10M284 100l-12 10" ${L(4)}/>`,
    system: c => box(84, 30, 232, 158, 14, '#4a4160') + `<rect x="98" y="44" width="204" height="130" rx="6" fill="#fff" ${L(3)}/><path d="M98 50q0-6 6-6h46v130h-46q-6 0-6-6z" fill="${c}"/>${[0, 1, 2, 3].map(i => bar(108, 60 + i * 20, 32 - (i % 2) * 8, '#ffffff', 8)).join('')}${face(226, 84, 1.050)}<g ${L(3)}>${[20, 34, 26, 44, 32].map((h, i) => `<rect x="${166 + i * 26}" y="${168 - h}" width="17" height="${h}" rx="3" fill="${i === 3 ? '#ffd34d' : shade(c, 50)}"/>`).join('')}</g><path d="M58 190h284l-10 16q-4 6-12 6H80q-8 0-12-6z" fill="#cfc8e0" ${L()}/><path d="M170 190h60q-2 9-12 9h-36q-10 0-12-9z" fill="#8d84a6"/>`,
    web: c => box(66, 30, 268, 184, 14, '#fff') + `<path d="M66 62V44q0-14 14-14h240q14 0 14 14v18z" fill="#ffd34d" ${L()}/>${['#ff5a5f', '#fff', '#5fd39b'].map((f, i) => `<circle cx="${86 + i * 20}" cy="46" r="6" fill="${f}" ${L(3)}/>`).join('')}<rect x="84" y="78" width="98" height="118" rx="10" fill="${shade(c, 90)}" ${L(3.4)}/>${face(133, 132, 1.1, 'happy')}${bar(200, 84, 104, c, 12)}${bar(200, 106, 84)}${bar(200, 122, 94)}<g ${L(3.4)}><rect x="200" y="144" width="52" height="52" rx="8" fill="#8fd3f4"/><rect x="264" y="144" width="52" height="52" rx="8" fill="#8fe0b8"/></g>`,
  };
  const doodle = c => { const d = shade(c, 34); return `<g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M34 58l6-14 6 14 14 6-14 6-6 14-6-14-14-6zM352 196q12-12 24 0t-12 24q-24-12-12-24zM358 44h26M371 31v26M26 172h24M46 128q-16-6-20 8"/></g>`; };
  // ภาพปก: พื้นสีวิชา มีลายเส้นเล่น และสินค้าที่มีหน้ายิ้ม
  function cover(c, kind, label) {
    return `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="260" fill="${c}"/>${doodle(c)}<path d="M0 226q50-16 100 0t100 0 100 0 100 0v34H0z" fill="${shade(c, -22)}"/>${(ART[kind] || ART.sheet)(c)}${label ? `<rect x="12" y="218" width="${Math.min(376, 26 + label.length * 10.5)}" height="31" rx="15.5" fill="#fff" ${L(3)}/><text x="27" y="239" font-family="Anuphan,sans-serif" font-size="15" font-weight="600" fill="${K}">${label}</text>` : ''}</svg>`;
  }

  // ---------- จัดฉาก ----------
  const CAST = [
    { hair: 'bob', girl: true, hc: '#3b2a2a', mood: 'happy', prop: 'book' },
    { hair: 'spiky', hc: '#4a3226', skin: 'b', mood: 'open', raise: true, prop: 'pencils' },
    { hair: 'hijab', skin: 'b', prop: 'laptop' },
    { hair: 'short', hc: '#2c2230', skin: 'c', mood: 'happy', prop: 'apple' },
    { hair: 'tails', girl: true, hc: '#5b3a2a', mood: 'open', prop: 'book' },
  ];
  const put = (sel, html) => { for (const el of document.querySelectorAll(sel)) el.innerHTML = html; };
  put('[data-art=cast]', CAST.map(k => kid(k)).join(''));
  put('[data-art=teacher]', teacher());
  put('[data-art=teacher-icon]', teacherIcon());
  put('[data-art=ask]', kid({ hair: 'bob', girl: true, hc: '#5b3a2a', mood: 'open', raise: true, prop: 'book' }));
  put('[data-art=peek]', [1, 0, 3, 2].map(i => kid({ ...CAST[i], raise: i === 3 || i === 0, desk: false, mood: 'happy' })).join(''));
  return { kid, teacher, teacherIcon, cover, face, CAST, K };
})();
