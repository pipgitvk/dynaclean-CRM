#!/usr/bin/env bash
# Full clean production build (fixes MODULE_NOT_FOUND from stale/partial .next + Turbopack).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "Removing old .next …"
rm -rf .next

echo "Installing dependencies (if needed) …"
npm ci --omit=dev 2>/dev/null || npm install --omit=dev

echo "Building (turbopack default; use npm run build:webpack if needed), 8GB heap …"
export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=8192"
export NEXT_TELEMETRY_DISABLED=1
npm run build

echo "Restart PM2 manually: pm2 restart crm-app"