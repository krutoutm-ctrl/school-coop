// ส่งอีเมลผ่าน SMTP (เช่น Gmail + รหัสผ่านสำหรับแอป)
import nodemailer from 'nodemailer';

export function createMailer(cfg, db, transport) {
  const tx = transport || (cfg.smtp ? nodemailer.createTransport({ ...cfg.smtp, pool: true, maxConnections: 2 }) : null);
  return {
    ready: !!tx,
    async send({ to, subject, html, text, replyTo }) {
      if (!tx) return { sent: false, reason: 'ยังไม่ได้ตั้งค่าอีเมล SMTP ของร้าน' };
      try {
        await tx.sendMail({ from: cfg.mailFrom, to, subject, html, text, replyTo: replyTo || cfg.notifyEmail || undefined });
        return { sent: true };
      } catch (e) {
        db.log('อีเมล', `ส่งถึง ${to} ไม่สำเร็จ: ${e.message}`);
        return { sent: false, reason: 'ส่งอีเมลไม่สำเร็จ: ' + e.message };
      }
    },
    // แจ้งเตือนร้าน (ไม่รอผล)
    notify(subject, text) {
      if (tx && cfg.notifyEmail) this.send({ to: cfg.notifyEmail, subject, text }).catch(() => { });
    },
    async verify() { if (!tx || !tx.verify) return false; try { await tx.verify(); return true; } catch { return false; } },
  };
}
