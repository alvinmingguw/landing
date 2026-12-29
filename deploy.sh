#!/usr/bin/env bash
# Deploy alvinmingguw landing ke service alvin-landing (:5200)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
echo "[deploy] syncing $DIR -> /app/alvin-landing"
cp "$DIR/index.html" /app/alvin-landing/index.html
cp "$DIR/README.md" /app/alvin-landing/README.md
mkdir -p /app/alvin-landing/assets
cp -R "$DIR/assets/." /app/alvin-landing/assets/
mkdir -p /app/alvin-landing/audio
cp -R "$DIR/audio/." /app/alvin-landing/audio/
mkdir -p /app/alvin-landing/booking
cp -R "$DIR/booking/." /app/alvin-landing/booking/
echo "[deploy] restarting alvin-landing.service"
systemctl restart alvin-landing.service
echo "[deploy] done."
