import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': process.env.AQUAYATRA_DEV_API_ORIGIN ?? 'http://127.0.0.1:5001',
    },
  },
})
