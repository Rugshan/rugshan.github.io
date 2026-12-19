import { defineConfig, devices } from '@playwright/test';

const port = 4329;

// Tests run against the production build, because that is what GitHub Pages serves.
export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  // The page loads fonts and scripts from third-party CDNs, so allow for a slow one in CI.
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
