#!/usr/bin/env bash
# อัปเดตร้านเป็นเวอร์ชันล่าสุด:  sudo bash deploy/update.sh
set -euo pipefail
APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = 0 ] || { echo "ต้องรันด้วย sudo"; exit 1; }
cd "$APP"
sudo -u kjf node server/cli.js backup
if [ -d .git ]; then git pull --ff-only; fi
(cd server && npm ci --omit=dev --no-audit --no-fund)
DOMAIN="$(sed -n 's#^SHOP_URL=https\?://\([^/]*\).*#\1#p' server/.env | head -1)"
node tools/build-site.mjs ${DOMAIN:+--domain "$DOMAIN"} --no-zip
systemctl restart kruthaijaifoo
sleep 2
curl -fsS http://127.0.0.1:3000/api/health >/dev/null && echo "อัปเดตเสร็จ เว็บทำงานปกติ" || { echo "เว็บไม่ตอบ ดู: journalctl -u kruthaijaifoo -n 50"; exit 1; }
