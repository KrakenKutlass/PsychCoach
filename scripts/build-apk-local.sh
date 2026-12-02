#!/usr/bin/env bash
# Builds an installable PsychCoach APK locally without EAS (Linux, JDK 17+).
# Usage: PSYCOACH_API_URL=https://your-api.example scripts/build-apk-local.sh
# Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
#
# Signing: the APK is signed with a RELEASE keystore, never the public debug key (debug-signed
# APKs are commonly flagged by mobile antivirus as PUA). Provide your own via
#   PSYCOACH_KEYSTORE, PSYCOACH_KEYSTORE_PASSWORD, PSYCOACH_KEY_ALIAS, PSYCOACH_KEY_PASSWORD
# or one is generated on first run in ~/.psycoach/ (outside the repo). BACK IT UP: updates to an
# installed app must be signed with the same key.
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

API_URL="${PSYCOACH_API_URL:-}"
if [ -z "$API_URL" ]; then
  echo "[apk] set PSYCOACH_API_URL to the backend URL the phone will use (https://...)" >&2
  exit 1
fi
case "$API_URL" in
  https://*) ;;
  *) echo "[apk] WARNING: $API_URL is not HTTPS; the app will allow cleartext traffic (emulator/dev use only)" >&2 ;;
esac

if [ -z "${PSYCOACH_KEYSTORE:-}" ]; then
  KDIR="$HOME/.psycoach"
  export PSYCOACH_KEYSTORE="$KDIR/psycoach-release.jks"
  if [ ! -f "$PSYCOACH_KEYSTORE" ]; then
    echo "[apk] generating a release keystore at $PSYCOACH_KEYSTORE"
    mkdir -p "$KDIR" && chmod 700 "$KDIR"
    pw="$(openssl rand -base64 24 | tr -d '/+=')"
    keytool -genkeypair -noprompt -keystore "$PSYCOACH_KEYSTORE" -storetype PKCS12 -alias psycoach \
      -keyalg RSA -keysize 3072 -validity 10000 -storepass "$pw" -keypass "$pw" \
      -dname "CN=PsychCoach, O=PsychCoach" > /dev/null
    printf 'PSYCOACH_KEYSTORE_PASSWORD=%s\nPSYCOACH_KEY_ALIAS=psycoach\nPSYCOACH_KEY_PASSWORD=%s\n' "$pw" "$pw" > "$KDIR/keystore.env"
    chmod 600 "$PSYCOACH_KEYSTORE" "$KDIR/keystore.env"
  fi
  # shellcheck disable=SC1091
  set -a && . "$KDIR/keystore.env" && set +a
fi
: "${PSYCOACH_KEYSTORE_PASSWORD:?missing}" "${PSYCOACH_KEY_ALIAS:?missing}" "${PSYCOACH_KEY_PASSWORD:?missing}"

cd "$ROOT/apps/mobile"
CI=1 EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install
cd android
# Android Gradle Plugin's injected signing properties override the template's debug signing config.
./gradlew --no-daemon assembleRelease -PreactNativeArchitectures="$ARCHS" \
  -Pandroid.injected.signing.store.file="$PSYCOACH_KEYSTORE" \
  -Pandroid.injected.signing.store.password="$PSYCOACH_KEYSTORE_PASSWORD" \
  -Pandroid.injected.signing.key.alias="$PSYCOACH_KEY_ALIAS" \
  -Pandroid.injected.signing.key.password="$PSYCOACH_KEY_PASSWORD"
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
if "$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --print-certs "$APK" 2>/dev/null | grep -q "CN=Android Debug"; then
  echo "[apk] ERROR: APK is still debug-signed" >&2
  exit 1
fi
echo "[apk] built: $ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
