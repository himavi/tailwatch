#!/usr/bin/env bash
# Start a headless Android emulator in Docker (Linux host with /dev/kvm), on the tw-net network
# so it can reach a local proxy (tw-proxy) and validator (tw-validator). Test use only.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="${IMAGE:-tailwatch-android:v2}"
EMU_DIR="${EMU_DIR:-$ROOT/../emu}"
docker rm -f tw-emu >/dev/null 2>&1 || true
docker run -d --name tw-emu --network tw-net --device /dev/kvm \
  -v "$EMU_DIR":/emu -v "$ROOT/scripts":/scripts -v "$ROOT/dist-apk":/apk "$IMAGE" bash -lc '
    node /scripts/tcp-forward.mjs 8787=tw-proxy:8787 8899=tw-validator:8899 &
    echo no | avdmanager create avd -n tw -k "system-images;android-35;google_apis;x86_64" -d pixel_7 --force >/dev/null
    emulator -avd tw -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect -no-snapshot -memory 3072 -cores 4' >/dev/null
docker exec tw-emu bash -lc 'adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = "1" ]; do sleep 3; done; echo booted'
