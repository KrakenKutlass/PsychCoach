# Android app (`apps/mobile`)

Native Expo / React Native app (not a web wrapper) using the same backend and contract as the web app.

- Application ID: `com.psycoach.app` (override with `PSYCOACH_ANDROID_PACKAGE`)
- App name: PsychCoach; placeholder brand icon, adaptive icon and splash in `assets/`
- API base URL: build-time `PSYCOACH_API_URL` (public value only; default `http://10.0.2.2:3000`,
  the Android emulator's alias for the host machine). Cleartext HTTP is only enabled when the URL is `http://`.
- Auth: Better Auth bearer token (`set-auth-token` header) stored in `expo-secure-store`
  (Android Keystore-backed). No provider keys or secrets are ever bundled.
- Permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `RECORD_AUDIO` (with an in-app explanation shown
  before the system prompt). External storage permissions are blocked.
- Screens: sign in / register, dashboard, scenario library + filters, scenario details,
  simulation room, session report, history, progress, settings & privacy.
- Resilience: offline banner (NetInfo), automatic GET retries with backoff, idempotent message
  retries (same `clientMessageId`), transcript resync on reconnect and on app foreground,
  401 → sign-out.

## Run in development

```bash
pnpm install
pnpm dev                                         # backend on :3000
pnpm --filter @psycoach/mobile start             # then press "a" for an Android emulator
```

For a physical device on the same network: `PSYCOACH_API_URL=http://<your-LAN-IP>:3000 pnpm --filter @psycoach/mobile start`,
and add that origin to `AUTH_TRUSTED_ORIGINS` if needed.

## Build an installable APK

### Option A — EAS Build (cloud; recommended for signed builds)

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build --platform android --profile preview    # APK; set the API URL in eas.json "preview.env"
npx eas-cli build --platform android --profile production # AAB for Google Play
```

EAS manages the signing keystore. Set `PSYCOACH_API_URL` per profile in `eas.json`.

### Option B — local Gradle build (no Expo account)

```bash
PSYCOACH_API_URL=https://your-api.example scripts/build-apk-local.sh
# output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

The script installs the Android command-line tools, platform 37, build-tools 37.0.0, NDK 27.1 and
CMake into `$ANDROID_HOME` (default `/opt/android-sdk`), runs `expo prebuild`, then
`./gradlew assembleRelease` for `arm64-v8a` (set `PSYCOACH_ANDROID_ARCHS=arm64-v8a,armeabi-v7a,x86_64`
for more ABIs). Requires JDK 17+ and ~15 GB of disk.

**Signing:** the script never uses the public debug key (debug-signed APKs are routinely flagged
as PUA by mobile antivirus). Supply your own keystore with `PSYCOACH_KEYSTORE`,
`PSYCOACH_KEYSTORE_PASSWORD`, `PSYCOACH_KEY_ALIAS` and `PSYCOACH_KEY_PASSWORD`, or let the script
generate one in `~/.psycoach/` (outside the repo, `chmod 600`). Back that keystore up: Android only
accepts updates signed with the same key. Never commit it. The script fails if the result is still
debug-signed. `PSYCOACH_API_URL` is required; a non-HTTPS URL enables cleartext traffic and prints a warning.

Install on a device/emulator: `adb install -r app-release.apk`.

## Verification performed in this repository

- `pnpm --filter @psycoach/mobile typecheck` — passes.
- `pnpm --filter @psycoach/mobile test` — API client connectivity (bearer, retries, idempotent
  message retry, 401 handling, contract validation) and core navigation screens.
- `pnpm --filter @psycoach/mobile export:android` — Hermes bundle compiles (1,266 modules).
- `expo prebuild` generates the native project with the expected application id and permissions.
- `scripts/build-apk-local.sh` produced `app-release.apk` (arm64-v8a, ~31 MB) in ~13 minutes on a
  4-core Linux machine. `aapt2 dump badging` confirms `package=com.psycoach.app`,
  `versionName=0.1.0`, `targetSdkVersion=36`, label "PsychCoach", `RECORD_AUDIO`; `apksigner`
  showed the first build was signed with the Android **debug** certificate; the script now signs
  with a release keystore instead (verified: `CN=PsychCoach`, `usesCleartextTraffic=false` with an HTTPS URL).
- The APK was **not** installed or run on a device/emulator in this environment.

## Not yet implemented on Android

- **Live voice streaming.** The app shows the microphone explanation, requests the permission and
  checks voice availability with the backend, but realtime audio streaming (WebRTC via
  `react-native-webrtc` + a development build) is not implemented. Text practice is fully supported,
  and voice works in the web app when a provider is configured.
- **In-app purchases.** Subscriptions are managed on the website. Selling digital subscriptions
  inside a Google Play app generally requires Google Play Billing — a product/legal decision before
  adding upgrade flows to the Android app.
- Account deletion and data export open the web settings page.
