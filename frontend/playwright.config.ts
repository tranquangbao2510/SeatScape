import { defineConfig } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['FRONTEND_'])

// Cần database, backend và frontend đang chạy sẵn (xem README).
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: `http://localhost:${env.FRONTEND_PORT ?? 5173}`,
    // Dùng Chrome có sẵn trên máy, khỏi tải thêm trình duyệt.
    channel: 'chrome',
  },
})
