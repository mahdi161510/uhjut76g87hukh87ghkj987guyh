#!/usr/bin/env bash
set -euo pipefail

echo "======================================================="
echo "   راه‌اندازی خودکار سرور VPS لانچر AriaPlay (آریاپلی)"
echo "======================================================="

if [ ! -f ./server/.env ]; then
  cp ./server/.env.example ./server/.env
  JWT_RAND=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  VPS_IP=$(curl -s --max-time 4 https://api.ipify.org || hostname -I | awk '{print $1}')
  sed -i "s|JWT_SECRET=.*|JWT_SECRET=${JWT_RAND}|g" ./server/.env
  sed -i "s|PUBLIC_URL=.*|PUBLIC_URL=http://${VPS_IP}:8080|g" ./server/.env
  sed -i "s|DEV_MODE=true|DEV_MODE=false|g" ./server/.env
  echo "[✓] فایل تنظیمات ./server/.env ساخته شد (لطفاً مشخصات SMTP و پنل پیامک را داخل آن وارد کنید)."
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[*] در حال نصب Docker روی VPS..."
  curl -fsSL https://get.docker.com | sh
fi

mkdir -p ./server/data/games ./server/data/covers

echo "[*] ساخت و اجرای کانتینر سرور AriaPlay..."
docker compose down 2>/dev/null || true
docker compose up -d --build

echo ""
echo "======================================================="
echo "  سرور AriaPlay با موفقیت روی VPS شما اجرا شد!"
echo "  آدرس اتصال در نرم‌افزار لانچر:"
echo "  http://$(curl -s --max-time 4 https://api.ipify.org || hostname -I | awk '{print $1}'):8080"
echo "  نام کاربری مدیر: admin"
echo "  رمز عبور مدیر: Admin1234! (حتماً داخل server/.env تغییر دهید!)"
echo "======================================================="
