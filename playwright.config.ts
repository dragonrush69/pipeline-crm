import { defineConfig, devices } from "@playwright/test";

// F-064: every end-to-end test runs on four device profiles.
// iPad and phone use WebKit (the engine behind Safari) with real touch input.
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/playwright",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e.json" }], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "ipad-landscape",
      use: { ...devices["iPad Pro 11 landscape"], viewport: { width: 1180, height: 820 }, browserName: "webkit" },
    },
    {
      name: "ipad-portrait",
      use: { ...devices["iPad Pro 11"], viewport: { width: 820, height: 1180 }, browserName: "webkit" },
    },
    { name: "phone", use: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 }, browserName: "webkit" } },
  ],
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000/login",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
