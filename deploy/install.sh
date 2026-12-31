#!/usr/bin/env bash
# ติดตั้งร้านครูไทยใจฟูบนเซิร์ฟเวอร์ Ubuntu 22.04 / 24.04 (VPS ที่เช่า)
# วิธีใช้:  sudo bash deploy/install.sh kruthaijaifoo.com
#          (ยังไม่มีโดเมน: sudo bash deploy/install.sh  แล้วเปิดเว็บด้วย http://IP-เซิร์ฟเวอร์)
set -euo pipefail

DOMAIN="${1:-}"
APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
say() { printf '\n\033[1;35m== %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "ต้องรันด้วย sudo"; exit 1; }
command -v apt-get >/dev/null || { echo "สคริปต์นี้ใช้กับ Ubuntu/Debian"; exit 1; }
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"; DOMAIN="${DOMAIN#www.}"

say "1/7 ติดตั้งโปรแกรมพื้นฐาน"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl gnupg git ufw debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades

say "2/7 ติดตั้ง Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v

say "3/7 ติดตั้ง Caddy (เว็บเซิร์ฟเวอร์ + HTTPS อัตโนมัติ)"
if ! command -v caddy >/dev/null; then
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

say "4/7 เตรียมผู้ใช้ระบบและโฟลเดอร์ข้อมูล"
id kjf >/dev/null 2>&1 || useradd --system --home-dir "$APP/server/data" --shell /usr/sbin/nologin kjf
sudo -u kjf test -r "$APP/server/server.js" || { echo "ผู้ใช้ระบบอ่านโฟลเดอร์ $APP ไม่ได้ ให้ย้ายไปไว้ที่ /opt/kruthaijaifoo แล้วรันใหม่"; exit 1; }
mkdir -p "$APP/server/data"
chown -R kjf:kjf "$APP/server/data"
chmod 750 "$APP/server/data"
if [ ! -f "$APP/server/.env" ]; then
  cp "$APP/server/.env.example" "$APP/server/.env"
  if [ -n "$DOMAIN" ]; then sed -i "s#^SHOP_URL=.*#SHOP_URL=https://$DOMAIN/#" "$APP/server/.env"; else sed -i "s#^SHOP_URL=.*#SHOP_URL=#" "$APP/server/.env"; fi
fi
chown root:kjf "$APP/server/.env"
chmod 640 "$APP/server/.env"

say "5/7 ติดตั้งแพ็กเกจและสร้างหน้าเว็บ"
(cd "$APP/server" && npm ci --omit=dev --no-audit --no-fund)
node "$APP/tools/build-site.mjs" ${DOMAIN:+--domain "$DOMAIN"} --no-zip

say "6/7 ตั้งค่าบริการและ HTTPS"
sed "s#__APP__#$APP#g" "$APP/deploy/kruthaijaifoo.service" > /etc/systemd/system/kruthaijaifoo.service
mkdir -p /var/log/caddy && chown caddy:caddy /var/log/caddy
if [ -n "$DOMAIN" ]; then
  sed "s#__DOMAIN__#$DOMAIN#g" "$APP/deploy/Caddyfile" > /etc/caddy/Caddyfile
else
  printf ':80 {\n\tencode zstd gzip\n\trequest_body {\n\t\tmax_size 8MB\n\t}\n\treverse_proxy 127.0.0.1:3000\n}\n' > /etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl daemon-reload
systemctl enable --now kruthaijaifoo
systemctl restart kruthaijaifoo
systemctl enable caddy
systemctl reload caddy || systemctl restart caddy

ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

say "7/7 สร้างบัญชีเจ้าของร้าน (ใช้เข้าหน้าแอดมิน)"
if sudo -u kjf node "$APP/server/cli.js" list 2>/dev/null | grep -q owner; then
  echo "มีบัญชีเจ้าของร้านอยู่แล้ว"
else
  read -rp "ชื่อผู้ใช้ (ภาษาอังกฤษ เช่น kru): " U
  sudo -u kjf node "$APP/server/cli.js" add "${U:-kru}" --owner
  systemctl restart kruthaijaifoo
fi

sleep 2
if curl -fsS http://127.0.0.1:3000/api/health >/dev/null; then echo "เซิร์ฟเวอร์ทำงานแล้ว"; else echo "เซิร์ฟเวอร์ยังไม่ตอบ ดูสาเหตุด้วย: journalctl -u kruthaijaifoo -n 50"; fi
IP="$(curl -fsS https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
cat <<MSG

==========================================================
 ติดตั้งเสร็จแล้ว
 หน้าร้าน   : ${DOMAIN:+https://$DOMAIN/}${DOMAIN:-http://$IP/}
 หน้าแอดมิน : ${DOMAIN:+https://$DOMAIN/}${DOMAIN:-http://$IP/}admin.html

 ขั้นต่อไป
 1) ชี้โดเมน: ตั้ง A record ของ ${DOMAIN:-โดเมน} และ www ไปที่ $IP
 2) ใส่คีย์และอีเมล:  sudo nano $APP/server/.env
    แล้วสั่ง:          sudo systemctl restart kruthaijaifoo
 3) อัปเดตเว็บครั้งต่อไป: sudo bash $APP/deploy/update.sh
==========================================================
MSG
