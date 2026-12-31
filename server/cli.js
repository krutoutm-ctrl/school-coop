// จัดการผู้ดูแลและข้อมูลจากบรรทัดคำสั่ง
//   npm run admin -- add <user> [--owner]      เพิ่มผู้ดูแล (ถามรหัสผ่าน)
//   npm run admin -- password <user>           ตั้งรหัสผ่านใหม่ (ออกจากระบบทุกเครื่อง)
//   npm run admin -- list                      รายชื่อผู้ดูแล
//   npm run admin -- backup                    สำรองฐานข้อมูลตอนนี้
import readline from 'node:readline';
import path from 'node:path';
import { loadConfig } from './src/config.js';
import { openDb } from './src/db.js';
import { createAuth } from './src/auth.js';

const [cmd, user, ...flags] = process.argv.slice(2);
const cfg = loadConfig();
const db = openDb(cfg);
const auth = createAuth({ db, mail: { notify() { } } });

function ask(q) {
  if (process.env.KJF_PASSWORD) return Promise.resolve(process.env.KJF_PASSWORD);
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) process.stdout.write(s); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); res(a); });
  });
}
try {
  if (cmd === 'add') {
    if (!user) throw new Error('ใส่ชื่อผู้ใช้ เช่น npm run admin -- add kru --owner');
    const pw = await ask('รหัสผ่าน (อย่างน้อย 10 ตัว): ');
    if (!process.env.KJF_PASSWORD && pw !== await ask('พิมพ์รหัสผ่านอีกครั้ง: ')) throw new Error('รหัสผ่านไม่ตรงกัน');
    auth.createAdmin({ username: user, password: pw, role: flags.includes('--owner') ? 'owner' : 'staff' });
    console.log(`เพิ่มผู้ดูแล ${user} แล้ว`);
  } else if (cmd === 'password') {
    const a = db.get('SELECT id FROM admins WHERE username = ?', String(user || '').toLowerCase());
    if (!a) throw new Error('ไม่พบผู้ใช้ ' + user);
    const pw = await ask('รหัสผ่านใหม่: ');
    auth.setPassword(a.id, pw); db.run('UPDATE admins SET active = 1 WHERE id = ?', a.id);
    console.log('ตั้งรหัสผ่านใหม่แล้ว');
  } else if (cmd === 'list') {
    for (const a of db.all('SELECT username, role, active FROM admins')) console.log(`${a.username}\t${a.role}\t${a.active ? 'ใช้งาน' : 'ปิด'}`);
  } else if (cmd === 'backup') {
    console.log('สำรองไว้ที่ ' + db.backup(path.join(cfg.dataDir, 'backups'), cfg.backupDays));
  } else {
    console.log('คำสั่ง: add <user> [--owner] | password <user> | list | backup');
  }
} catch (e) { console.error('ผิดพลาด: ' + e.message); process.exitCode = 1; }
db.close();
