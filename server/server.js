// ครูไทยใจฟู: เริ่มเซิร์ฟเวอร์  (npm start)
import fs from 'node:fs';
import { loadConfig } from './src/config.js';
import { createApp } from './src/app.js';

const cfg = loadConfig();
if (!fs.existsSync(cfg.siteDir)) { console.error(`ไม่พบหน้าเว็บที่ ${cfg.siteDir} ให้รัน: node ../tools/build-site.mjs`); process.exit(1); }
const app = createApp(cfg);
app.startJobs();
app.server.listen(cfg.port, cfg.host, () => {
  console.log(`ครูไทยใจฟู พร้อมใช้งานที่ http://${cfg.host}:${cfg.port}  (ข้อมูล: ${cfg.dataDir})`);
  if (!app.db.get('SELECT 1 FROM admins LIMIT 1')) console.log('ยังไม่มีผู้ดูแล: สร้างด้วย  npm run admin -- add <ชื่อผู้ใช้> --owner');
});
const stop = () => { console.log('กำลังปิดเซิร์ฟเวอร์...'); app.close(); setTimeout(() => process.exit(0), 500).unref(); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
