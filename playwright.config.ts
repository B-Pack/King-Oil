import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 240000,
  expect: { timeout: 17000 },
  workers: 1,
  use: {
    browserName: 'chromium',
    actionTimeout: 20000,
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    },
  },
})
