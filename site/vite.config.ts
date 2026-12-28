import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { buildInfo } from './scripts/build-info.mjs'

// For working on accounts: a local ApiSpark, reached through this server so that its session cookie is accepted.
// Start with VITE_ACCOUNTS=on, VITE_API_BASE_URL= (empty) and API_PROXY set to its address.
const proxy = process.env.API_PROXY ? { '/api': process.env.API_PROXY } : undefined

export default defineConfig({
  base: '/',
  define: { __BUILD_INFO__: JSON.stringify(buildInfo()) },
  plugins: [react(), tailwindcss()],
  // Prevent dependency optimization from crawling archived HTML under public/data.
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    proxy,
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
  preview: {
    proxy,
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
})
