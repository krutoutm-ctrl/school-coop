// ทดสอบมือถือ (จำลอง CoopNative) กับเครื่องแม่ (จำลอง Web Bluetooth) ผ่าน LinkProtocol.java ตัวจริง
// ใช้: node android/test/e2e.js [โฟลเดอร์เก็บภาพหน้าจอ]
const { chromium, devices } = require('playwright'), { spawn, execFileSync } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const root = path.join(__dirname, '../..'), shots = process.argv[2], WEB = 8461, LINK = 8462;
const cls = fs.mkdtempSync(path.join(os.tmpdir(), 'link-'));
execFileSync('javac', ['-encoding', 'UTF-8', '-d', cls, path.join(root, 'android/src/th/coopone/app/LinkProtocol.java'), path.join(__dirname, 'LinkServer.java')], { stdio: ['ignore', 'ignore', 'ignore'] });
const java = spawn('java', ['-Dfile.encoding=UTF-8', '-cp', cls, 'th.coopone.app.LinkServer', String(LINK)], { stdio: 'ignore' });
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/json' };
const web = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); }).listen(WEB);
const link = async (p, body) => { const r = await fetch(`http://127.0.0.1:${LINK}${p}`, { method: 'POST', body: body && Buffer.from(body) }); if (!r.ok) throw new Error('GATT ' + p); return [...new Uint8Array(await r.arrayBuffer())]; };

(async () => {
  const b = await chromium.launch(), errors = [];
  try {
    for (let i = 0; ; i++) try { await fetch(`http://127.0.0.1:${LINK}/x`); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); }
    const url = `http://127.0.0.1:${WEB}/`;
    const mk = async (opt, init) => { const c = await b.newContext({ ...opt, serviceWorkers: 'block' }), p = await c.newPage(); await p.exposeFunction('_link', link); await p.addInitScript(init); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); return p; };
    const shot = (p, n) => shots && p.screenshot({ path: path.join(shots, n + '.png') });

    // เครื่องแม่
    const pc = await mk({ viewport: { width: 1280, height: 900 } }, () => {
      const ch = n => ({ writeValueWithResponse: v => _link('/cmd', [...v]), readValue: async () => new DataView(new Uint8Array(await _link('/' + n)).buffer) });
      Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => ({ gatt: { connect: async () => { await _link('/connect'); return { getPrimaryService: async () => ({ getCharacteristic: async u => ch({ 2: 'cmd', 3: 'status', 4: 'data' }[u.slice(-1)]) }) }; }, disconnect: () => _link('/connect') } }) } });
    });
    await pc.fill('#sc', 'โรงเรียนทดสอบ'); await pc.fill('#tn', 'ครูทดสอบ'); await pc.fill('#pin', '1234'); await pc.fill('#pin2', '1234'); await pc.click('#go');
    await pc.waitForSelector('.app');
    await pc.evaluate(async () => { for (let i = 0; i < 300; i++) await save('members', { id: String(10000 + i), name: 'ด.ช.ทดสอบ นามสกุล' + i, cls: 'ม.1/' + i % 9, type: 'student', status: 'active', joined: '2026-05-16' }); location.hash = '#/settings'; });
    await pc.waitForSelector('#mb_ble');

    // มือถือ
    const ph = await mk(devices['Pixel 7'], () => {
      window.nat = [];
      window.CoopNative = { bleStart: p => _link('/start', [...new TextEncoder().encode(p)]), bleStop: () => nat.push(['bleStop']), saveFile: (...a) => nat.push(['save', ...a]), shareFile: (...a) => nat.push(['share', ...a]), print: t => { nat.push(['print', t]); } };
      setInterval(async () => { const s = new TextDecoder().decode(new Uint8Array(await _link('/events'))); for (const l of s.split('\n').filter(Boolean)) { const [k, ...v] = l.split('\t'); coopBle(k, v.join('\t')); } }, 100);
    });
    await ph.click('#collector'); await ph.fill('#dn', 'มือถือ 1'); await ph.fill('#by', 'มานี'); await ph.click('.modal [data-ok]');
    await ph.click('.modal #mb'); // รับรายชื่อทางบลูทูธ
    const code = async old => (await ph.waitForFunction(o => { const e = document.querySelector('#bcode'); return e && /^\d{6}$/.test(e.textContent) && e.textContent !== o && e.textContent; }, old)).jsonValue();

    // รหัสผิด 5 ครั้งต้องเปลี่ยนรหัส และอ่านข้อมูลไม่ได้
    let c = await code(''); const wrong = c === '000000' ? '111111' : '000000';
    await pc.click('#mb_ble'); await pc.fill('#bc', wrong);
    for (let i = 0; i < 5; i++) { await pc.click('.modal [data-ok]'); await pc.waitForFunction(() => /รหัสไม่ถูกต้อง/.test(document.querySelector('#bs').textContent) && !document.querySelector('.modal [data-ok]').disabled); }
    assert.deepEqual(await link('/data'), []); await assert.rejects(link('/cmd', [79, 0, 0, 0, 0]));
    c = await code(c);
    await pc.fill('#bc', c); await pc.click('.modal [data-ok]');
    await ph.waitForFunction(() => C.members.length === 300);
    await pc.waitForFunction(() => !document.querySelector('.modal'));
    await ph.evaluate(() => { if (!coopBack()) throw new Error('back'); });
    assert.equal(await ph.locator('.modal').count(), 0);

    // รับเงิน 120 รายการ มี 1 รายการที่เครื่องแม่ไม่รู้จัก
    await ph.evaluate(async () => { C.autoScan = false; for (let i = 0; i < 119; i++) await save('sales', { id: 'm' + C.dev + 'x' + i, ts: Date.now() - i * 1000, memberId: String(10000 + i), kind: i % 5 ? 's' : 'h', amount: i % 5 ? 20.5 : 10, qty: i % 5 ? 0 : 1, note: 'ขนม', by: C.by, dev: C.dev, devName: C.devName, sent: null }); render(); });
    await ph.fill('#cmid', '99999'); await ph.press('#cmid', 'Enter');
    await ph.click('[data-k="5"]'); await ph.click('#csave'); await ph.click('.modal [data-ok]');
    await ph.waitForFunction(() => colPending().length === 120); await shot(ph, 'phone-collect');
    await ph.click('#csend'); await shot(ph, 'phone-send'); await ph.click('#sb'); c = await code(c); await shot(ph, 'phone-ble');
    await pc.click('#mb_ble'); await shot(pc, 'pc-ble'); await pc.fill('#bc', c); await pc.click('.modal [data-ok]');
    await pc.waitForSelector('text=นำเข้ารายการจากมือถือ'); await shot(pc, 'pc-import');
    assert.equal(await ph.evaluate(() => colPending().length), 120); // ยังไม่กดนำเข้า ต้องยังไม่ถือว่าส่งแล้ว
    await pc.click('.modal [data-ok]');
    await ph.waitForFunction(() => colPending().length === 1);
    assert.deepEqual(await pc.evaluate(() => [D.sales.length, D.shares.length, D.sales.reduce((a, s) => a + s.amount, 0)]), [95, 24, 95 * 20.5]);
    assert.equal(await ph.evaluate(() => colPending()[0].memberId), '99999'); await shot(ph, 'phone-done');
    await ph.evaluate(() => coopBack());

    // ไฟล์และการพิมพ์ผ่านตัวแอป
    await ph.click('#csend'); await ph.click('#sf'); await ph.waitForFunction(() => nat.some(n => n[0] === 'share'));
    assert.match(await ph.evaluate(() => new TextDecoder().decode(b64dec(nat.find(n => n[0] === 'share')[3]))), /99999/);
    await ph.evaluate(() => { downloadXlsx('a.xlsx', 'a', [['ก']]); printDoc('<div class="paper">x</div>'); });
    await ph.waitForFunction(() => nat.some(n => n[0] === 'save') && nat.some(n => n[0] === 'print'));
    assert.ok(await ph.evaluate(() => document.body.classList.contains('printing')));
    await ph.evaluate(() => coopPrintDone()); assert.ok(!(await ph.evaluate(() => document.body.classList.contains('printing'))));

    // เมนู "เพิ่มเติม" บนจอมือถือ ไปหน้าตั้งค่าได้ และปุ่มย้อนกลับกลับหน้าแรก
    await pc.setViewportSize({ width: 390, height: 800 }); await pc.evaluate(() => go('dash')); await pc.click('#more'); await shot(pc, 'more-menu');
    await pc.click('[data-go="settings"]'); await pc.waitForSelector('#s_save'); assert.ok(await pc.evaluate(() => coopBack())); await pc.waitForFunction(() => route() === 'dash');
    assert.deepEqual(errors, []);
    console.log('ผ่านทั้งหมด');
  } finally { await b.close(); java.kill(); web.close(); fs.rmSync(cls, { recursive: true }); }
})().catch(e => { console.error(e); process.exit(1); });
