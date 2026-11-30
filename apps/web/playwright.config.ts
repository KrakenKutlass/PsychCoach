import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    // Requires `pnpm build` first. Uses the test database and mocked AI (no provider keys).
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgresql://psycoach:psycoach@localhost:5432/psycoach_test",
      APP_URL: `http://localhost:${PORT}`,
      AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123456789",
      RATE_LIMIT_DISABLED: "true",
      AI_TEXT_PROVIDER: "",
      AI_VOICE_PROVIDER: "",
      STRIPE_SECRET_KEY: "",
    },
  },
});
