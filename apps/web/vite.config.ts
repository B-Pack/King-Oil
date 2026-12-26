import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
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
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const worker = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
          const digest = createHash('sha256').update(worker)
          const files = [
            'manifest.webmanifest',
            'icons/king-oil.svg',
            ...[180, 192, 512].map((n) => 'icons/king-oil-' + n + '.png'),
          ]
          for (const file of files) digest.update(readFileSync(new URL('./public/' + file, import.meta.url)))
          for (const [file, entry] of Object.entries(bundle)) {
            if (file !== 'index.html' && !/^assets\/[^/]+\.(js|css|woff2?|mp3)$/.test(file)) continue
            digest.update(file).update(entry.type === 'chunk' ? entry.code : entry.source)
            files.push(file)
          }
          const revision = digest.digest('hex').slice(0, 20)
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: `const BUILD_ID = '${revision}', SHELL_FILES = ${JSON.stringify(files.sort())}\n${worker}`,
          })
        },
      },
    },
  ],
  base: process.env.VITE_BASE || './',
  build: { chunkSizeWarningLimit: 1250 },
})
