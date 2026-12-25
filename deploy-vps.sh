#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "======================================================="
echo "   Automatic AriaPlay VPS server setup"
echo "======================================================="

if [ ! -f ./server/.env ]; then
  cp ./server/.env.example ./server/.env
  JWT_RAND=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  VPS_IP=$(curl -s --max-time 4 https://api.ipify.org || hostname -I | awk '{print $1}')
  sed -i "s|JWT_SECRET=.*|JWT_SECRET=${JWT_RAND}|g" ./server/.env
  sed -i "s|PUBLIC_URL=.*|PUBLIC_URL=http://${VPS_IP}:8080|g" ./server/.env
  sed -i "s|DEV_MODE=true|DEV_MODE=false|g" ./server/.env
  echo "[OK] Created ./server/.env. Configure SMTP and SMS provider settings before going live."
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[*] Installing Docker on the VPS..."
  curl -fsSL https://get.docker.com | sh
fi

mkdir -p ./server/data/games ./server/data/covers

echo "[*] Building and starting the AriaPlay server container..."
docker compose down 2>/dev/null || true
docker compose up -d --build

echo ""
echo "======================================================="
echo "  AriaPlay server started successfully on your VPS!"
echo "  Launcher server address:"
echo "  http://$(curl -s --max-time 4 https://api.ipify.org || hostname -I | awk '{print $1}'):8080"
echo "  Default administrator username: admin"
echo "  Default administrator password: Admin1234! (Change it in server/.env!)"
echo "======================================================="
