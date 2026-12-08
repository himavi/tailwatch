#!/usr/bin/env bash
# From the Mac: copy the source to a Linux Docker host (default: red-server), build there, copy the APK back.
# Usage: EXPO_PUBLIC_CG_PROXY_URL=https://tailwatch-proxy.vercel.app scripts/build-apk-remote.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${BUILD_HOST:-red-server}"
DIR="${BUILD_DIR:-/data/work/seeker-longtail/src}"
rsync -a --delete --exclude node_modules --exclude .git --exclude android --exclude dist-apk --exclude .expo --exclude proxy/node_modules "$ROOT/" "$HOST:$DIR/"
ssh "$HOST" "cd $DIR && EXPO_PUBLIC_CG_PROXY_URL='${EXPO_PUBLIC_CG_PROXY_URL:-}' CACHE_DIR=$(dirname "$DIR")/cache scripts/build-apk.sh"
mkdir -p "$ROOT/dist-apk"
rsync -a "$HOST:$DIR/dist-apk/tailwatch-release.apk" "$ROOT/dist-apk/"
shasum -a 256 "$ROOT/dist-apk/tailwatch-release.apk"
