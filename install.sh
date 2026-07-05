#!/usr/bin/env bash
set -e

echo "=================================="
echo "  Web Check — Install Dependencies"
echo "=================================="
echo ""

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "ERROR: Node.js tidak ditemukan. Install Node.js 20+ terlebih dahulu."
  exit 1
fi

# Check pnpm
if ! command -v pnpm &>/dev/null; then
  echo "pnpm tidak ditemukan, menginstall pnpm..."
  npm install -g pnpm
fi

echo "Node version : $(node -v)"
echo "pnpm version : $(pnpm -v)"
echo ""

# Install semua dependencies dari root (recursive ke semua workspace)
echo "[1/3] Menginstall semua workspace dependencies..."
pnpm install
echo ""

# Build shared packages yang dibutuhkan api-server
echo "[2/3] Build shared packages (db, api-spec, api-zod)..."
pnpm --filter @workspace/db run build 2>/dev/null || true
pnpm --filter @workspace/api-spec run build 2>/dev/null || true
pnpm --filter @workspace/api-zod run build 2>/dev/null || true
pnpm --filter @workspace/api-client-react run build 2>/dev/null || true
echo ""

# Build api-server
echo "[3/3] Build API server..."
pnpm --filter @workspace/api-server run build
echo ""

echo "=================================="
echo "  Selesai! Semua siap dijalankan."
echo "=================================="
echo ""
echo "Jalankan aplikasi:"
echo "  API server  : pnpm --filter @workspace/api-server run dev"
echo "  Frontend    : pnpm --filter @workspace/web-check run dev"
echo ""
echo "Atau jalankan keduanya sekaligus:"
echo "  pnpm run dev"
echo ""
