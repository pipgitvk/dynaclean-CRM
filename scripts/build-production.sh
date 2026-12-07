#!/usr/bin/env bash
# Run on the VPS — log to file so SSH drop does not kill the build.
set -euo pipefail
cd "$(dirname "$0")/.."

LOG="${1:-/var/www/dynaclean-CRM/build.log}"
rm -rf .next

export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=8192"
export NEXT_TELEMETRY_DISABLED=1

echo "=== Build started $(date -Is) ===" | tee "$LOG"
echo "Logging to $LOG — monitor: tail -f $LOG" | tee -a "$LOG"

# Turbopack: faster on VPS. For webpack: npm run build:webpack
npm run build 2>&1 | tee -a "$LOG"

echo "=== Build finished $(date -Is) ===" | tee -a "$LOG"
echo "Restart: pm2 restart crm-app" | tee -a "$LOG"