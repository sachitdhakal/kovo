import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:5182',
    channel: 'chrome',
  },
  projects: [1366, 390, 320].map((width) => ({
    name: 'width-' + width,
    use: { viewport: { width, height: 850 } },
  })),
  webServer: {
    env: { VITE_KOVO_API: '' },
    command: 'npm run dev -- --host 127.0.0.1 --port 5182 --strictPort',
    url: 'http://127.0.0.1:5182',
  },
})
