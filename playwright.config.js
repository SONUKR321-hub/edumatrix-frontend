import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4186",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: "node server/start.mjs",
    url: "http://127.0.0.1:4186",
    env: { PORT: "4186", EDU_DB: ":memory:" },
    reuseExistingServer: false,
  },
});
