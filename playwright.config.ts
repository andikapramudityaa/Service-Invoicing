import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Load the same .env the app uses so E2E credentials and the seeded database match it.
// Existing process environment variables take precedence over values from .env.
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    viewport: { width: 1440, height: 1024 },
    trace: "retain-on-failure",
  },
});
