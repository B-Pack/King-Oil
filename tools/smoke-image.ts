// Exercise a disposable release image on the build machine. Never target a live game.
import manifest from '../apps/server/package.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import type { Access, ClientEvents, ServerEvents } from '../packages/protocol/src/index'

const image = process.argv[2]
assert(image && !image.startsWith('-'), 'Supply the image built for this architecture.')
const origin = 'https://oil.packfam.ca'
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
// The simulation is private runtime input, never part of the image layers.
docker(
  'run',
  '--rm',
  '--network=none',
  '--entrypoint=sh',
  image,
  '-c',
  'test ! -e /app/King-Oil-Discs.mjs && test ! -e /app/refs',
)
const id = docker(
  'run',
  '--detach',
  '--rm',
  '--read-only',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--tmpfs=/app/data:rw,uid=1000,gid=1000,mode=0700',
  '--mount=type=bind,source=' + resolve('King-Oil-Discs.mjs') + ',target=/app/King-Oil-Discs.mjs,readonly',
  '--publish=127.0.0.1::3000',
  '--env=PUBLIC_WEB_URL=' + origin,
  '--env=PUBLIC_API_URL=' + origin,
  '--env=ALLOWED_ORIGINS=' + origin,
  image,
)
try {
  const binding = docker('port', id, '3000/tcp')
  assert.match(binding, /^127\.0\.0\.1:\d+$/)
  const base = 'http://' + binding
  let healthy = false
  for (let i = 0; i < 40 && !healthy; i++) {
    await sleep(250)
    const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }).catch(() => null)
    if (r?.ok) {
      assert.deepEqual(await r.json(), { ok: true })
      healthy = true
    }
  }
  assert(healthy, 'The image failed its health check.')
  const version = await fetch(base + '/version')
  assert.equal(version.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await version.json(), { version: manifest.version })
  const home = await fetch(base + '/', { redirect: 'error' })
  assert.equal(home.status, 200)
  assert.match(home.headers.get('content-type') ?? '', /^text\/html/)
  const html = await home.text()
  assert(html.includes('name="king-oil-version" content="' + manifest.version + '"'))
  assert.match(html, /<script[^>]+src="\/assets\/index-[^"]+\.js"/)
  assert.equal(html, readFileSync('apps/web/dist/index.html', 'utf8'))
  const files = [
    'manifest.webmanifest',
    'sw.js',
    'icons/king-oil.svg',
    ...[180, 192, 512].map((n) => 'icons/king-oil-' + n + '.png'),
    ...readdirSync('apps/web/dist/assets').map((name) => 'assets/' + name),
  ]
  for (const extension of ['.js', '.css', '.mp3', '.woff2'])
    assert(files.some((name) => name.endsWith(extension)))
  for (const file of files) {
    const response = await fetch(base + '/' + file, { redirect: 'error' })
    assert.equal(response.status, 200, file)
    const content = Buffer.from(await response.arrayBuffer())
    assert(content.length && content.equals(readFileSync('apps/web/dist/' + file)), file)
    if (file.endsWith('.js')) {
      assert.match(response.headers.get('content-type') ?? '', /javascript/)
      assert(!content.includes('oil-api.packfam.ca'), file)
    }
  }
  for (const path of ['/King-Oil-Discs.mjs', '/src/server.ts', '/data/king-oil.sqlite', '/.env'])
    assert.equal((await fetch(base + path)).status, 404, path)
  const denied = await fetch(base + '/socket.io/?EIO=4&transport=polling', {
    headers: { Origin: 'https://untrusted.invalid' },
  })
  assert.equal(denied.status, 403)
  async function access(transport: 'polling' | 'websocket', request: Access) {
    const socket: Socket<ServerEvents, ClientEvents> = io(base, {
      transports: [transport],
      extraHeaders: { Origin: origin },
      reconnection: false,
      ackTimeout: 5000,
    })
    try {
      const reply = await socket.emitWithAck('access', request)
      if (!reply.ok || !reply.snapshot) throw new Error('Room access failed on ' + transport)
      assert.equal(socket.io.engine.transport.name, transport)
      return { code: reply.snapshot.code, token: reply.token }
    } finally {
      socket.disconnect()
    }
  }
  const room = await access('polling', { type: 'create', publicCash: false })
  assert(room.token)
  const restored = await access('websocket', { type: 'resume', code: room.code, token: room.token })
  assert(restored.code === room.code)
  await access('websocket', { type: 'join', code: room.code, name: 'Guest', colour: 'red' })
  await access('polling', { type: 'solo', name: 'Solo', colour: 'blue', publicCash: false, bots: ['easy'] })
  console.log(
    'Matched web and server versions, public assets, health, origin rejection, host, resume, join and solo passed.',
  )
} finally {
  docker('stop', '--time=10', id)
}
