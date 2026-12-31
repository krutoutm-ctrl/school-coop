// เติมชื่อร้านและช่องทางติดต่อจาก data.js ลงหน้านโยบาย
{
  const S = window.SHOP || {};
  const name = S.name || 'ครูไทยใจฟู';
  document.querySelectorAll('.sname').forEach(e => { e.textContent = name; });
  const rows = [
    ['ร้าน', name + (S.ownerName ? ' (' + S.ownerName + ')' : '')],
    ['ที่อยู่', S.address], ['อีเมล', S.email], ['LINE', S.line], ['โทร', S.phone],
  ].filter(r => r[1]);
  const ul = document.getElementById('pcontact');
  rows.forEach(([k, v]) => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = k + ': '; li.append(b, v); ul.append(li); });
  if (rows.length < 2) { const li = document.createElement('li'); li.textContent = 'ใส่ชื่อผู้ประกอบการ ที่อยู่ อีเมล และ LINE ได้ที่ไฟล์ data.js'; ul.append(li); }
  document.getElementById('copy').textContent = '© ' + (new Date().getFullYear() + 543) + ' ' + name;
  if (S.sampleNote === false) document.getElementById('tplNote').hidden = true;
}
