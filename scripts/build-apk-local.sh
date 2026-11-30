#!/usr/bin/env bash
# Builds an installable PsyCoach APK locally without EAS (Linux, JDK 17+).
# Usage: PSYCOACH_API_URL=https://your-api.example scripts/build-apk-local.sh
# Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
# NOTE: the release build is signed with the template DEBUG keystore. For distribution,
# configure a real upload keystore (see docs/android.md) or use EAS Build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
ARCHS="${PSYCOACH_ANDROID_ARCHS:-arm64-v8a}"

if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "[apk] installing Android command-line tools into $ANDROID_HOME"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  tmp="$(mktemp -d)"
  curl -fsSL -o "$tmp/tools.zip" https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
  unzip -q "$tmp/tools.zip" -d "$tmp"
  mv "$tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
fi
SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
yes | "$SDKM" --licenses > /dev/null || true
"$SDKM" "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1" > /dev/null

cd "$ROOT/apps/mobile"
CI=1 EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install
cd android
./gradlew --no-daemon assembleRelease -PreactNativeArchitectures="$ARCHS"
echo "[apk] built: $ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
