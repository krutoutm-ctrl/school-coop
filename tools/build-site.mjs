// สร้างเว็บ ครูไทยใจฟู พร้อมอัปโหลดขึ้นเซิร์ฟเวอร์
//   node tools/build-site.mjs                      -> site/ และ dist/kruthaijaifoo-site.zip
//   node tools/build-site.mjs --domain example.com -> เติม canonical, sitemap, og:image, CNAME ตามโดเมน
// ไม่ต้องติดตั้งอะไรเพิ่ม (ใช้ Node.js 18+ และคำสั่ง zip ถ้ามี)
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOP = path.join(ROOT, 'shop');
const OUT = path.join(ROOT, 'site');
const DIST = path.join(ROOT, 'dist');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
const domain = (arg('--domain') || process.env.DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) { console.error('โดเมนไม่ถูกต้อง: ' + domain); process.exit(1); }
const base = domain ? `https://${domain}/` : '';

const read = f => fs.readFileSync(f, 'utf8');
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const copyDir = (from, to) => fs.cpSync(from, to, { recursive: true });
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// ---------- ไฟล์ร้าน ----------
let data = read(path.join(SHOP, 'data.js')).replace(/demoCoopOne:\s*'[^']*'/, "demoCoopOne: 'coopone/'");
write(path.join(OUT, 'data.js'), data);
for (const f of ['shop.css', 'classroom.css', 'shop.js', 'classroom.js', 'pager.js', 'admin.css', 'admin.js', 'policy.js']) copy(path.join(SHOP, f), path.join(OUT, f));
copy(path.join(ROOT, 'lib/qrcode.min.js'), path.join(OUT, 'lib/qrcode.min.js'));
copyDir(path.join(SHOP, 'assets'), path.join(OUT, 'assets'));
const ver = {};
for (const f of ['shop.css', 'classroom.css', 'shop.js', 'classroom.js', 'pager.js', 'admin.css', 'admin.js', 'policy.js', 'data.js', 'lib/qrcode.min.js']) ver[f] = hash(read(path.join(OUT, f)));

// ที่อยู่ระบบหลังบ้าน (Apps Script) ต้องอนุญาตใน CSP
const api = (data.match(/\bapi:\s*'([^']*)'/) || [])[1] || '';
const connect = ["'self'", 'https://script.google.com', 'https://script.googleusercontent.com'];
if (api && !/^https:\/\/script\.google(usercontent)?\.com\//.test(api)) { try { connect.push(new URL(api).origin); } catch { } }
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com", "img-src 'self' data: blob:", 'connect-src ' + connect.join(' '),
  "form-action 'self'", "base-uri 'self'", "object-src 'none'", "frame-src 'none'", 'upgrade-insecure-requests',
].join('; ');

function page(file, { index = true } = {}) {
  let h = read(path.join(SHOP, file));
  h = h.replace(/<script type="module">const h=self\.claude\?\.hot[\s\S]*?<\/script>\n?/, ''); // ใช้เฉพาะหน้าตัวอย่าง
  h = h.replace(/<meta name="claude:search"[^>]*>\n?/, '');
  h = h.replace('../lib/qrcode.min.js', 'lib/qrcode.min.js');
  h = h.replace(/(href|src)="(shop\.css|classroom\.css|shop\.js|classroom\.js|pager\.js|admin\.css|admin\.js|policy\.js|data\.js|lib\/qrcode\.min\.js)"/g, (m, a, f) => `${a}="${f}?v=${ver[f]}"`);
  h = h.replace(/<link rel="icon" href="data:[^"]*">/, '<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="assets/icon-180.png">');
  const head = [`<meta http-equiv="Content-Security-Policy" content="${CSP}">`];
  if (index) {
    const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
    head.push('<meta property="og:type" content="website">', '<meta property="og:site_name" content="ครูไทยใจฟู">', '<meta property="og:title" content="ครูไทยใจฟู สื่อการสอนและระบบโรงเรียน">', `<meta property="og:description" content="${desc}">`, '<meta name="twitter:card" content="summary_large_image">', '<link rel="manifest" href="site.webmanifest">');
    if (base) head.push(`<link rel="canonical" href="${base}">`, `<meta property="og:url" content="${base}">`, `<meta property="og:image" content="${base}assets/og.png">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">');
  }
  h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + head.join('\n'));
  return h;
}
write(path.join(OUT, 'index.html'), page('index.html'));
write(path.join(OUT, 'admin.html'), page('admin.html', { index: false }));
write(path.join(OUT, 'policy.html'), page('policy.html', { index: false }).replace('<meta charset="utf-8">', base ? `<meta charset="utf-8">\n<link rel="canonical" href="${base}policy.html">` : '<meta charset="utf-8">'));
write(path.join(OUT, 'site.webmanifest'), JSON.stringify({ name: 'ครูไทยใจฟู', short_name: 'ครูไทยใจฟู', start_url: './', display: 'browser', background_color: '#ffffff', theme_color: '#ffb3cf', lang: 'th', icons: [{ src: 'assets/icon-180.png', sizes: '180x180', type: 'image/png' }, { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2));

// ---------- หน้า 404 ----------
// วาดนักเรียนจาก classroom.js ตัวเดียวกับหน้าร้าน
const stub = { window: {}, document: { querySelectorAll: () => [] } };
vm.runInNewContext(read(path.join(SHOP, 'classroom.js')), stub);
const kid404 = stub.window.KJFArt.kid({ hair: 'spiky', hc: '#4a3226', skin: 'b', mood: 'open', raise: true });
write(path.join(OUT, '404.html'), `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>ไม่พบหน้านี้ · ครูไทยใจฟู</title><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:repeating-linear-gradient(90deg,#ffc4da 0 46px,#ffb7d1 46px 92px);color:#fff;font:17px/1.6 "Noto Sans Thai",Tahoma,sans-serif;text-align:center}main{width:min(460px,calc(100vw - 72px));padding:34px 20px 0;box-sizing:border-box;background:#2c7a5a;border:3px solid #3a1c2c;border-radius:20px;box-shadow:0 0 0 12px #f7b76a,0 0 0 15px #3a1c2c}h1{font-size:36px;line-height:1.3;margin:0 0 4px}p{margin:0}a{display:inline-block;margin:18px 0 6px;background:#e6287a;color:#fff;text-decoration:none;padding:10px 26px;border-radius:999px;border:3px solid #3a1c2c;box-shadow:0 4px 0 #3a1c2c;font-weight:600}svg{width:210px;height:auto;display:block;margin:auto}</style></head>
<body><main><h1>ไม่พบหน้านี้</h1><p>ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว</p><a href="/">กลับหน้าร้าน</a>${kid404}</main></body></html>
`);

// ---------- เดโม CoopOne ----------
const coop = path.join(OUT, 'coopone');
for (const f of ['index.html', 'app.js', 'styles.css', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']) copy(path.join(ROOT, f), path.join(coop, f));
copyDir(path.join(ROOT, 'fonts'), path.join(coop, 'fonts'));
copyDir(path.join(ROOT, 'lib'), path.join(coop, 'lib'));
write(path.join(coop, '.htaccess'), '# CoopOne อัปเดตบ่อย: ให้เบราว์เซอร์ตรวจไฟล์ใหม่ทุกครั้ง\n<IfModule mod_headers.c>\n  Header set Cache-Control "no-cache"\n</IfModule>\n');

// ---------- SEO ----------
write(path.join(OUT, 'robots.txt'), `User-agent: *\nDisallow: /admin.html\nDisallow: /coopone/\n${base ? `\nSitemap: ${base}sitemap.xml\n` : ''}`);
if (base) {
  const d = new Date(), z = n => String(n).padStart(2, '0'), today = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  write(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base}</loc><lastmod>${today}</lastmod></url>\n  <url><loc>${base}policy.html</loc><lastmod>${today}</lastmod></url>\n</urlset>\n`);
  write(path.join(OUT, 'CNAME'), domain + '\n'); // สำหรับ GitHub Pages
}

// ---------- ตั้งค่าเซิร์ฟเวอร์ ----------
// Apache / LiteSpeed (โฮสติ้งทั่วไป cPanel, DirectAdmin, Plesk)
write(path.join(OUT, '.htaccess'), `# ===== ครูไทยใจฟู: ตั้งค่าเซิร์ฟเวอร์ (Apache/LiteSpeed) =====
Options -Indexes
DirectoryIndex index.html
ErrorDocument 404 /404.html
AddDefaultCharset UTF-8
AddType application/manifest+json .webmanifest

<IfModule mod_rewrite.c>
  RewriteEngine On
  # บังคับ https
  RewriteCond %{HTTPS} off
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
  # ใช้โดเมนไม่มี www (ลบ # สองบรรทัดล่างเพื่อเปิดใช้)
  # RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]
  # RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]
  # ไม่ให้เปิดไฟล์ซ่อนและไฟล์ตั้งค่า
  RewriteRule (^|/)\\.(?!well-known) - [F]
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "geolocation=(), microphone=(), payment=(), camera=(self)"
  Header always set Strict-Transport-Security "max-age=31536000" env=HTTPS
  <FilesMatch "\\.(html|webmanifest|txt|xml)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  <FilesMatch "\\.(css|js)$">
    Header set Cache-Control "public, max-age=2592000"
  </FilesMatch>
  <FilesMatch "\\.(png|svg|woff2|ttf)$">
    Header set Cache-Control "public, max-age=2592000"
  </FilesMatch>
  <Files "admin.html">
    Header set X-Robots-Tag "noindex, nofollow"
  </Files>
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/plain text/xml application/javascript application/json image/svg+xml application/manifest+json
</IfModule>
`);
// Netlify / Cloudflare Pages
write(path.join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), payment=(), camera=(self)
  Strict-Transport-Security: max-age=31536000
/
  Cache-Control: no-cache
/*.html
  Cache-Control: no-cache
/data.js
  Cache-Control: no-cache
/admin.html
  X-Robots-Tag: noindex, nofollow
/coopone/*
  Cache-Control: no-cache
`);

// ---------- คู่มือในแพ็ก ----------
write(path.join(OUT, 'วิธีอัปโหลด.txt'), `ครูไทยใจฟู: วิธีอัปโหลดเว็บ
${domain ? 'สร้างสำหรับโดเมน: ' + domain : 'ยังไม่ได้ระบุโดเมน (ได้โดเมนแล้วให้ build ใหม่ด้วย --domain ชื่อโดเมน)'}

อัปโหลด "ไฟล์ทั้งหมดในโฟลเดอร์นี้" (รวมไฟล์ที่ขึ้นต้นด้วยจุด เช่น .htaccess) ไปไว้ที่โฟลเดอร์หลักของเว็บ
- โฮสติ้ง cPanel / DirectAdmin: โฟลเดอร์ public_html
- Plesk: โฟลเดอร์ httpdocs
- Netlify / Cloudflare Pages: ลากโฟลเดอร์นี้ไปวางในหน้า Deploy

หน้าเว็บ
- หน้าร้าน        /
- หลังร้าน (แอดมิน) /admin.html
- เงื่อนไขและนโยบาย /policy.html
- เดโม CoopOne    /coopone/

หลังอัปโหลด
1. เปิดใช้ SSL (https) ในแผงควบคุมโฮสติ้ง (Let's Encrypt ฟรี)
2. แก้ data.js: เลขพร้อมเพย์ LINE อีเมล และ api (URL ของ Apps Script)
3. ใน Apps Script ตั้ง Script property SHOP_URL = ${base || 'https://โดเมนของคุณ/'}
4. ใน Opn Payments ตั้งโดเมนเว็บไซต์และ Webhook ตามคู่มือ README
`);

// ---------- zip ----------
fs.mkdirSync(DIST, { recursive: true });
const zipName = `kruthaijaifoo-site${domain ? '-' + domain : ''}.zip`;
const zipPath = path.join(DIST, zipName);
fs.rmSync(zipPath, { force: true });
let zipped = false;
if (!process.argv.includes('--no-zip')) try { execFileSync('zip', ['-qr', zipPath, '.'], { cwd: OUT }); zipped = true; } catch { }
const count = (d => { let n = 0; const walk = p => fs.readdirSync(p, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(p, e.name)) : n++); walk(d); return n; })(OUT);
console.log(`สร้างเว็บแล้ว: site/ (${count} ไฟล์)${zipped ? `\nไฟล์ zip: dist/${zipName} (${(fs.statSync(zipPath).size / 1024).toFixed(0)} KB)` : '\n' + (process.argv.includes('--no-zip') ? '' : '(ไม่พบคำสั่ง zip ให้บีบอัดโฟลเดอร์ site เอง)') + ''}${domain ? '\nโดเมน: ' + domain : '\nยังไม่ได้ใส่โดเมน: ได้โดเมนแล้วรัน node tools/build-site.mjs --domain ชื่อโดเมน'}`);
