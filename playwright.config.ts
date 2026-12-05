import { defineConfig } from "@playwright/test";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const baseURL = "http://127.0.0.1:4190/pdf-workbench/";

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4190 --strictPort --bypass-lock --base /pdf-workbench/",
    url: baseURL,
  },
});
