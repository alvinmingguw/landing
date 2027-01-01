#!/usr/bin/env bash
# Deploy alvinmingguw landing ke service alvin-landing (:5200)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
bun install --frozen-lockfile --ignore-scripts
bun scripts/build.mjs
echo "[deploy] syncing $DIR -> /app/alvin-landing"
cp "$DIR/dist/index.html" /app/alvin-landing/index.html
cp "$DIR/README.md" /app/alvin-landing/README.md
mkdir -p /app/alvin-landing/assets
cp -R "$DIR/dist/assets/." /app/alvin-landing/assets/
mkdir -p /app/alvin-landing/audio
cp -R "$DIR/dist/audio/." /app/alvin-landing/audio/
mkdir -p /app/alvin-landing/booking
cp -R "$DIR/dist/booking/." /app/alvin-landing/booking/
echo "[deploy] restarting alvin-landing.service"
systemctl restart alvin-landing.service
echo "[deploy] done."
