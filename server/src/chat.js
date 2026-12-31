// แชทกับลูกค้า (ปุ่มแชท popup ที่หน้าร้าน)
import { fail, str, limit } from './util.js';

const ROOM = /^R[A-Z0-9]{6,24}$/;
export const cleanRoom = r => { const s = String(r || ''); if (!ROOM.test(s)) fail('ห้องแชทไม่ถูกต้อง'); return s; };

export function createChat({ db, mail }) {
  const noticed = new Map();
  return {
    send(b, ip) {
      const room = cleanRoom(b.room), text = str(b.text, 500);
      if (!text) fail('ข้อความว่าง');
      limit('chat:' + room, 12, 60); limit('chatip:' + ip, 30, 60);
      db.run('INSERT INTO chats (ts, room, sender, text, name, contact) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), room, 'ลูกค้า', text, str(b.name, 80), str(b.contact, 120));
      if ((noticed.get(room) || 0) < Date.now() - 600000) { noticed.set(room, Date.now()); mail.notify('แชทใหม่จากเว็บ', `${b.name ? str(b.name, 80) + ': ' : ''}${text}\n\nตอบได้ที่หน้าแอดมิน > แชท`); }
      return {};
    },
    poll(b, ip) {
      const room = cleanRoom(b.room), after = Number(b.after) || 0;
      limit('poll:' + ip, 40, 60);
      return { replies: db.all("SELECT id AS row, text FROM chats WHERE room = ? AND sender = 'ร้าน' AND id > ? ORDER BY id LIMIT 50", room, after) };
    },
    reply(room, text, by) {
      room = cleanRoom(room); text = str(text, 1000);
      if (!text) fail('ข้อความว่าง');
      db.run('INSERT INTO chats (ts, room, sender, text, name, read) VALUES (?, ?, ?, ?, ?, 1)', Date.now(), room, 'ร้าน', text, by);
    },
  };
}
