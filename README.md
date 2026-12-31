# CoopOne ระบบสหกรณ์ร้านค้าโรงเรียน

เว็บแอปบันทึกยอดขาย สมาชิกและหุ้น รายจ่ายตามบิล ปันผล/เฉลี่ยคืน และรายงานสิ้นปีการศึกษา ทำงานออฟไลน์ได้ (PWA)

- ข้อมูลทั้งหมดเก็บในเบราว์เซอร์ของเครื่องที่ใช้งาน (IndexedDB) ไม่ส่งขึ้นอินเทอร์เน็ต
- ไม่ต้องติดตั้งหรือ build ใด ๆ: เปิด `index.html` ได้ทันที หรือเผยแพร่ผ่าน GitHub Pages
- สำรองข้อมูลได้ที่ ตั้งค่า > สำรองข้อมูล
- ฟอนต์หน้าจอ IBM Plex Sans Thai (SIL OFL, `fonts/PlexThai-OFL.txt`) และฟอนต์รายงาน TH Sarabun New ฝังในโปรแกรม ใช้ได้โดยไม่ต้องต่ออินเทอร์เน็ต
- บัตรสมาชิกมี QR (สมาชิกและหุ้น > พิมพ์บัตรสมาชิก) สแกนที่หน้าขายด้วยกล้อง หรือใช้เครื่องสแกน USB ที่พิมพ์เลขแทนคีย์บอร์ดได้
- ไลบรารีใน `lib/`: qrcode-generator (MIT, Kazuhiko Arase) สำหรับสร้าง QR และ jsQR (Apache-2.0) สำหรับอ่าน QR เมื่อเบราว์เซอร์ไม่มี BarcodeDetector

## หน้าร้าน ครูไทยใจฟู (`shop/`)

เว็บไซต์ขายสื่อการสอน ระบบงานโรงเรียน และบริการทำเว็บ/ระบบ เปิด `shop/index.html` ได้ทันที (บน GitHub Pages คือ `/shop/`)

- แก้ข้อมูลร้านและสินค้าทั้งหมดที่ `shop/data.js` ไฟล์เดียว: เลขพร้อมเพย์ LINE อีเมล คูปองส่วนลด รายการสินค้า ราคา และแพ็กเกจ
- สินค้าและราคาที่ใส่ไว้เป็นตัวอย่าง เมื่อใส่ของจริงแล้วตั้ง `sampleNote: false`
- ภาพปกสินค้าวาดอัตโนมัติจาก `kind` และ `color` ของแต่ละรายการ ไม่ต้องมีไฟล์รูป
- ผู้ซื้อเลือกสินค้า ใส่คูปอง กรอกข้อมูล แล้วได้เลขคำสั่งซื้อพร้อม QR พร้อมเพย์ที่มียอดเงินตรง (มาตรฐาน EMVCo) แล้วส่งสลิปทาง LINE
- ถ้ายังไม่ใส่ `promptpay` หน้าชำระเงินจะแจ้งให้ติดต่อร้านแทน QR
- เก็บคำสั่งซื้อลง Google Sheets ได้ (ไม่บังคับ): สร้าง Apps Script ใน Google Sheets ด้วยโค้ดด้านล่าง กด Deploy เป็น Web app (Anyone) แล้วนำ URL ไปใส่ `orderWebhook`

```js
function doPost(e) {
  const o = JSON.parse(e.postData.contents);
  SpreadsheetApp.getActiveSheet().appendRow([o.at, o.no, o.buyer.Name, o.buyer.School, o.buyer.Email, o.buyer.Line, o.buyer.Phone,
    o.items.map(i => i.name).join(', '), o.discount, o.total, o.note]);
  return ContentService.createTextOutput('ok');
}
```
