import { defineConfig } from 'vite'
import manifest from './package.json' with { type: 'json' }
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'king-oil-release',
      transformIndexHtml() {
        return [{ tag: 'meta', attrs: { name: 'king-oil-version', content: manifest.version } }]
      },
    },
  ],
  base: process.env.VITE_BASE || './',
  build: { chunkSizeWarningLimit: 1250 },
})
