import type { ExpoConfig } from "expo/config";

/**
 * Build-time configuration. Only PUBLIC values belong here: the API base URL and app id.
 * Never put provider API keys or other secrets in the mobile bundle.
 *   PSYCOACH_API_URL         e.g. https://api.psycoach.example (default: Android emulator -> host)
 *   PSYCOACH_ANDROID_PACKAGE default com.psycoach.app
 */
const apiUrl = process.env.PSYCOACH_API_URL ?? "http://10.0.2.2:3000";
const androidPackage = process.env.PSYCOACH_ANDROID_PACKAGE ?? "com.psycoach.app";

const config: ExpoConfig = {
  name: "PsychCoach",
  slug: "psycoach",
  scheme: "psycoach",
  version: "0.1.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#fbf9f5",
  android: {
    package: androidPackage,
    versionCode: 1,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#111a2e" },
    permissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.INTERNET",
      "android.permission.ACCESS_NETWORK_STATE",
    ],
    // Least privilege: drop permissions merged in by libraries that PsychCoach doesn't use.
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
    ],
  },
  plugins: [
    "expo-router",
    // Cleartext HTTP is only enabled when the configured API URL is http:// (local development).
    ["expo-build-properties", { android: { usesCleartextTraffic: apiUrl.startsWith("http://") } }],
    "expo-secure-store",
    [
      "expo-audio",
      {
        microphonePermission:
          "PsychCoach uses your microphone only during voice practice sessions with a fictional client. Audio is processed in real time and never recorded by PsychCoach.",
      },
    ],
    [
      "expo-splash-screen",
      { image: "./assets/splash.png", backgroundColor: "#111a2e", imageWidth: 200 },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: { apiUrl, eas: { projectId: process.env.EAS_PROJECT_ID } },
};

export default config;
