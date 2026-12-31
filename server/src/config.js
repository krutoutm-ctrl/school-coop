// ค่าตั้งค่าจากไฟล์ .env หรือตัวแปรสภาพแวดล้อม
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIR = path.resolve(SERVER_DIR, '..');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

export function loadConfig(over = {}) {
  loadEnv(process.env.ENV_FILE || path.join(SERVER_DIR, '.env'));
  const e = { ...process.env, ...over };
  const dataDir = path.resolve(SERVER_DIR, e.DATA_DIR || 'data');
  const shopUrl = (e.SHOP_URL || '').replace(/\/?$/, '/');
  return {
    port: Number(e.PORT || 3000),
    host: e.HOST || '127.0.0.1',
    dataDir,
    siteDir: path.resolve(SERVER_DIR, e.SITE_DIR || '../site'),
    seedFile: path.resolve(SERVER_DIR, e.SEED_FILE || '../shop/data.js'),
    shopUrl: e.SHOP_URL ? shopUrl : '',
    dev: e.NODE_ENV === 'development',
    trustProxy: e.TRUST_PROXY !== '0',
    omiseKey: e.OMISE_SECRET_KEY || '',
    omiseApi: e.OMISE_API || 'https://api.omise.co',
    notifyEmail: e.NOTIFY_EMAIL || '',
    smtp: e.SMTP_HOST ? { host: e.SMTP_HOST, port: Number(e.SMTP_PORT || 465), secure: (e.SMTP_SECURE || (Number(e.SMTP_PORT || 465) === 465 ? '1' : '0')) === '1', auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS || '' } : undefined } : null,
    mailFrom: e.MAIL_FROM || e.SMTP_USER || '',
    adminUser: e.ADMIN_USER || '',
    adminPassword: e.ADMIN_PASSWORD || '',
    backupDays: Number(e.BACKUP_KEEP_DAYS || 14),
    checkEveryMin: Number(e.CHECK_PENDING_MINUTES || 10),
  };
}
