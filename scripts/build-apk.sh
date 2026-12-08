#!/usr/bin/env bash
# Build the release APK (JS bundle embedded, signed with the debug keystore) inside Docker.
# Runs on a Linux host with Docker; from a Mac use scripts/build-apk-remote.sh.
# Usage: EXPO_PUBLIC_CG_PROXY_URL=https://your-proxy.vercel.app scripts/build-apk.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="${CACHE_DIR:-$ROOT/../cache}"
IMAGE="${IMAGE:-tailwatch-android:v2}"
mkdir -p "$CACHE/gradle" "$CACHE/npm" "$ROOT/dist-apk"
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker build -t "$IMAGE" -f "$ROOT/docker/android.Dockerfile" "$ROOT/docker"
docker run --rm \
  -e EXPO_PUBLIC_CG_PROXY_URL="${EXPO_PUBLIC_CG_PROXY_URL:-}" \
  -e EXPO_PUBLIC_DEVNET_RPC="${EXPO_PUBLIC_DEVNET_RPC:-}" \
  -e TAILWATCH_TEST_CLEARTEXT="${TAILWATCH_TEST_CLEARTEXT:-}" \
  -e APK_NAME="${APK_NAME:-tailwatch-release.apk}" -e CI=1 -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -v "$ROOT":/work -v "$CACHE/gradle":/root/.gradle -v "$CACHE/npm":/root/.npm \
  -w /work "$IMAGE" bash -lc '
    set -euo pipefail
    trap "chown -R $HOST_UID:$HOST_GID /work/android /work/dist-apk /work/node_modules /work/.expo 2>/dev/null || true" EXIT
    npm ci --no-audit --no-fund
    npx expo prebuild -p android --clean --no-install
    cd android
    ./gradlew --no-daemon -q assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
    cp app/build/outputs/apk/release/app-release.apk /work/dist-apk/${APK_NAME:-tailwatch-release.apk}
    ls -la /work/dist-apk'
