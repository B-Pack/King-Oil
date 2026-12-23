import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { io, type Socket } from 'socket.io-client'
import { sites, mapRevision } from '@king/config'
import type { Access, ClientEvents, Command, Preview, ServerEvents, Snapshot } from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'
import { createGameServer } from './server'
import { databasePath, socketConfig } from './config'

let server: ReturnType<typeof createGameServer>
let directory: string, path: string, url: string
type Client = Socket<ServerEvents, ClientEvents>
const clients: Client[] = []

async function start(options = socketConfig({})) {
  server = createGameServer(path, options)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw new Error('Expected a test port.')
  url = 'http://127.0.0.1:' + address.port
}

beforeEach(async () => {
  mkdirSync('.local', { recursive: true })
  directory = mkdtempSync('.local/server-test-')
  path = join(directory, 'test.sqlite')
  await start()
})
afterEach(async () => {
  for (const socket of clients.splice(0)) socket.disconnect()
  await server.close()
  rmSync(directory, { recursive: true, force: true })
})

function client(origin?: string, socketPath = '/socket.io/') {
  const socket: Client = io(url, {
    transports: ['websocket'],
    path: socketPath,
    reconnection: false,
    ackTimeout: 2500,
    extraHeaders: origin ? { Origin: origin } : {},
  })
  clients.push(socket)
  return socket
}

async function enter(request: Access) {
  const socket = client()
  let latest: Snapshot
  socket.on('snapshot', (room) => {
    latest = room
  })
  const result = await socket.emitWithAck('access', request)
  if (!result.ok || !result.snapshot || !result.token) throw new Error('Could not enter fixture.')
  latest = result.snapshot
  const { seatId, token } = result
  return {
    socket,
    seatId,
    token,
    get room() {
      return latest
    },
    command(id: string, revision: number, action: Command['action']) {
      return socket.emitWithAck('command', { id, revision, action })
    },
  }
}

async function lobby(publicCash = false) {
  const tv = await enter({ type: 'create', publicCash })
  const { code } = tv.room
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Ada' })
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Bea' })
  return { tv, a, b, code }
}

it('serves a health check, filters origins and never serves source material', async () => {
  expect(await (await fetch(url + '/health')).json()).toMatchObject({ ok: true })
  const forwarded = await fetch(url + '/health', { headers: { 'X-Forwarded-For': '192.0.2.1' } })
  expect(await forwarded.json()).toEqual({ ok: true })
  for (const resource of ['refs/01-board.webp', 'King-Oil-Discs.mjs', '.local/king.sqlite'])
    expect((await fetch(url + '/' + resource)).status).toBe(404)
  const foreign = client('https://example.org')
  await new Promise((resolve) => foreign.once('connect_error', resolve))
  expect(foreign.connected).toBe(false)
  const local = client(url)
  expect(await local.emitWithAck('clock')).toBeGreaterThan(0)
})

it('rejects stale writes, third seats, duplicate colours, guessed credentials and revoked sessions', async () => {
  const { tv, a, b, code } = await lobby(true)
  expect(b.room.seats.map((s) => s.cash)).toEqual([80000, 80000])
  expect(
    (await client().emitWithAck('access', { type: 'join', code, colour: 'yellow', name: 'Cal' })).ok,
  ).toBe(false)
  expect((await client().emitWithAck('access', { type: 'resume', code, token: 'a'.repeat(43) })).ok).toBe(
    false,
  )
  const race = await Promise.all(
    [a, b].map((seat, i) => seat.command('ready' + i, 2, { type: 'ready', ready: true })),
  )
  expect(race.filter((r) => r.ok)).toHaveLength(1)
  expect(race.filter((r) => !r.ok)).toEqual([expect.objectContaining({ revision: 3 })])
  expect((await a.command('deny', 3, { type: 'remove', seatId: b.seatId! })).ok).toBe(false)
  const removed = new Promise<void>((resolve) => b.socket.once('removed', resolve))
  expect((await tv.command('kick', 3, { type: 'remove', seatId: b.seatId! })).ok).toBe(true)
  await removed
  expect((await b.command('no', 4, { type: 'ready', ready: true })).ok).toBe(false)
  expect((await b.socket.emitWithAck('access', { type: 'resume', code, token: b.token })).ok).toBe(false)
  expect((await b.socket.emitWithAck('access', { type: 'join', code, name: 'Cal', colour: 'red' })).ok).toBe(
    false,
  )
  expect(tv.room.bank).toBe(612000)
  const c = await enter({ type: 'join', code, name: 'Cal', colour: 'yellow' })
  expect(c.room.bank).toBe(532000)
})

it('keeps cash private and commits exactly one correct drill across retries, disconnect and SQLite restart', async () => {
  const { tv, a, b, code } = await lobby()
  expect(code).toMatch(/^[A-Z2-9]{6}$/)
  expect(new Set([a.token, b.token, tv.token]).size).toBe(3)
  expect(b.room.seats.map((s) => s.cash)).toEqual([null, 80000])
  const ready = { type: 'ready', ready: true } as const
  expect(await a.command('a', 2, ready)).toEqual({ ok: true, revision: 3 })
  expect(await b.command('b', 3, ready)).toEqual({ ok: true, revision: 4 })
  expect(await tv.command('start', 4, { type: 'start' })).toEqual({ ok: true, revision: 5 })
  expect(await a.command('land', 5, { type: 'buy', plot: 1 })).toEqual({ ok: true, revision: 6 })
  expect(await b.command('land', 6, { type: 'buy', plot: 2 })).toEqual({ ok: true, revision: 7 })
  expect(tv.room.seats.map((s) => s.cash)).toEqual([null, null])
  expect(b.room).toMatchObject({ phase: 'drill', active: a.seatId, turn: 1, bank: 552000 })
  const site = sites.find((s) => s.plot === 1)!
  const target = { plot: site.plot, siteId: site.id }
  const seen = new Promise<Preview>((resolve) => tv.socket.once('preview', resolve))
  a.socket.emit('preview', target)
  expect(await seen).toEqual(target)
  expect(tv.room.strikes).toHaveLength(0)
  const drill = { type: 'drill', siteId: site.id } as const
  const forged = { ...drill, ring: 2, slot: 3, outcome: 'shallow', cost: 0 }
  expect((await a.command('invalid', 7, forged)).ok).toBe(false)
  const cleared = new Promise<Preview>((resolve) => tv.socket.once('preview', resolve))
  const results = await Promise.all([a.command('drill', 7, drill), a.command('drill', 7, drill)])
  expect(results).toEqual([
    { ok: true, revision: 8 },
    { ok: true, revision: 8 },
  ])
  expect(await cleared).toBe(null)
  expect((await a.command('drill', 7, ready)).ok).toBe(false)
  expect(a.room).toMatchObject({ active: b.seatId, turn: 2, revision: 8 })
  expect(a.room.strikes).toHaveLength(1)
  await expect.poll(() => tv.room.revision).toBe(8)
  await expect.poll(() => b.room.revision).toBe(8)
  for (const view of [tv.room, a.room, b.room]) {
    expect(view.strikes).toEqual(a.room.strikes)
    expect(JSON.stringify(view)).not.toMatch(/settings|masks|token|digest|ledger|simulation|proposal-1/)
  }
  expect(tv.room.seats.map((s) => s.cash)).toEqual([null, null])
  a.socket.disconnect()
  await expect.poll(() => tv.room.seats[0].connected).toBe(false)
  await server.close()
  const db = new DatabaseSync(path)
  const row = db.prepare('SELECT * FROM rooms WHERE code = ?').get(code)!
  const settings = JSON.parse(String(row.settings))
  expect(row.simulation).toBe(discs.version)
  expect(row.map_revision).toBe(String(mapRevision))
  const outcome = discs.drill(site, settings) as keyof typeof discs.costs
  const cost = discs.costs[outcome]
  expect(a.room.strikes[0]).toMatchObject({ siteId: site.id, seatId: a.seatId, outcome, cost })
  expect(a.room.seats.map((s) => s.cash)).toEqual([68000 - cost, null])
  expect(a.room.bank).toBe(552000 + cost)
  const ledger = db.prepare('SELECT * FROM ledger ORDER BY sequence').all()
  expect(ledger).toHaveLength(11)
  const balances = new Map<string, number>()
  for (const entry of ledger) {
    const key = String(entry.participant)
    balances.set(key, (balances.get(key) ?? 0) + Number(entry.amount))
    expect(balances.get(key)).toBe(entry.balance)
  }
  expect([...balances.values()].reduce((sum, n) => sum + n)).toBe(692000)
  expect(balances.get('bank')).toBe(a.room.bank)
  db.close()
  await start()
  const phone = await enter({ type: 'resume', code, token: a.token })
  expect(phone.room.strikes).toEqual(a.room.strikes)
  expect(phone.room.seats.map((s) => s.cash)).toEqual([68000 - cost, null])
  const display = await enter({ type: 'resume', code, token: tv.token })
  expect(display.room.seats.map((s) => s.cash)).toEqual([null, null])
  expect(await display.command('pause', 8, { type: 'pause', paused: true })).toEqual({
    ok: true,
    revision: 9,
  })
  expect(await phone.command('drill', 7, drill)).toEqual({ ok: true, revision: 8 })
  const check = new DatabaseSync(path)
  expect(check.prepare('SELECT settings FROM rooms').get()?.settings).toBe(row.settings)
  expect(check.prepare('SELECT COUNT(*) as n FROM ledger').get()?.n).toBe(11)
  check.close()
})

it('rolls back a late ledger failure so the same purchase can be retried once', async () => {
  const { tv, a, b } = await lobby(true)
  await a.command('ready', 2, { type: 'ready', ready: true })
  await b.command('ready', 3, { type: 'ready', ready: true })
  await tv.command('start', 4, { type: 'start' })
  const db = new DatabaseSync(path)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    db.exec(`CREATE TRIGGER reject_post BEFORE INSERT ON ledger
      WHEN NEW.participant = 'bank' BEGIN SELECT RAISE(ABORT, 'test'); END`)
    const move = { type: 'buy', plot: 1 } as const
    expect(await a.command('land', 5, move)).toMatchObject({ ok: false, revision: 5 })
    expect(a.room.seats[0]).toMatchObject({ plot: null, cash: 80000 })
    expect(db.prepare('SELECT COUNT(*) as n FROM events WHERE revision > 5').get()?.n).toBe(0)
    expect(db.prepare('SELECT COUNT(*) as n FROM ledger WHERE category = ?').get('land')?.n).toBe(0)
    db.exec('DROP TRIGGER reject_post')
    expect(await a.command('land', 5, move)).toEqual({ ok: true, revision: 6 })
    expect(a.room.seats[0]).toMatchObject({ plot: 1, cash: 68000 })
    expect(db.prepare('SELECT COUNT(*) as n FROM ledger WHERE category = ?').get('land')?.n).toBe(2)
    expect(log).toHaveBeenCalledWith('Could not process a game request.')
  } finally {
    log.mockRestore()
    db.close()
  }
})

it('backs up a live WAL database and resumes the same private seat from the copy', async () => {
  const { a, code } = await lobby()
  execFileSync(process.execPath, ['--import', 'tsx', 'apps/server/src/backup.ts'], {
    env: { ...process.env, DATABASE_PATH: path, DB_PATH: join(directory, 'ignored.sqlite') },
  })
  await server.close()
  const backups = join(directory, 'backups')
  const files = readdirSync(backups).filter((name) => name.endsWith('.sqlite'))
  expect(files).toHaveLength(1)
  path = join(backups, files[0])
  await start()
  const restored = await enter({ type: 'resume', code, token: a.token })
  expect(restored.room.seats.map((s) => s.cash)).toEqual([80000, null])
  expect(restored.seatId).toBe(a.seatId)
})

it('expires inactive rooms with all related financial records and credentials', async () => {
  const { a, code } = await lobby()
  await server.close()
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET touched = 0 WHERE code = ?').run(code)
  db.close()
  await start()
  const attempt = await client().emitWithAck('access', { type: 'resume', code, token: a.token })
  expect(attempt.ok).toBe(false)
  const check = new DatabaseSync(path)
  for (const table of ['rooms', 'ledger', 'events', 'credentials'])
    expect(check.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n).toBe(0)
  check.close()
})

it('validates production settings and honors database and origin precedence', () => {
  expect(databasePath({})).toBe('.local/king.sqlite')
  expect(databasePath({ DB_PATH: 'legacy.db' })).toBe('legacy.db')
  expect(databasePath({ DATABASE_PATH: 'current.db', DB_PATH: 'legacy.db' })).toBe('current.db')
  expect(socketConfig({}).socketPath).toBe('/socket.io/')
  expect(() => socketConfig({ NODE_ENV: 'production' })).toThrow(/ALLOWED_ORIGINS/)
  expect(() => socketConfig({ SOCKET_PATH: '//example.org/socket.io/' })).toThrow(/SOCKET_PATH/)
  expect(() => socketConfig({ ALLOWED_ORIGINS: 'https://*.example.org' })).toThrow(/exact/)
  expect(
    socketConfig({
      PUBLIC_WEB_URL: 'https://fallback.example.org/',
      ALLOWED_ORIGINS: 'https://play.example.org/, https://test.example.org',
    }).origins,
  ).toEqual(['https://play.example.org', 'https://test.example.org'])
})

it('checks explicit origins on a custom production socket path behind a proxy', async () => {
  await server.close()
  const settings = socketConfig({
    NODE_ENV: 'production',
    PUBLIC_WEB_URL: 'https://play.example.org/king-oil/',
    SOCKET_PATH: '/games/socket.io',
  })
  await start(settings)
  expect(await (await fetch(url + '/health')).json()).toEqual({ ok: true })
  const route = '/games/socket.io/'
  for (const origin of [undefined, url, 'https://other.example.org']) {
    const denied = client(origin, route)
    await new Promise((resolve) => denied.once('connect_error', resolve))
    expect(denied.connected).toBe(false)
  }
  expect(await client('https://play.example.org', route).emitWithAck('clock')).toBeGreaterThan(0)
})
