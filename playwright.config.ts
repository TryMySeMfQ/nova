import { defineConfig, devices } from "@playwright/test";

// Load local Supabase settings (if any) so tests can tell whether the backend
// is configured. Already-set variables win. CI has no .env.local, so tests that
// need Supabase are skipped there.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: fine.
}

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // One shared Supabase project: parallel workers made the desktop and mobile projects
  // race on the same backend (rate limits and sign-up e-mails), so run serially.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
