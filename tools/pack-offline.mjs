import process from 'node:process'
import console from 'node:console'
// Package only the server and a fresh, same-origin web build. No project
// directory copies, operator configuration, credentials or saved games.
import { build } from 'esbuild'
import { mkdirSync, mkdtempSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import manifest from '../package.json' with { type: 'json' }

if (!process.env.npm_execpath) throw new Error('Run pnpm pack:offline from the repository root.')
mkdirSync('dist', { recursive: true })
const folder = mkdtempSync(resolve('dist', 'King-Oil-' + manifest.version + '-'))
execFileSync(
  process.execPath,
  [
    process.env.npm_execpath,
    '--filter',
    '@king/web',
    'exec',
    'vite',
    'build',
    '--outDir',
    resolve(folder, 'web/dist'),
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, VITE_SERVER_URL: '', VITE_BASE: './', VITE_SOCKET_PATH: '/socket.io/' },
  },
)
await build({
  entryPoints: ['apps/server/src/server.ts'],
  outfile: resolve(folder, 'server/src/table.mjs'),
  platform: 'node',
  format: 'esm',
  target: 'node24',
  bundle: true,
  banner: {
    js: "import {createRequire as makeRequire} from 'node:module';const require=makeRequire(import.meta.url);const __dirname=import.meta.dirname;",
  },
  legalComments: 'linked',
})
copyFileSync('tools/play-local.mjs', resolve(folder, 'play.mjs'))
writeFileSync(
  resolve(folder, 'Start King Oil.cmd'),
  '@echo off\r\ncd /d "%~dp0"\r\nnode play.mjs\r\npause\r\n',
)
copyFileSync('docs/OFFLINE.md', resolve(folder, 'README.md'))
console.log('Offline edition:', folder)
