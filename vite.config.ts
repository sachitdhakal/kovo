import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tools/**', '**/backups/**'] },
    proxy: {
      '/api/kovo': {
        target: 'http://127.0.0.1:8097',
        changeOrigin: true,
        rewrite: (path) => path.replace('/api/kovo', '/?rest_route=/kovo/v1'),
      },
    },
  },
})
