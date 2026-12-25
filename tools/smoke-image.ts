// Exercise a disposable release image on the build machine. Never target a live game.
import manifest from '../apps/server/package.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import type { Access, ClientEvents, ServerEvents } from '../packages/protocol/src/index'

const image = process.argv[2]
assert(image && !image.startsWith('-'), 'Supply the image built for this architecture.')
const origin = 'https://oil.packfam.ca'
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
const id = docker(
  'run',
  '--detach',
  '--rm',
  '--read-only',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--tmpfs=/app/data:rw,uid=1000,gid=1000,mode=0700',
  '--publish=127.0.0.1::3000',
  '--env=PUBLIC_WEB_URL=' + origin,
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
  console.log('Image passed health, origin rejection, SQLite room creation, polling and WebSocket resume.')
} finally {
  docker('stop', '--time=10', id)
}
