import { defineConfig } from "playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 30000,
  webServer: [
    {
      command: "npm start",
      url: "http://127.0.0.1:3000/health",
      reuseExistingServer: false,
    },
    {
      command:
        "npm exec -- vite client --host 127.0.0.1 --port 5183 --strictPort",
      url: "http://127.0.0.1:5183",
      reuseExistingServer: false,
    },
  ],
  use: {
    baseURL: "http://127.0.0.1:3000",
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
});
