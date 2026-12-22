import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  // Chỉ dùng trong file cấu hình này, không lọt vào code chạy trên trình duyệt.
  const env = loadEnv(mode, '..', ['BACKEND_', 'FRONTEND_'])

  return {
    plugins: [react()],
    server: {
      port: Number(env.FRONTEND_PORT ?? 5173),
      strictPort: true,
      proxy: {
        // 127.0.0.1 thay vì localhost: tránh lỗi Node trên Windows thử IPv6 trước.
        '/api': `http://127.0.0.1:${env.BACKEND_PORT ?? 8080}`,
      },
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: './src/test-setup.ts',
    },
  }
})
