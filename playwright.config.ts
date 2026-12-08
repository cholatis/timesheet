import { defineConfig, devices } from "@playwright/test"

// E2E against the real Supabase project (data is created and removed per test).
// App runs on port 3100 (`pnpm dev`); an already running dev server is reused.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100"

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // dev server compiles on first hit; WebKit is slower to hydrate
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "android-chrome", use: { ...devices["Pixel 7"] } },
    { name: "ios-safari", use: { ...devices["iPhone 14"] } },
  ],
  webServer: {
    command: "pnpm dev",
    url: `${baseURL}/login`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
