// ทดสอบระบบหลังบ้านแบบจำลอง Google Apps Script/Sheets/Omise: node shop/gas/test/run.js
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
const sheets = {}, cacheM = {}, propsM = { ADMIN_PASSWORD: 'super-secret-123', OMISE_SECRET_KEY: 'skey_test_x', NOTIFY_EMAIL: 'shop@example.com' }, mails = [], charges = {};
function mkSheet(name) {
  const d = [];
  const sh = {
    getName: () => name, getLastRow: () => d.length,
    appendRow: r => { d.push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)); return sh; },
    setFrozenRows: () => sh,
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (d[r - 1 + i] || [])[c - 1 + j] ?? '')),
      getValue: () => (d[r - 1] || [])[c - 1] ?? '',
      setValues: v => { v.forEach((row, i) => row.forEach((x, j) => { d[r - 1 + i] = d[r - 1 + i] || []; d[r - 1 + i][c - 1 + j] = typeof x === 'string' && x[0] === "'" ? x.slice(1) : x; })); return { setFontWeight() {} }; },
      setValue: x => { d[r - 1] = d[r - 1] || []; d[r - 1][c - 1] = typeof x === 'string' && x[0] === "'" ? x.slice(1) : x; },
      clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (d[r - 1 + i]) d[r - 1 + i][c - 1 + j] = ''; },
      createTextFinder: t => ({ matchEntireCell: () => ({ findNext: () => { for (let i = 0; i < nr; i++) if (String((d[r - 1 + i] || [])[c - 1]) === t) return { getRow: () => r + i }; return null; } }) }),
    }),
    _d: d,
  };
  return sh;
}
const ctx = {
  console, JSON, Math, Date, Object, String, Number, Array, Error,
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mkSheet(n)) }) },
  CacheService: { getScriptCache: () => ({ get: k => cacheM[k] ?? null, put: (k, v) => { cacheM[k] = v; }, remove: k => { delete cacheM[k]; } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => propsM[k] ?? null, setProperties: o => Object.assign(propsM, o), deleteProperty: k => { delete propsM[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Utilities: { formatDate: (d, tz, f) => { const t = new Date(d.getTime() + 7 * 36e5), z = n => String(n).padStart(2, '0'); return f.replace('yyyy', t.getUTCFullYear()).replace('MM', z(t.getUTCMonth() + 1)).replace('dd', z(t.getUTCDate())).replace('HH', z(t.getUTCHours())).replace('mm', z(t.getUTCMinutes())); }, getUuid: () => crypto.randomUUID(), base64Encode: x => Buffer.from(x).toString('base64'), computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()], sleep() {}, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 } },
  UrlFetchApp: { fetch: (url, o) => { const path = url.replace('https://api.omise.co', ''); let body;
    if (o.method === 'post') { const id = 'chrg_test_' + Object.keys(charges).length; body = charges[id] = { object: 'charge', id, amount: Number(o.payload.amount), currency: 'thb', status: 'pending', paid: false, authorize_uri: 'https://bank/auth/' + id, metadata: { order_no: o.payload['metadata[order_no]'] }, _ret: o.payload.return_uri }; }
    else body = charges[path.split('/').pop()] || { object: 'error', message: 'not found' };
    return { getContentText: () => JSON.stringify(body) }; } },
  MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (...a) => mails.push(a[0].to || a[0]) },
  ContentService: { createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }), MimeType: { JSON: 1 } },
  ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }), getService: () => ({ getUrl: () => 'https://script/exec' }) },
};
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext('var window = globalThis;\n' + fs.readFileSync(__dirname + '/../../data.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../Code.gs', 'utf8'), ctx);
const post = b => ctx.doPost({ postData: { contents: JSON.stringify(b) } });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const buyer = { Name: 'ทดสอบ', Email: 'buyer@example.com' };
let r = post({ action: 'order', order: { no: 'KJF691231-1111', buyer, items: [{ id: 'thai-p1-sheets' }], total: 1 } });
ok(r.ok && r.total === 159, 'QR order priced server-side (client sent total 1) -> ' + r.total);
r = post({ action: 'order', order: { no: 'KJF691231-1111', buyer, items: [{ id: 'thai-p1-sheets' }] } });
ok(r.ok && r.no !== 'KJF691231-1111', 'duplicate order no gets new no ' + r.no);
ok(!post({ action: 'order', order: { buyer: { Name: 'x' }, items: [{ id: 'thai-p1-sheets' }] } }).ok, 'reject without email/LINE');
ok(!post({ action: 'order', order: { buyer, items: [{ id: 'nope' }] } }).ok, 'reject unknown product');
ok(!post({ action: 'order', order: { buyer, items: [{ id: 'custom-system' }] } }).ok, 'reject quote-only service');
r = post({ action: 'order', order: { buyer: { Name: '=HYPERLINK("x")', Email: 'b@example.com' }, items: [{ id: 'thai-k-trace' }] } });
ok(r.ok && r.total === 0, 'free order ok');
const freeRow = sheets['คำสั่งซื้อ']._d.find(x => x[1] === r.no);
ok(freeRow, 'free order recorded');
// charge
r = post({ action: 'charge', bank: 'kbank', returnBase: 'https://shop.example/shop/', order: { buyer, items: [{ id: 'coopone', plan: 1 }], coupon: 'ใจฟู10' } });
ok(r.ok && r.amount === 2241 && /#pay-/.test(charges[r.chargeId]._ret), 'charge created with server amount 2241 + coupon');
const ch = r;
ok(!post({ action: 'charge', bank: 'xyz', returnBase: 'https://a', order: { buyer, items: [{ id: 'coopone' }] } }).ok, 'reject unknown bank');
ok(!post({ action: 'charge', bank: 'scb', returnBase: 'javascript:alert(1)', order: { buyer, items: [{ id: 'coopone' }] } }).ok, 'reject non-https return');
// pending status
r = post({ action: 'status', no: ch.no, chargeId: ch.chargeId });
ok(r.ok && r.orderStatus === 'รอชำระเงิน', 'pending status');
ok(!post({ action: 'status', no: ch.no, chargeId: 'chrg_test_999' }).ok, 'status rejects mismatched charge id');
// webhook success -> paid + deliver (system item needs no file)
charges[ch.chargeId].status = 'successful'; charges[ch.chargeId].paid = true;
const mailsBefore = mails.length;
r = post({ object: 'event', key: 'charge.complete', data: { id: ch.chargeId, status: 'successful', amount: 1 } });
let row = sheets['คำสั่งซื้อ']._d.find(x => x[1] === ch.no);
ok(row[11] === 'ส่งไฟล์แล้ว', 'webhook -> paid -> delivered: ' + row[11]);
post({ object: 'event', key: 'charge.complete', data: { id: ch.chargeId } });
ok(mails.filter(m => m === 'buyer@example.com').length === mails.slice(0, mailsBefore).filter(m => m === 'buyer@example.com').length + 1, 'duplicate webhook does not resend email');
// amount mismatch
r = post({ action: 'charge', bank: 'scb', returnBase: 'https://shop.example/shop/', order: { buyer, items: [{ id: 'grades' }] } });
charges[r.chargeId].status = 'successful'; charges[r.chargeId].paid = true; charges[r.chargeId].amount = 100;
post({ object: 'event', key: 'charge.complete', data: { id: r.chargeId } });
row = sheets['คำสั่งซื้อ']._d.find(x => x[1] === r.no);
ok(row[11] === 'ตรวจสอบยอด', 'amount mismatch flagged: ' + row[11]);
// track
const qrNo = sheets['คำสั่งซื้อ']._d[1][1];
ok(!post({ action: 'track', no: qrNo, contact: 'someone@else.com' }).ok, 'track rejects wrong contact');
r = post({ action: 'track', no: qrNo, contact: 'BUYER@example.com' });
ok(r.ok && r.status === 'รอชำระเงิน' && r.files.length === 0, 'track own order, no files before paid');
// admin
ok(!post({ action: 'admin', op: 'dashboard', token: 'x' }).ok, 'admin requires token');
r = post({ action: 'admin', op: 'login', password: 'wrong' });
ok(!r.ok && !propsM.ADMIN_PASSWORD && propsM.ADMIN_HASH, 'wrong password rejected; plaintext replaced by hash');
const tk = post({ action: 'admin', op: 'login', password: 'super-secret-123' }).token;
ok(!!tk, 'login ok');
const A = (op, x = {}) => post({ action: 'admin', op, token: tk, ...x });
A('saveFiles', { files: [{ id: 'thai-p1-sheets', link: 'https://drive.google.com/x' }] });
ok(!A('saveFiles', { files: [{ id: 'thai-p1-sheets', link: 'http://bad' }] }).ok, 'reject non-https file link');
r = A('setStatus', { no: qrNo, status: 'ชำระแล้ว', deliver: true });
ok(r.ok && r.delivered.sent, 'admin marks QR paid -> email sent');
r = post({ action: 'track', no: qrNo, contact: 'buyer@example.com' });
ok(r.files.length === 1 && r.status === 'ส่งไฟล์แล้ว', 'track returns file link after delivery');
r = A('dashboard');
ok(r.ok && r.paidCount >= 2 && r.days.length === 14, 'dashboard ok paid=' + r.paidCount + ' month=' + r.month);
ok(A('orders', { q: 'ทดสอบ' }).orders.length >= 3, 'orders search');
ok(!A('setStatus', { no: qrNo, status: 'มั่ว' }).ok, 'reject invalid status');
// chat
post({ action: 'chat', room: 'RABCDEF123', text: 'สวัสดี', name: 'ครู' });
ok(!post({ action: 'chat', room: '<script>', text: 'x' }).ok, 'reject bad room');
ok(A('chats').rooms[0].unread === 1, 'unread count');
A('thread', { room: 'RABCDEF123' });
ok(A('chats').rooms[0].unread === 0, 'thread marks read');
ok(post({ action: 'chatPoll', room: 'RABCDEF123', after: 0 }).replies.length === 0, 'poll empty');
A('reply', { room: 'RABCDEF123', text: 'ตอบแล้วค่ะ' });
r = post({ action: 'chatPoll', room: 'RABCDEF123', after: 0 });
ok(r.replies.length === 1 && r.replies[0].text === 'ตอบแล้วค่ะ', 'poll gets admin reply (cache invalidated)');
for (let i = 0; i < 12; i++) post({ action: 'chat', room: 'RSPAM12345', text: 'x' + i });
ok(!post({ action: 'chat', room: 'RSPAM12345', text: 'more' }).ok, 'chat rate limit');
ok(A('health').ok, 'health ok');
// login lockout
for (let i = 0; i < 5; i++) post({ action: 'admin', op: 'login', password: 'bad' + i });
ok(/ล็อก/.test(post({ action: 'admin', op: 'login', password: 'super-secret-123' }).error || ''), 'lockout after 5 fails');
// password change invalidates sessions
delete cacheM['loginfail']; propsM.ADMIN_PASSWORD = 'another-secret-456';
post({ action: 'admin', op: 'login', password: 'another-secret-456' });
ok(A('dashboard').auth === false, 'old session invalid after password change');
console.log('formula guard:', JSON.stringify(sheets['คำสั่งซื้อ']._d.find(x => String(x[2]).includes('HYPERLINK'))[2]));
const errs = (sheets['บันทึกระบบ']?._d || []).filter(x => x[1] === 'ข้อผิดพลาด'); ok(errs.length === 0, 'no internal errors logged ' + JSON.stringify(errs.slice(0, 2)));
