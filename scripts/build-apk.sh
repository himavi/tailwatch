#!/usr/bin/env bash
# Build a release APK (JS bundle embedded, signed with the debug keystore) inside Docker.
# Runs on a Linux host with Docker. From a Mac, use scripts/build-apk-remote.sh instead.
# Usage: EXPO_PUBLIC_CG_PROXY_URL=https://your-proxy.vercel.app scripts/build-apk.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="${CACHE_DIR:-$ROOT/../cache}"
mkdir -p "$CACHE/gradle" "$CACHE/npm" "$ROOT/dist-apk"
docker image inspect tailwatch-android >/dev/null 2>&1 || docker build -t tailwatch-android -f "$ROOT/docker/android.Dockerfile" "$ROOT/docker"
docker run --rm \
  -e EXPO_PUBLIC_CG_PROXY_URL="${EXPO_PUBLIC_CG_PROXY_URL:-}" \
  -e EXPO_PUBLIC_SPONSOR_URL="${EXPO_PUBLIC_SPONSOR_URL:-}" \
  -e CI=1 \
  -v "$ROOT":/work -v "$CACHE/gradle":/root/.gradle -v "$CACHE/npm":/root/.npm \
  -w /work tailwatch-android bash -lc '
    set -euo pipefail
    npm ci --no-audit --no-fund || npm install --no-audit --no-fund
    npx expo prebuild -p android --clean --no-install
    cd android
    echo "reactNativeArchitectures=arm64-v8a,x86_64" >> gradle.properties
    ./gradlew --no-daemon -q assembleRelease
    cp app/build/outputs/apk/release/app-release.apk /work/dist-apk/tailwatch-release.apk
    ls -la /work/dist-apk'
