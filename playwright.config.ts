import { defineConfig, devices } from '@playwright/test'

// Em ambientes sem o Chromium do Playwright, aponte PLAYWRIGHT_CHROME_PATH para um Chrome instalado.
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH || undefined

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'on-first-retry' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
})
