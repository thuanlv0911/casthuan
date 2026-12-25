import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin as in production, so the login cookie works without CORS
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
})
