#!/usr/bin/env bash
# Runs the walkthrough on the one running emulator or simulator, with the app installed and `pnpm demo` running.
# Usage: demo/run.sh android|ios <output folder>
set -uo pipefail
platform=$1
mkdir -p "$2"
out=$(cd "$2" && pwd)
cd "$(dirname "$0")"
failed=0
maestro test --test-output-dir "$out/debug/warm-up" 0-warm-up.yaml || true
for flow in 1-tour 2-report 3-staff; do
  if [ "$platform" = android ]; then
    adb shell rm -f /sdcard/demo.mp4
    adb shell screenrecord --bit-rate 6000000 /sdcard/demo.mp4 & # stops by itself after 3 minutes
  else
    xcrun simctl io booted recordVideo --codec h264 --force "$out/$flow.mp4" &
  fi
  recorder=$!
  sleep 4
  if ! maestro test --debug-output "$out/debug" --flatten-debug-output --test-output-dir "$out/$flow" "$flow.yaml"; then
    failed=1
    maestro hierarchy > "$out/$flow-failed.json" 2>/dev/null
  fi
  if [ "$platform" = android ]; then
    adb shell pkill -INT screenrecord
    wait "$recorder"
    adb pull /sdcard/demo.mp4 "$out/$flow.mp4"
  else
    kill -INT "$recorder"
    wait "$recorder"
  fi
done
find "$out" -name '[0-9][0-9]-*.png' -exec cp {} "$out" \; 2>/dev/null
exit $failed
