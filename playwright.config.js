const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'npm --prefix backend start',
      url: 'http://127.0.0.1:3001/api/auth/me',
      env: {
        JWT_SECRET: 'test-jwt-secret',
        // MAG-63: e2e tests always use the mock AI, never a real AI key from backend/.env.
        AI_PROVIDER: 'mock',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
    {
      command: 'npm --prefix frontend run dev -- --port 5173 --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
  ],
});
