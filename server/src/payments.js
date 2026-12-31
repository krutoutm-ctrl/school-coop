// Opn Payments (Omise): ตัดเงินผ่านแอปธนาคาร
import { fail } from './util.js';

export const BANK_SOURCE = { scb: 'mobile_banking_scb', kbank: 'mobile_banking_kbank', bay: 'mobile_banking_bay', bbl: 'mobile_banking_bbl', ktb: 'mobile_banking_ktb' };

export function createOmise(cfg) {
  async function call(method, path, form) {
    if (!cfg.omiseKey) fail('ร้านยังไม่ได้ตั้งค่าระบบตัดเงิน');
    const res = await fetch(cfg.omiseApi + path, {
      method,
      headers: { Authorization: 'Basic ' + Buffer.from(cfg.omiseKey + ':').toString('base64'), ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: form ? new URLSearchParams(form) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const j = await res.json();
    if (j.object === 'error') throw new Error('Omise: ' + j.message);
    return j;
  }
  return {
    mode: cfg.omiseKey ? (cfg.omiseKey.startsWith('skey_test_') ? 'ทดสอบ' : 'ใช้จริง') : '',
    createCharge: form => call('POST', '/charges', form),
    getCharge: id => call('GET', '/charges/' + encodeURIComponent(id)),
  };
}
