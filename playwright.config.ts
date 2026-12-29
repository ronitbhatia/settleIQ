import { defineConfig } from "@playwright/test";
const live = process.env.SETTLEIQ_LIVE === "1";
const baseURL = live
  ? "https://ronitbhatia.github.io/settleIQ/"
  : "http://127.0.0.1:4173/settleiq/";
export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    channel: process.platform === "darwin" ? "chrome" : undefined,
  },
  webServer: live ? undefined : { command: "node serve.mjs", url: baseURL },
});
