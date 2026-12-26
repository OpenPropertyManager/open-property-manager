import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 43217);

/** Also used by e2e/accounts.spec.ts to run the setup command. */
export const accountsEnv = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
  BETTER_AUTH_SECRET: "test-only-".repeat(4),
  APP_URL: `http://localhost:${port + 3}`,
  SIGN_IN_LIMIT: "50",
};

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 5,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}`, channel: process.env.CI ? undefined : "chrome", locale: "en-GB", screenshot: "only-on-failure" },
  projects: [
    { name: "phone", testMatch: "phone.spec.ts", use: { ...devices["Pixel 7"], channel: process.env.CI ? undefined : "chrome", locale: "en-GB" } },
    { name: "desktop", testIgnore: "phone.spec.ts", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome", viewport: { width: 1440, height: 900 }, locale: "en-GB" } },
  ],
  webServer: [
    { command: `npx next start -p ${port}`, port, reuseExistingServer: false, env: { ANTHROPIC_API_KEY: "", DATABASE_URL: "" } },
    // The same build with a stand-in for the AI provider: no key and no cost.
    { command: `node e2e/fake-ai.mjs ${port + 1}`, port: port + 1, reuseExistingServer: false },
    { command: `npx next start -p ${port + 2}`, port: port + 2, reuseExistingServer: false, env: { ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://localhost:${port + 1}`, AI_MODEL: "stand-in", DATABASE_URL: "" } },
    // The static site as GitHub Pages serves it, when it has been built.
    ...(existsSync("out/index.html") ? [{ command: `node e2e/static.mjs ${port + 4}`, port: port + 4, reuseExistingServer: false }] : []),
    // With accounts, when there is a PostgreSQL database to test with.
    ...(process.env.TEST_DATABASE_URL
      ? [{ command: `npx tsx scripts/setup.ts && npx next start -p ${port + 3}`, port: port + 3, reuseExistingServer: false, env: { ...accountsEnv, ANTHROPIC_API_KEY: "", MOLLIE_API_KEY: "test_key", MOLLIE_API_URL: `http://localhost:${port + 5}` } },
        { command: `node e2e/fake-pay.mjs ${port + 5}`, port: port + 5, reuseExistingServer: false }]
      : []),
  ],
});
