import { createConnection } from 'node:net'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { once } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { io, type Socket } from 'socket.io-client'
import { presetConfig, sites, mapRevision, inventory, supply, routes } from '@king/config'
import type { Game } from '@king/engine'
import type { Access, ClientEvents, Command, Preview, ServerEvents, Snapshot } from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'
import { createGameServer } from './server'
import * as computers from './computers'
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
  vi.restoreAllMocks()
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

type Player = Awaited<ReturnType<typeof enter>>

// The clock acknowledgement follows any pending snapshots on this connection.
async function sync(player: Player) {
  await player.socket.emitWithAck('clock')
  return player.room
}

async function move(player: Player, action: Command['action']) {
  const { revision } = await sync(player)
  expect(await player.command(randomUUID(), revision, action)).toEqual({ ok: true, revision: revision + 1 })
  return player.room
}

async function startPlay(starter: Player, players: Player[]) {
  for (const player of players) await move(player, { type: 'ready', ready: true })
  const room = await move(starter, { type: 'start' })
  expect(room.hold?.kind).toBe('drawOrder')
  return players.find((player) => player.seatId === room.active)!
}

async function buyLand(starter: Player, players: Player[]) {
  const first = await startPlay(starter, players)
  let room = await move(first, { type: 'continue' })
  for (let i = 0; i < players.length; i++) {
    const picker = players.find((player) => player.seatId === room.active)!
    const land = await move(picker, { type: 'buy', plot: players.indexOf(picker) + 1 })
    expect(land).toMatchObject({ hold: { kind: 'land' }, active: picker.seatId })
    room = await move(picker, { type: 'continue' })
  }
  expect(room).toMatchObject({ phase: 'draw', turn: 1, active: players[0].seatId })
}

function database<T>(fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(path)
  try {
    return fn(db)
  } finally {
    db.close()
  }
}

function saved(code: string): Game {
  return database((db) =>
    JSON.parse(String(db.prepare('SELECT snapshot FROM rooms WHERE code = ?').get(code)?.snapshot)),
  )
}

// Specialized deck, board and time fixtures exist only in the test database.
function fixture(code: string, update: (game: Game) => void) {
  const game = saved(code)
  update(game)
  expect(game.bank + game.seats.reduce((total, s) => total + s.cash, 0)).toBe(supply)
  database((db) => db.prepare('UPDATE rooms SET snapshot = ? WHERE code = ?').run(JSON.stringify(game), code))
}

function nextRoyalty(code: string) {
  fixture(code, (game) => {
    expect(game.deck).toHaveLength(32)
    expect(game.cursor).toBe(0)
    const ordered = (cards: Game['deck']) => cards.map((card) => JSON.stringify(card)).sort()
    expect(ordered(game.deck)).toEqual(ordered(inventory))
    const i = game.deck.findIndex((card) => card.kind === 'royalty')
    const first = game.deck[0]
    game.deck[0] = game.deck[i]
    game.deck[i] = first
  })
}

it('serves a health check, filters origins and never serves source material', async () => {
  expect(await (await fetch(url + '/health')).json()).toMatchObject({ ok: true })
  const version = await fetch(url + '/version')
  expect(version.headers.get('cache-control')).toBe('no-store')
  expect(await version.json()).toEqual({ version: (await import('../package.json')).default.version })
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

it('rejects stale writes, fifth seats, duplicate colours, guessed credentials and revoked sessions', async () => {
  const { tv, a, b, code } = await lobby(true)
  expect(b.room.seats.map((s) => s.cash)).toEqual([80000, 80000])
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
  const c = await enter({ type: 'join', code, name: 'Cal', colour: 'yellow', company: 'Cal & Co.' })
  expect(c.room.bank).toBe(532000)
  expect(c.room.seats[1].company).toBe('Cal & Co.')
  const d = await enter({ type: 'join', code, name: 'Dot', colour: 'white' })
  expect(d.room.bank).toBe(452000)
  const e = await enter({ type: 'join', code, name: 'Eve', colour: 'blue' })
  expect(e.room.bank).toBe(372000)
  expect(
    (await client().emitWithAck('access', { type: 'join', code, colour: 'yellow', name: 'Flo' })).ok,
  ).toBe(false)
  await startPlay(a, [a, c, d, e])
  expect(a.room.seats).toHaveLength(4)
})

it('allows the first phone to start a ready table but only the drawn phone to release the hold', async () => {
  const { tv, a, b } = await lobby()
  await move(a, { type: 'ready', ready: true })
  expect((await a.command('too-soon', 3, { type: 'start' })).ok).toBe(false)
  await move(b, { type: 'ready', ready: true })
  expect((await b.command('second', 4, { type: 'start' })).ok).toBe(false)
  const { active } = await move(a, { type: 'start' })
  const [winner, other] = active === a.seatId ? [a, b] : [b, a]
  for (const actor of [tv, other])
    expect((await actor.command('skip', 5, { type: 'continue' })).ok).toBe(false)
  expect((await winner.command('early', 5, { type: 'buy', plot: 1 })).ok).toBe(false)
  await move(tv, { type: 'pause', paused: true })
  expect((await winner.command('skip', 6, { type: 'continue' })).ok).toBe(false)
  await move(tv, { type: 'pause', paused: false })
  expect(await move(winner, { type: 'continue' })).toMatchObject({ hold: null, phase: 'land', active })
})

it('keeps cash private and commits exactly one correct drill across retries, disconnect and SQLite restart', async () => {
  const { tv, a, b, code } = await lobby()
  expect(code).toMatch(/^[A-Z2-9]{6}$/)
  expect(new Set([a.token, b.token, tv.token]).size).toBe(3)
  expect(b.room.seats.map((s) => s.cash)).toEqual([null, 80000])
  await buyLand(tv, [a, b])
  nextRoyalty(code)
  expect(tv.room.seats.map((s) => s.cash)).toEqual([null, null])
  expect(await move(a, { type: 'draw' })).toMatchObject({ hold: { kind: 'card' }, card: { kind: 'royalty' } })
  await move(a, { type: 'continue' })
  const room = await move(a, { type: 'declare', count: 1 })
  expect(room).toMatchObject({ phase: 'drill', active: a.seatId, turn: 1, bank: 552000 })
  const revision = room.revision
  const site = sites.find((s) => s.plot === 1)!
  const target = { plot: site.plot, siteId: site.id }
  const seen = new Promise<Preview>((resolve) => tv.socket.once('preview', resolve))
  a.socket.emit('preview', target)
  expect(await seen).toEqual(target)
  expect(tv.room.strikes).toHaveLength(0)
  const drill = { type: 'drill', siteId: site.id } as const
  const forged = { ...drill, ring: 2, slot: 3, outcome: 'shallow', cost: 0 }
  expect((await a.command('invalid', revision, forged)).ok).toBe(false)
  const cleared = new Promise<Preview>((resolve) => tv.socket.once('preview', resolve))
  const receipt = { ok: true, revision: revision + 1 }
  const results = await Promise.all([
    a.command('drill', revision, drill),
    a.command('drill', revision, drill),
  ])
  expect(results).toEqual([receipt, receipt])
  expect(await cleared).toBe(null)
  expect((await a.command('drill', revision, { type: 'end' })).ok).toBe(false)
  expect(a.room).toMatchObject({ active: a.seatId, turn: 1, hold: { kind: 'drill' }, revision: revision + 1 })
  expect(a.room.strikes).toHaveLength(1)
  for (const view of [await sync(tv), a.room, await sync(b)]) {
    expect(view.strikes).toEqual(a.room.strikes)
    expect(view.report).toBeNull()
    expect(JSON.stringify(view)).not.toMatch(
      /settings|masks|token|digest|simulation|proposal-1|deck|cursor|queue|history|netPipes|nextTurn/,
    )
  }
  expect(tv.room.seats.map((s) => s.cash)).toEqual([null, null])
  expect(tv.room.ledger).toEqual([])
  expect(b.room.ledger.map((r) => r.category)).toEqual(['land', 'allocation'])
  expect(a.room.seats[0].cash).toBe(68000)
  expect(a.room.ledger.some((r) => r.category === 'drill')).toBe(false)
  await expect.poll(() => a.room.ledger[0]?.category, { timeout: 7500 }).toBe('drill')
  expect(a.room.ledger[0]).toMatchObject({ category: 'drill', revision: revision + 2, turn: 1, plot: 1 })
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
  expect(ledger.filter((l) => l.category === 'drill')).toHaveLength(2)
  expect(ledger.filter((l) => l.category !== 'royalty')).toHaveLength(11)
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
  expect(phone.room.ledger).toEqual(a.room.ledger)
  expect(phone.room.hold).toEqual(a.room.hold)
  expect(display.room.ledger).toEqual([])
  expect(saved(code).cursor).toBe(1)
  await move(display, { type: 'pause', paused: true })
  expect(await phone.command('drill', revision, drill)).toEqual(receipt)
  await move(display, { type: 'pause', paused: false })
  expect((await display.command('skip', display.room.revision, { type: 'continue' })).ok).toBe(false)
  await move(phone, { type: 'continue' })
  expect(await move(phone, { type: 'end' })).toMatchObject({ active: b.seatId, turn: 2 })
  const check = new DatabaseSync(path)
  expect(check.prepare('SELECT settings FROM rooms').get()?.settings).toBe(row.settings)
  expect(check.prepare('SELECT COUNT(*) as n FROM ledger').get()?.n).toBe(ledger.length)
  check.close()
}, 15000)

it('rolls back a late ledger failure so the same purchase can be retried once', async () => {
  const { tv, a, b } = await lobby(true)
  const picker = await startPlay(tv, [a, b])
  await move(picker, { type: 'continue' })
  const index = picker === a ? 0 : 1
  const db = new DatabaseSync(path)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    db.exec(`CREATE TRIGGER reject_post BEFORE INSERT ON ledger
      WHEN NEW.participant = 'bank' BEGIN SELECT RAISE(ABORT, 'test'); END`)
    const move = { type: 'buy', plot: 1 } as const
    expect(await picker.command('land', 6, move)).toMatchObject({ ok: false, revision: 6 })
    expect(picker.room.seats[index]).toMatchObject({ plots: [], cash: 80000 })
    expect(db.prepare('SELECT COUNT(*) as n FROM events WHERE revision > 6').get()?.n).toBe(0)
    expect(db.prepare('SELECT COUNT(*) as n FROM ledger WHERE category = ?').get('land')?.n).toBe(0)
    db.exec('DROP TRIGGER reject_post')
    expect(await picker.command('land', 6, move)).toEqual({ ok: true, revision: 7 })
    expect(picker.room.seats[index]).toMatchObject({ plots: [1], cash: 68000 })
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
  for (const origin of ['https://play.example.org', 'https://other.example.org']) {
    const version = await fetch(url + '/version', { headers: { Origin: origin } })
    expect(version.headers.get('access-control-allow-origin')).toBe(
      origin === 'https://play.example.org' ? origin : null,
    )
    expect(version.headers.get('vary')).toContain('Origin')
  }
  const route = '/games/socket.io/'
  for (const origin of [undefined, url, 'https://other.example.org']) {
    const denied = client(origin, route)
    await new Promise((resolve) => denied.once('connect_error', resolve))
    expect(denied.connected).toBe(false)
  }
  expect(await client('https://play.example.org', route).emitWithAck('clock')).toBeGreaterThan(0)
})

it('accepts only same-origin browser polling on a configured production host when Origin is absent', async () => {
  await server.close()
  const settings = socketConfig({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'https://play.example.org' })
  await start(settings)
  const poll = url + '/socket.io/?EIO=4&transport=polling'
  const same = { 'Sec-Fetch-Site': 'same-origin' }
  const request = (headers: Record<string, string>) => fetch(poll, { headers })
  expect((await request(same)).status).toBe(403)
  settings.origins.push(url)
  expect((await request({})).status).toBe(403)
  expect((await request({ ...same, Origin: 'https://other.example.org' })).status).toBe(403)
  expect((await request({ ...same, Origin: 'null' })).status).toBe(403)
  expect((await request({ 'Sec-Fetch-Site': 'same-site' })).status).toBe(403)
  expect((await request(same)).status).toBe(200)
})

it('rejects fabricated costs, malformed actions and client attempts to expire an auction', async () => {
  const { a } = await lobby()
  for (const invalid of [
    { type: 'expire' },
    { type: 'continue', actor: a.seatId },
    { type: 'bid', amount: 501 },
    { type: 'bid', amount: 500, deadline: Date.now() },
    { type: 'counter', price: 0 },
    { type: 'declare', count: 1.5 },
    { type: 'pipe', from: 1, to: 2, price: 0 },
    { type: 'fire', sites: ['1-01', '1-01'] },
    { type: 'removePipes', ids: [] },
    { type: 'pay', amount: -1 },
    { type: 'draw', card: inventory[0] },
  ]) {
    const reply = await a.command(randomUUID(), 2, invalid as Command['action'])
    expect(reply).toEqual({ ok: false, error: 'Invalid command.' })
  }
})

it('keeps offers and counters between participants, even with public cash and a reconnect', async () => {
  const { tv, a, b, code } = await lobby(true)
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Cal' })
  await buyLand(a, [a, b, c])
  const sale = { type: 'offer', seller: a.seatId!, buyer: b.seatId!, plot: 1, price: 36500 } as const
  const before = await move(a, sale)
  expect((await a.command('own', before.revision, { type: 'accept' })).ok).toBe(false)
  expect((await c.command('other', before.revision, { type: 'accept' })).ok).toBe(false)
  const counter = await move(b, { type: 'counter', price: 29500 })
  expect(counter.offer).toMatchObject({ price: 29500, by: b.seatId })
  for (const view of [await sync(tv), await sync(c)]) {
    expect(view.offer).toBeNull()
    expect(JSON.stringify(view.events)).not.toMatch(/29,?500|36,?500/)
    expect(view.ledger.every((row) => row.plot === null || row.plot === 3)).toBe(true)
  }
  a.socket.disconnect()
  const seller = await enter({ type: 'resume', code, token: a.token })
  expect(seller.room.offer).toEqual(counter.offer)
  const result = await move(seller, { type: 'accept' })
  expect(result).toMatchObject({ offer: null, hold: { kind: 'sale' }, active: a.seatId })
  expect(result.ledger[0]).toMatchObject({
    category: 'trade',
    amount: 29500,
    plot: 1,
    counterparty: b.seatId,
  })
  expect((await sync(b)).ledger[0]).toMatchObject({
    category: 'trade',
    amount: -29500,
    counterparty: a.seatId,
  })
  expect((await sync(c)).ledger.map((row) => row.category)).toEqual(['land', 'allocation'])
  expect((await sync(tv)).ledger).toEqual([])
})

async function riskDrill(players: Player[]) {
  const [a, b] = players
  const { code } = a.room
  await buyLand(a, players)
  nextRoyalty(code)
  await move(a, { type: 'offer', buyer: a.seatId!, seller: b.seatId!, plot: 2, price: 68000 })
  await move(b, { type: 'accept' })
  await move(a, { type: 'continue' })
  await move(a, { type: 'draw' })
  await move(a, { type: 'continue' })
  await move(a, { type: 'declare', count: 1 })
  await move(a, { type: 'drill', siteId: '2-01' })
  const debt = await move(a, { type: 'continue' })
  expect(debt).toMatchObject({ phase: 'debt', debt: { to: 'bank', category: 'drill' } })
  expect(debt.debt?.amount).toBe(debt.strikes[0].cost)
}

async function openAuction() {
  const { tv, a, b, code } = await lobby()
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Cal' })
  await riskDrill([a, b, c])
  const room = await move(a, { type: 'bankrupt' })
  expect(room).toMatchObject({
    phase: 'auction',
    auction: { lots: [1, 2], index: 0, leader: null, bid: 0, passed: [] },
  })
  return { tv, a, b, c, code, room }
}

it('lets a debtor sell a developed plot to pay the actual drill bill exactly once', async () => {
  const { a, b } = await lobby()
  await riskDrill([a, b])
  const cost = a.room.debt!.amount
  expect((await a.command('short', a.room.revision, { type: 'pay' })).ok).toBe(false)
  const sale = { type: 'offer', seller: a.seatId!, buyer: b.seatId!, plot: 2, price: 6000 } as const
  await move(a, sale)
  await move(b, { type: 'cancelOffer' })
  await move(a, sale)
  await move(b, { type: 'accept' })
  const { revision } = await move(a, { type: 'continue' })
  expect((await a.command('solvent', revision, { type: 'bankrupt' })).ok).toBe(false)
  const pay = () => a.command('settle', revision, { type: 'pay' })
  const receipt = { ok: true, revision: revision + 1 }
  expect(await Promise.all([pay(), pay()])).toEqual([receipt, receipt])
  expect(a.room.debt).toBeNull()
  expect(a.room.ledger.filter((r) => r.category === 'drill')).toMatchObject([
    { amount: -cost, balance: 6000 - cost, plot: 2 },
  ])
  expect(b.room.seats[1].plots).toContain(2)
})

it('serializes simultaneous opening bids, recovers an expired winning lot once, then retires the unbid lot', async () => {
  const { tv, a, b, c, code, room } = await openAuction()
  const { revision } = room
  const bid = { type: 'bid', amount: 500 } as const
  for (const player of [tv, a]) expect((await player.command('bid', revision, bid)).ok).toBe(false)
  const responses = await Promise.all([b.command('bid', revision, bid), c.command('bid', revision, bid)])
  expect(responses.filter((r) => r.ok)).toEqual([{ ok: true, revision: revision + 1 }])
  expect(room.auction?.bidder).toBe(b.seatId)
  expect(responses[0].ok).toBe(true)
  const [winner, other] = [b, c]
  expect(winner.room.auction).toMatchObject({ leader: winner.seatId, bid: 500 })
  expect((await winner.command('raise', revision + 1, { type: 'bid', amount: 1000 })).ok).toBe(false)
  expect((await winner.command('pass', revision + 1, { type: 'pass' })).ok).toBe(false)
  expect((await other.command('stale', revision + 1, bid)).ok).toBe(false)
  const before = winner.room.ledger[0].balance
  await server.close()
  fixture(code, (game) => {
    game.auction!.deadline = Date.now() - 1
  })
  await start()
  const recovered = await enter({ type: 'resume', code, token: winner.token })
  expect(recovered.room).toMatchObject({
    revision: revision + 2,
    bank: room.bank + 500,
    active: winner.seatId,
    hold: { kind: 'lot' },
  })
  expect(recovered.room.ledger[0]).toMatchObject({ category: 'auction', amount: -500, balance: before - 500 })
  expect(recovered.room.seats.find((s) => s.id === winner.seatId)?.plots).toContain(1)
  expect(await recovered.command('bid', revision, bid)).toEqual({ ok: true, revision: revision + 1 })
  await server.close()
  await start()
  const phone = await enter({ type: 'resume', code, token: winner.token })
  const rival = await enter({ type: 'resume', code, token: other.token })
  expect(phone.room.revision).toBe(revision + 2)
  expect(phone.room.ledger).toEqual(recovered.room.ledger)
  expect(rival.room.ledger.some((row) => row.category === 'auction')).toBe(false)
  expect((await rival.command('skip', revision + 2, { type: 'continue' })).ok).toBe(false)
  const second = await move(phone, { type: 'continue' })
  expect(second.auction).toMatchObject({ index: 1, bid: 0, leader: null, passed: [] })
  expect(second.auction!.deadline).toBeGreaterThan(Date.now())
  const pass = await move(phone, { type: 'pass' })
  expect((await phone.command('reenter', pass.revision, bid)).ok).toBe(false)
  const retired = await move(rival, { type: 'pass' })
  expect(retired).toMatchObject({ closed: [2], strikes: [], hold: { kind: 'retire' }, bank: room.bank + 500 })
  expect(
    database((db) => db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE category='auction'").get()?.n),
  ).toBe(2)
  const next = await move(retired.active === phone.seatId ? phone : rival, { type: 'continue' })
  expect(next).toMatchObject({ auction: null, phase: 'draw', active: b.seatId })
})

it('freezes bidding across a paused restart and schedules the remaining interval on resume', async () => {
  const { tv, b, c, code } = await openAuction()
  const paused = await move(tv, { type: 'pause', paused: true })
  expect(paused.auction!.pausedAt).toBeTypeOf('number')
  expect((await b.command('bid', paused.revision, { type: 'bid', amount: 500 })).ok).toBe(false)
  await server.close()
  fixture(code, (game) => {
    game.auction!.pausedAt = Date.now() - 60000
    game.auction!.deadline = game.auction!.pausedAt + 250
  })
  await start()
  const display = await enter({ type: 'resume', code, token: tv.token })
  expect(display.room).toMatchObject({ paused: true, revision: paused.revision, hold: null })
  const resumed = await move(display, { type: 'pause', paused: false })
  expect(resumed.auction!.pausedAt).toBeNull()
  expect(resumed.auction!.deadline).toBeGreaterThan(Date.now())
  await expect.poll(() => display.room.auction?.bidder, { timeout: 2500 }).toBe(c.seatId)
  expect(display.room.auction?.passed).toEqual([b.seatId])
  const last = await enter({ type: 'resume', code, token: c.token })
  const retired = await move(last, { type: 'pass' })
  expect(retired).toMatchObject({
    hold: { kind: 'retire' },
    closed: [1],
    bank: paused.bank,
    revision: resumed.revision + 2,
  })
})

it('gives the next player a full window after a last-second bid and closes after restart without any connected players', async () => {
  const { b, code } = await openAuction()
  await server.close()
  const deadline = Date.now() + 3000
  fixture(code, (game) => {
    game.auction!.deadline = deadline
  })
  await start()
  const bidder = await enter({ type: 'resume', code, token: b.token })
  const before = Date.now()
  const bid = await move(bidder, { type: 'bid', amount: 500 })
  expect(bid.auction!.deadline).toBeGreaterThanOrEqual(before + 15000)
  expect(bid.auction!.deadline).toBeLessThanOrEqual(Date.now() + 15000)
  await server.close()
  fixture(code, (game) => {
    game.auction!.deadline = Date.now() + 200
  })
  await start()
  await expect.poll(() => saved(code).hold?.kind, { timeout: 2500 }).toBe('lot')
  const result = await enter({ type: 'resume', code, token: b.token })
  expect(result.room.ledger.filter((row) => row.category === 'auction')).toHaveLength(1)
})

function addWells(game: Game, plot: number, count: number) {
  const seatId = game.seats.find((s) => s.plots.includes(plot))!.id
  for (const site of sites.filter((s) => s.plot === plot).slice(0, count))
    game.strikes.push({ siteId: site.id, seatId, at: Date.now(), cost: 2000, outcome: 'shallow' })
}

it('recovers separate pipeline invoices after lost connections and stops charging on common ownership', async () => {
  const { tv, a, b, code } = await lobby()
  await buyLand(tv, [a, b])
  nextRoyalty(code)
  fixture(code, (game) => {
    game.phase = 'end'
    game.seats[0].plots.push(3)
    addWells(game, 1, 5)
    addWells(game, 2, 3)
    addWells(game, 3, 4)
    game.pipes.push({ id: 'existing', from: 1, to: 2 })
  })
  for (const from of [1, 3]) {
    const built = await move(a, { type: 'pipe', from, to: 2 })
    expect(built.ledger[0]).toMatchObject({ category: 'pipeline', plot: 2, fromPlot: from, amount: -25000 })
    await move(a, { type: 'continue' })
  }
  b.socket.disconnect()
  const firstBill = await move(a, { type: 'end' })
  expect(firstBill).toMatchObject({ turn: 2, active: b.seatId, hold: { kind: 'payment', fromPlot: 1 } })
  const payer = await enter({ type: 'resume', code, token: b.token })
  const first = {
    category: 'payment',
    turn: 2,
    plot: 2,
    fromPlot: 1,
    rate: 3000,
    count: 2,
    wells: 3,
  }
  expect(payer.room.pipelineBills).toMatchObject([
    { amount: 9000, fromPlot: 1 },
    { amount: 3000, fromPlot: 3 },
  ])
  expect(payer.room.ledger[1]).toMatchObject({
    ...first,
    counterparty: a.seatId,
    amount: -9000,
    balance: 63000,
  })
  expect(firstBill.ledger[1]).toMatchObject({
    ...first,
    counterparty: b.seatId,
    amount: 9000,
    balance: 27000,
  })
  expect((await payer.command('early', payer.room.revision, { type: 'draw' })).ok).toBe(false)
  const revision = payer.room.revision
  const action = { type: 'continue' } as const
  const receipt = await payer.command('advance', revision, action)
  expect(receipt).toEqual({ ok: true, revision: revision + 1 })
  await server.close()
  await start()
  const phone = await enter({ type: 'resume', code, token: b.token })
  const owner = await enter({ type: 'resume', code, token: a.token })
  expect(await phone.command('advance', revision, action)).toEqual(receipt)
  expect(phone.room.hold).toBeNull()
  expect(phone.room.pipelineBills).toBeUndefined()
  expect(phone.room.ledger.filter((e) => e.category === 'payment')).toHaveLength(2)
  const second = { category: 'payment', turn: 2, plot: 2, fromPlot: 3, rate: 1000, count: 1, wells: 3 }
  expect(phone.room.ledger[0]).toMatchObject({
    ...second,
    counterparty: a.seatId,
    amount: -3000,
    balance: 60000,
  })
  expect(owner.room.ledger[0]).toMatchObject({
    ...second,
    counterparty: b.seatId,
    amount: 3000,
    balance: 30000,
  })
  expect(phone.room.phase).toBe('draw')
  await move(phone, { type: 'offer', buyer: a.seatId!, seller: b.seatId!, plot: 2, price: 500 })
  const sold = await move(owner, { type: 'accept' })
  expect(routes(sold).map((r) => [r.idle, r.amount])).toEqual([
    [true, 0],
    [true, 0],
  ])
  await move(phone, action)
  await move(phone, { type: 'draw' })
  const warning = await move(phone, action)
  expect(warning.phase).toBe('fine')
  expect(warning.ledger[0].category).not.toBe('fee')
  expect((await move(phone, { type: 'payFine' })).hold?.kind).toBe('fee')
  await move(phone, action)
  const next = await move(phone, { type: 'end' })
  expect(next).toMatchObject({ active: a.seatId, turn: 3, phase: 'draw', hold: null })
  expect(phone.room.ledger.filter((r) => r.category === 'payment')).toHaveLength(2)
  expect(
    database((db) => db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE category='payment'").get()?.n),
  ).toBe(4)
})

it('applies a chosen fire loss and removes only the unsupported pipe after Continue', async () => {
  const { tv, a, b, code } = await lobby()
  await buyLand(tv, [a, b])
  fixture(code, (game) => {
    game.deck = inventory.slice().reverse()
    addWells(game, 1, 4)
    addWells(game, 2, 1)
    game.pipes.push({ id: 'excess', from: 1, to: 2 })
  })
  await move(a, { type: 'draw' })
  const fire = await move(a, { type: 'continue' })
  expect(fire.phase).toBe('fire')
  expect((await a.command('wrong', fire.revision, { type: 'fire', sites: ['2-01'] })).ok).toBe(false)
  const capped = await move(a, { type: 'fire', sites: ['1-01'] })
  expect(capped.strikes[0].capped).toBe(true)
  expect((await move(a, { type: 'continue' })).phase).toBe('removePipes')
  await move(a, { type: 'removePipes', ids: ['excess'] })
  expect(await move(a, { type: 'continue' })).toMatchObject({ phase: 'end', pipes: [] })
  expect((await sync(tv)).strikes[0].capped).toBe(true)
})

it('shares the solvent ending on every screen while preserving private transaction histories', async () => {
  const { tv, a, b, code } = await lobby()
  await riskDrill([a, b])
  const end = await move(a, { type: 'bankrupt' })
  expect(end).toMatchObject({ phase: 'finished', report: { reason: 'solvent', winners: [b.seatId] } })
  expect((await sync(tv)).report).toEqual(end.report)
  expect(tv.room.ledger).toEqual([])
  expect((await sync(b)).report).toEqual(end.report)
  for (const frame of end.report!.history)
    expect(frame.bank + frame.players.reduce((sum, player) => sum + player.cash, 0)).toBe(supply)
  await server.close()
  await start()
  const postgame = await enter({ type: 'resume', code, token: a.token })
  expect(postgame.room.report).toEqual(end.report)
  expect(postgame.room.ledger).toEqual(end.ledger)
  expect((await postgame.command('replay', end.revision, { type: 'draw' })).ok).toBe(false)
})

it('keeps bank shortfalls outside the ledger and unlocks the report only after the active player continues', async () => {
  const { tv, a, b, code } = await lobby()
  await buyLand(tv, [a, b])
  fixture(code, (game) => {
    game.deck = inventory.toSorted((x, y) => y.rate - x.rate)
    const player = game.seats[0]
    for (let plot = 3; plot <= 18; plot++) player.plots.push(plot)
    for (const plot of player.plots) addWells(game, plot, 12)
  })
  const card = await move(a, { type: 'draw' })
  expect(card).toMatchObject({ bank: 0, hold: { kind: 'card' }, report: null })
  expect(card.finance!.production.reduce((sum, r) => sum + r.amount, 0)).toBe(552000)
  expect(card.finance!.production.every((r) => r.revision === card.revision && r.plot !== 2)).toBe(true)
  expect((await sync(b)).finance!.production).toEqual([])
  expect((await sync(tv)).finance).toBeUndefined()
  expect(JSON.stringify(card)).not.toContain('productionBook')
  expect((await sync(tv)).seats[0].cash).toBeNull()
  expect((await b.command('early', card.revision, { type: 'continue' })).ok).toBe(false)
  const end = await move(a, { type: 'continue' })
  expect(end).toMatchObject({ phase: 'finished', report: { reason: 'bank', winners: [a.seatId] } })
  const unpaid = end.strikes.length * 4000 - 552000
  expect(unpaid).toBeGreaterThan(0)
  expect(end.ledger[0]).toMatchObject({ amount: 552000, category: 'royalty', balance: 620000 })
  expect(end.report!.awards).toContainEqual({ id: 'cash', seatIds: [a.seatId], value: 620000 })
  expect(saved(code).report?.awards).toEqual(end.report?.awards)
  expect((await sync(tv)).report!.awards).toEqual(end.report?.awards)
  const final = (await sync(tv)).report!.history.at(-1)!
  expect(final.players[0]).toMatchObject({ cash: 620000, unpaid })
  expect(final.bank + final.players.reduce((total, p) => total + p.cash, 0)).toBe(supply)
  expect((await sync(b)).ledger.map((r) => r.category)).toEqual(['land', 'allocation'])
})

it('upgrades a practice save with a single plot and its old ledger in place', async () => {
  const { tv, a, b, code } = await lobby()
  await buyLand(tv, [a, b])
  const current = await sync(a)
  await server.close()
  const { active, revision, bank, paused, publicCash, turn, events, strikes } = saved(code)
  const old = {
    active,
    revision,
    bank,
    paused,
    publicCash,
    turn,
    events,
    strikes,
    code,
    phase: 'drill',
    seats: saved(code).seats.map(({ id, name, colour, cash, plots, ready }) => ({
      id,
      name,
      colour,
      cash,
      plot: plots[0],
      ready,
    })),
  }
  database((db) => {
    db.prepare('UPDATE rooms SET snapshot = ? WHERE code = ?').run(JSON.stringify(old), code)
    for (const column of ['from_plot', 'line_count', 'wells', 'rate'])
      db.exec('ALTER TABLE ledger DROP COLUMN ' + column)
  })
  await start()
  const migrated = await enter({ type: 'resume', code, token: a.token })
  expect(migrated.room).toMatchObject({ phase: 'draw', active, revision, ledger: current.ledger })
  expect(migrated.room.seats[0].plots).toEqual([1])
  expect(migrated.room.finance?.incomplete).toBe(true)
  expect((await move(migrated, { type: 'draw' })).card).not.toBeNull()
  expect(saved(code).deck).toHaveLength(32)
})

it('bounds shutdown and reopens the database with an unfinished browser request', async () => {
  const socket = createConnection(Number(new URL(url).port), '127.0.0.1')
  try {
    await once(socket, 'connect')
    socket.write('GET /health HTTP/1.1\r\nHost: localhost\r\n')
    const closed = once(socket, 'close')
    await server.close()
    await closed
    await start()
    expect((await fetch(url + '/health')).ok).toBe(true)
  } finally {
    socket.destroy()
  }
}, 8000)

const solo = {
  type: 'solo',
  name: 'Rae',
  colour: 'red',
  publicCash: false,
  bots: ['easy', 'medium', 'hard'],
  speed: 'fast',
} satisfies Access

it('opens solo atomically with one private credential, three distinct opponents and four allocations', async () => {
  const socket = client()
  for (const bots of [[], ['easy', 'easy', 'easy', 'easy'], ['expert']]) {
    expect((await socket.emitWithAck('access', { ...solo, bots } as Access)).ok).toBe(false)
  }
  expect(database((db) => db.prepare('SELECT count(*) n FROM rooms').get()?.n)).toBe(0)
  const human = await enter({ ...solo, name: 'Tex', colour: 'white' })
  const { room } = human
  expect(room).toMatchObject({
    solo: true,
    phase: 'land',
    hold: { kind: 'drawOrder' },
    bank: 372000,
    botSpeed: 'fast',
  })
  expect(room.seats.map((s) => s.bot)).toEqual([undefined, 'easy', 'medium', 'hard'])
  expect(room.seats.map((s) => s.cash)).toEqual([80000, null, null, null])
  expect(room.seats.every((s) => s.connected && s.ready)).toBe(true)
  expect(new Set(room.seats.map((s) => s.colour)).size).toBe(4)
  expect(new Set(room.seats.map((s) => s.name)).size).toBe(4)
  expect(room.ledger.map((e) => e.amount)).toEqual([80000])
  expect(database((db) => db.prepare('SELECT actor FROM credentials').all())).toEqual([
    { actor: human.seatId },
  ])
  expect(
    database(
      (db) => db.prepare("SELECT sum(amount) amount FROM ledger WHERE category='allocation'").get()?.amount,
    ),
  ).toBe(0)
  expect(
    (await socket.emitWithAck('access', { type: 'join', code: room.code, name: 'Other', colour: 'blue' })).ok,
  ).toBe(false)
  expect((await human.command('try-adding', room.revision, { type: 'addBot', difficulty: 'easy' })).ok).toBe(
    false,
  )
  expect(room).not.toHaveProperty('deck')
  expect(room).not.toHaveProperty('settings')
})

it('validates, persists and projects solo personalities in computer order', async () => {
  const socket = client()
  for (const personalities of [['classic'], ['classic', 'strategic', 'unknown']]) {
    expect((await socket.emitWithAck('access', { ...solo, personalities } as Access)).ok).toBe(false)
  }
  const human = await enter({ ...solo, personalities: ['classic', 'aggressive', 'strategic'] })
  const { code } = human.room
  human.socket.disconnect()
  const back = await enter({ type: 'resume', code, token: human.token })
  expect(back.room.seats.map((seat) => seat.personality)).toEqual([
    undefined,
    undefined,
    'aggressive',
    'strategic',
  ])
  expect(back.room.seats.map((seat) => seat.bot)).toEqual([undefined, 'easy', 'medium', 'hard'])
})

it('only lets the host set a computer personality, retaining it across changes of difficulty', async () => {
  const { tv, a } = await lobby()
  const mixed = await move(tv, { type: 'addBot', difficulty: 'easy', personality: 'conservative' })
  const seatId = mixed.seats[2].id
  const action = { type: 'setBot', seatId, difficulty: 'hard' } as const
  expect(
    (await a.command(randomUUID(), (await sync(a)).revision, { ...action, personality: 'aggressive' })).ok,
  ).toBe(false)
  expect((await move(tv, action)).seats[2]).toMatchObject({ bot: 'hard', personality: 'conservative' })
  await move(tv, { ...action, personality: 'strategic' })
  expect((await sync(a)).seats[2].personality).toBe('strategic')
  await move(tv, { ...action, personality: 'classic' })
  expect((await sync(a)).seats[2]).not.toHaveProperty('personality')
})

it('reserves a human seat and leaves the first human in charge of starting a mixed game', async () => {
  const tv = await enter({ type: 'create', publicCash: true })
  const code = tv.room.code
  for (const difficulty of ['easy', 'hard', 'medium'] as const) await move(tv, { type: 'addBot', difficulty })
  const [first, second] = tv.room.seats
  const denied = async (p: Player, action: Command['action']) => {
    expect((await p.command(randomUUID(), (await sync(p)).revision, action)).ok).toBe(false)
  }
  await denied(tv, { type: 'addBot', difficulty: 'medium' })
  await denied(tv, { type: 'start' })
  await move(tv, { type: 'remove', seatId: second.id })
  expect(tv.room.bank).toBe(532000)
  await move(tv, { type: 'setBot', seatId: first.id, difficulty: 'hard' })
  const a = await enter({ type: 'join', code, name: 'Iris', colour: 'red' })
  await denied(a, { type: 'addBot', difficulty: 'medium' })
  await denied(a, { type: 'setBot', seatId: first.id, difficulty: 'easy' })
  await denied(a, { type: 'remove', seatId: first.id })
  await denied(tv, { type: 'setBot', seatId: a.seatId!, difficulty: 'hard' })
  await denied(a, { type: 'botSpeed', speed: 'fast' })
  const b = await enter({ type: 'join', code, name: 'Joe', colour: second.colour })
  await move(a, { type: 'ready', ready: true })
  await denied(a, { type: 'start' })
  await move(b, { type: 'ready', ready: true })
  await denied(b, { type: 'start' })
  await move(tv, { type: 'botSpeed', speed: 'fast' })
  const room = await move(a, { type: 'start' })
  expect(room.bank).toBe(372000)
  expect(room.seats.map((s) => s.bot)).toEqual(['hard', 'medium', undefined, undefined])
  expect(room.hold?.kind).toBe('drawOrder')
  await denied(tv, { type: 'setBot', seatId: first.id, difficulty: 'medium' })
  await denied(tv, { type: 'continue' })
  await denied(a, { type: 'pause', paused: true })
  await denied(a, { type: 'continue', actor: first.id } as Command['action'])
  await move(tv, { type: 'pause', paused: true })
  await denied(tv, { type: 'remove', seatId: b.seatId! })
})

it('suspends computer work when paused or empty and picks it back up from SQLite without releasing human results', async () => {
  const human = await enter({ ...solo, bots: ['medium'] })
  const { code } = human.room
  const bot = human.room.seats[1]
  await move(human, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = bot.id
    g.hold = { kind: 'drawOrder', at: Date.now(), message: 'Computer draws first.' }
  })
  const resumed = await move(human, { type: 'pause', paused: false })
  expect((await human.command('not-the-bot', resumed.revision, { type: 'continue' })).ok).toBe(false)
  await move(human, { type: 'pause', paused: true })
  const paused = await move(human, { type: 'botSpeed', speed: 'normal' })
  expect(paused.paused).toBe(true)
  vi.spyOn(computers, 'computerDelay').mockReturnValue(70)
  await move(human, { type: 'pause', paused: false })
  human.socket.disconnect()
  await new Promise((r) => setTimeout(r, 180))
  expect(saved(code).revision).toBe(paused.revision + 1)
  await server.close()
  await start()
  const phone = await enter({ type: 'resume', code, token: human.token })
  await expect.poll(() => phone.room.active).toBe(phone.seatId)
  const purchase = phone.room.seats[1].plots
  expect(purchase).toHaveLength(1)
  expect(phone.room.seats[1].cash).toBe(null)
  const plot = purchase[0] === 1 ? 2 : 1
  const bought = await move(phone, { type: 'buy', plot })
  await new Promise((r) => setTimeout(r, 220))
  expect((await sync(phone)).revision).toBe(bought.revision)
  expect(phone.room.hold?.kind).toBe('land')
  expect(
    database(
      (db) =>
        db.prepare("SELECT count(*) n FROM ledger WHERE category='land' AND participant=?").get(bot.id)?.n,
    ),
  ).toBe(1)
  expect((await move(phone, { type: 'continue' })).turn).toBe(1)
})

it('executes computer card, drill, payment and next turn through the same validated store', async () => {
  const player = await enter({ ...solo, bots: ['easy'] })
  const { code, seats } = player.room
  const bot = seats[1]
  await move(player, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = bot.id
    g.hold = null
    g.phase = 'draw'
    g.turn = 1
    g.seats[0].plots = [1]
    g.seats[1].plots = [2]
    g.deck = [{ kind: 'depletion', rate: 500, max: 1, purchase: false }]
  })
  vi.spyOn(computers, 'computerDelay').mockReturnValue(12)
  await move(player, { type: 'pause', paused: false })
  await expect.poll(() => player.room.turn, { timeout: 3000 }).toBe(2)
  expect(player.room.active).toBe(player.seatId)
  expect(player.room.strikes).toHaveLength(1)
  const strike = player.room.strikes[0]
  expect(strike.seatId).toBe(bot.id)
  expect(saved(code).seats[1].cash).toBe(80500 - strike.cost)
  expect(player.room.ledger).toHaveLength(1)
  expect(player.room.seats[1].cash).toBe(null)
  expect(
    database((db) =>
      db.prepare("SELECT amount FROM ledger WHERE category='drill' AND participant=?").all(bot.id),
    ),
  ).toEqual([{ amount: -strike.cost }])
})

it('answers a human sale in private and leaves the trade result for the human to confirm', async () => {
  const human = await enter({ ...solo, bots: ['hard'] })
  const { code, seats } = human.room
  const bot = seats[1]
  await move(human, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = human.seatId!
    g.hold = null
    g.phase = 'draw'
    g.turn = 1
    g.seats[0].plots = [1, 3]
    g.seats[1].plots = [2]
  })
  vi.spyOn(computers, 'computerDelay').mockReturnValue(15)
  await move(human, { type: 'pause', paused: false })
  await move(human, { type: 'offer', buyer: bot.id, seller: human.seatId!, plot: 3, price: 5000 })
  await expect.poll(() => human.room.hold?.kind).toBe('sale')
  expect(human.room.active).toBe(human.seatId)
  expect(human.room.seats[1].plots).toEqual([2, 3])
  expect(human.room.seats[0].cash).toBe(85000)
  await new Promise((r) => setTimeout(r, 70))
  expect(human.room.hold?.kind).toBe('sale')
})

it('bids on behalf of one solvent computer, settles once after a human pass and returns control', async () => {
  const player = await enter({ ...solo, bots: ['easy', 'hard'] })
  const { code, seats } = player.room
  const [human, bot] = seats
  await move(player, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = null
    g.hold = null
    g.phase = 'auction'
    g.turn = 10
    g.seats.forEach((s, i) => (s.plots = [i + 1]))
    g.seats[2].eliminated = true
    g.bank += g.seats[2].cash
    g.seats[2].cash = 0
    g.nextTurn = human.id
    const at = Date.now()
    g.auction = { lots: [3], index: 0, leader: null, bid: 0, passed: [], deadline: at + 30000, pausedAt: at }
  })
  vi.spyOn(computers, 'computerDelay').mockReturnValue(30)
  await move(player, { type: 'pause', paused: false })
  await expect.poll(() => player.room.auction?.leader).toBe(bot.id)
  expect(player.room.auction?.bid).toBe(500)
  expect(await move(player, { type: 'pass' })).toMatchObject({ active: bot.id, hold: { kind: 'lot' } })
  await expect.poll(() => player.room.phase).toBe('draw')
  expect(player.room.active).toBe(human.id)
  expect(player.room.seats[1].plots).toEqual([2, 3])
  expect(saved(code).seats[1].cash).toBe(79500)
  expect(player.room.ledger.some((row) => row.category === 'auction')).toBe(false)
  expect(
    database((db) =>
      db.prepare("SELECT amount FROM ledger WHERE category='auction' AND participant=?").all(bot.id),
    ),
  ).toEqual([{ amount: -500 }])
})

it('suspends only the turn timer from another seat and restores the balance after a restart', async () => {
  const { tv, a, b, code } = await lobby()
  await move(tv, { type: 'options', drilling: 'medium', inactivity: true })
  await buyLand(tv, [a, b])
  const pause = { type: 'pauseTimer', paused: true } as const
  const { revision } = await sync(a)
  expect((await a.command(randomUUID(), revision, pause)).ok).toBe(false)
  expect((await a.command(randomUUID(), revision, { type: 'pause', paused: true })).ok).toBe(false)
  const suspended = await move(b, pause)
  expect(suspended).toMatchObject({ paused: false, timerPausedBy: b.seatId, round: 1, turnInRound: 1 })
  expect((await sync(tv)).idlePausedAt).toBe(suspended.idlePausedAt)
  await server.close()
  fixture(code, (g) => {
    g.idlePausedAt = Date.now() - 300000
    g.idleDeadline = g.idlePausedAt + 15000
  })
  await start()
  const player = await enter({ type: 'resume', code, token: b.token })
  expect(player.room).toMatchObject({ timerPausedBy: b.seatId, active: a.seatId })
  const resumed = await move(player, { type: 'pauseTimer', paused: false })
  expect(resumed.idleDeadline).toBeGreaterThan(Date.now() + 10000)
  expect(resumed.idleDeadline).toBeLessThanOrEqual(Date.now() + 15000)
})

it('uses a persistent inactivity timer and records a forfeit on the correct turn, even across restart', async () => {
  const { tv, a, b, code } = await lobby()
  await move(tv, { type: 'options', drilling: 'medium', inactivity: true })
  await buyLand(tv, [a, b])
  expect(a.room.drilling).toBe('medium')
  expect(a.room.idleDeadline).toBeGreaterThan(Date.now() + 295000)
  await move(b, { type: 'pause', paused: true })
  await server.close()
  fixture(code, (g) => {
    g.idlePausedAt = Date.now() - 300000
    g.idleDeadline = g.idlePausedAt + 260
  })
  await start()
  const phone = await enter({ type: 'resume', code, token: b.token })
  expect(phone.room.paused).toBe(true)
  const resumed = await move(phone, { type: 'pause', paused: false })
  expect(resumed.idleDeadline).toBeGreaterThan(Date.now())
  await expect.poll(() => phone.room.active).toBe(b.seatId)
  const first = await enter({ type: 'resume', code, token: a.token })
  expect(first.room.turn).toBe(2)
  expect(first.room.ledger[0]).toMatchObject({ turn: 1, amount: -10000, category: 'inactivity' })
  const row = first.room.activity?.find((row) => row.kind === 'timeout')
  expect(row).toMatchObject({ turn: 1, seatId: a.seatId, payments: [{ amount: 10000, to: 'bank' }] })
  expect(phone.room.ledger.some((row) => row.category === 'inactivity')).toBe(false)
  // @ts-expect-error A forged server deadline event must also fail runtime validation.
  const forged = await first.command('bad-timeout', first.room.revision, { type: 'timeout' })
  expect(forged.ok).toBe(false)
})

it('skips through two computers, preserves their public transactions and waits at the next human action', async () => {
  const human = await enter({ ...solo, bots: ['medium', 'hard'], drilling: 'easy' })
  const { code, seats } = human.room
  await move(human, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = seats[1].id
    g.hold = null
    g.phase = 'draw'
    g.turn = 1
    g.seats.forEach((s, i) => (s.plots = [i + 1]))
    g.deck = Array.from({ length: 2 }, () => ({ kind: 'depletion', rate: 500, max: 1, purchase: false }))
  })
  await move(human, { type: 'pause', paused: false })
  await move(human, { type: 'skipBots' })
  await expect.poll(() => human.room.active, { timeout: 4000 }).toBe(human.seatId)
  const { activity, odds, skipping, strikes, ledger, lastSkip } = human.room
  expect(lastSkip).toMatchObject({ firstTurn: 1, stoppedTurn: 3, through: human.room.revision })
  expect(lastSkip!.from).toBeLessThanOrEqual(activity!.find((row) => row.kind === 'drill')!.revision)
  expect(skipping).toBeFalsy()
  expect(strikes).toHaveLength(2)
  expect(odds).toBeTypeOf('number')
  expect(activity?.filter((r) => r.kind === 'drill').map((r) => r.seatId)).toEqual(
    seats.slice(1).map((s) => s.id),
  )
  expect(activity?.flatMap((r) => r.payments).map((p) => p.category)).toEqual([
    'depletion',
    'drill',
    'depletion',
    'drill',
  ])
  expect(JSON.stringify(activity)).not.toContain('balance')
  expect(ledger).toHaveLength(1)
  const drawn = await move(human, { type: 'draw' })
  expect((await human.command('no-skip', drawn.revision, { type: 'skipBots' })).ok).toBe(false)
  await new Promise((r) => setTimeout(r, 160))
  expect(human.room.hold?.kind).toBe('card')
})

it('gives humans exclusive bidding time before the computer can respond', async () => {
  const { tv, a, b, code } = await lobby()
  await move(tv, { type: 'addBot', difficulty: 'easy' })
  await move(tv, { type: 'addBot', difficulty: 'hard' })
  await startPlay(tv, [a, b])
  await move(tv, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.hold = null
    g.active = null
    g.phase = 'auction'
    g.turn = 8
    g.seats.forEach((s, i) => (s.plots = [i + 1]))
    const last = g.seats[3]
    last.eliminated = true
    g.bank += last.cash
    last.cash = 0
    g.nextTurn = a.seatId!
    const at = Date.now()
    g.auction = {
      bankrupt: last.id,
      bidder: a.seatId!,
      lots: [4],
      index: 0,
      leader: null,
      bid: 0,
      passed: [],
      deadline: at + 15000,
      pausedAt: at,
    }
  })
  vi.spyOn(computers, 'computerDelay').mockReturnValue(10)
  const resumed = await move(tv, { type: 'pause', paused: false })
  expect((await b.command('early', resumed.revision, { type: 'bid', amount: 500 })).ok).toBe(false)
  await new Promise((r) => setTimeout(r, 100))
  expect(tv.room.revision).toBe(resumed.revision)
  await move(a, { type: 'bid', amount: 500 })
  expect(a.room.auction?.bidder).toBe(b.seatId)
  await move(b, { type: 'pass' })
  await expect.poll(() => a.room.auction?.bid).toBe(1000)
  expect(a.room.auction?.bidder).toBe(a.seatId)
  expect((await b.command('reenter', a.room.revision, { type: 'bid', amount: 1500 })).ok).toBe(false)
  await move(a, { type: 'pass' })
  await expect.poll(() => tv.room.phase).toBe('draw')
})

const sharedPlayers: Extract<Access, { type: 'passPlay' }> = {
  type: 'passPlay',
  publicCash: false,
  drilling: 'medium',
  players: [
    { name: 'Ada', colour: 'red' },
    { name: 'Ben', colour: 'blue' },
    { name: 'Cali', colour: 'white' },
  ],
}

it('isolates pass-and-play ledgers and private negotiations across handoffs, retries and reconnects', async () => {
  const s = await enter(sharedPlayers)
  const { code, active, revision } = s.room
  expect(s.room.passPlay).toEqual({ seat: active, locked: true })
  expect(s.room.watchCode).toBeUndefined()
  expect(s.room.ledger).toEqual([])
  expect(s.room.seats.every((p) => p.cash === null)).toBe(true)
  expect((await s.command(randomUUID(), revision, { type: 'continue' })).ok).toBe(false)
  const open = await move(s, { type: 'takeSeat' })
  expect(open.seats.filter((p) => p.cash !== null).map((p) => p.id)).toEqual([active])
  expect((await s.command(randomUUID(), open.revision, { type: 'takeSeat' })).ok).toBe(false)
  await move(s, { type: 'continue' })
  for (const plot of [1, 2, 3]) {
    await move(s, { type: 'buy', plot })
    const prior = s.room.revision
    const id = randomUUID()
    const receipt = await s.command(id, prior, { type: 'continue' })
    expect(receipt.ok).toBe(true)
    expect(await s.command(id, prior, { type: 'continue' })).toEqual(receipt)
    expect(s.room.revision).toBe(prior + 1)
    if (s.room.passPlay?.locked) await move(s, { type: 'takeSeat' })
  }
  const seller = s.room.seats.find((p) => p.id === s.room.active)!
  const buyer = s.room.seats.find((p) => p.id !== seller.id)!
  const locked = await move(s, {
    type: 'offer',
    buyer: buyer.id,
    seller: seller.id,
    price: 3000,
    plot: seller.plots[0],
  })
  expect(locked.passPlay).toEqual({ seat: buyer.id, locked: true })
  expect(locked.offer).toBeNull()
  expect(locked.ledger).toEqual([])
  expect(locked.finance).toBeUndefined()
  expect(locked.seats.every((p) => p.cash === null)).toBe(true)
  s.socket.disconnect()
  const resumed = await enter({ type: 'resume', code, token: s.token })
  expect(resumed.room.offer).toBeNull()
  const offer = await move(resumed, { type: 'takeSeat' })
  expect(offer.offer?.price).toBe(3000)
  expect(offer.ledger.at(0)?.balance).toBe(offer.seats.find((p) => p.id === buyer.id)?.cash)
  const counter = await move(resumed, { type: 'counter', price: 2500 })
  expect(counter.offer).toBeNull()
  expect(counter.passPlay).toEqual({ seat: seller.id, locked: true })
  await move(resumed, { type: 'takeSeat' })
  expect(resumed.room.offer?.price).toBe(2500)
  expect((await move(resumed, { type: 'accept' })).hold?.kind).toBe('sale')
})

it('leaves all 15 seconds for each shared bidder after the device changes hands', async () => {
  const s = await enter(sharedPlayers)
  const [owner, first, second] = s.room.seats
  fixture(s.room.code, (g) => {
    g.hold = null
    g.active = owner.id
    g.seats[0].plots = [1]
    g.debt = { amount: g.seats[0].cash + 500, category: 'drill', plot: 1, to: 'bank' }
    g.phase = 'debt'
    g.passPlay = { seat: owner.id, locked: false }
  })
  const auction = await move(s, { type: 'bankrupt' })
  expect(auction.passPlay).toEqual({ seat: first.id, locked: true })
  fixture(s.room.code, (g) => {
    g.auction!.deadline = Date.now() - 60000
  })
  const before = Date.now()
  const ready = await move(s, { type: 'takeSeat' })
  expect(ready.auction!.deadline).toBeGreaterThanOrEqual(before + 15000)
  const next = await move(s, { type: 'pass' })
  expect(next.passPlay).toEqual({ seat: second.id, locked: true })
  expect(next.auction?.passed).toEqual([first.id])
  expect((await s.command(randomUUID(), next.revision, { type: 'bid', amount: 500 })).ok).toBe(false)
  await move(s, { type: 'takeSeat' })
  const result = await move(s, { type: 'bid', amount: 500 })
  expect(result.hold?.kind).toBe('lot')
  expect(result.passPlay).toEqual({ seat: second.id, locked: false })
})

it('rejects handoff commands on ordinary tables and invalid shared rosters', async () => {
  const { a } = await lobby()
  expect((await a.command(randomUUID(), (await sync(a)).revision, { type: 'takeSeat' })).ok).toBe(false)
  for (const players of [
    sharedPlayers.players.slice(0, 1),
    [sharedPlayers.players[0], sharedPlayers.players[0]],
  ]) {
    const reply = await client().emitWithAck('access', { ...sharedPlayers, players })
    expect(reply.ok).toBe(false)
  }
})

it('runs a 12-controller Frontier table through a private survey, restart, drill and 11-bidder bankruptcy', async () => {
  const { playerColours } = await import('@king/protocol')
  const { presetConfig, boardFor } = await import('@king/config')
  const config = {
    ...presetConfig('sandbox'),
    surveys: true,
    autoBid: true,
    density: 'frontier' as const,
    auctionSeconds: 90,
  }
  const tv = await enter({
    type: 'create',
    publicCash: false,
    setup: { config, seed: 'private-geology-529' },
  })
  const { code } = tv.room
  const humans: Player[] = []
  for (const colour of playerColours)
    humans.push(await enter({ type: 'join', colour, name: 'Company ' + colour, code }))
  expect(
    (await client().emitWithAck('access', { type: 'join', colour: 'red', name: 'Extra', code })).ok,
  ).toBe(false)
  const preview = await sync(tv)
  expect(preview.plotCount).toBe(81)
  expect(boardFor(preview).highlands).toBe(true)
  const first = await startPlay(humans[0], humans)
  let room = await move(first, { type: 'continue' })
  expect(room.terrain).toEqual(preview.terrain)
  const secrets =
    /"(seed|key|deckOrder|settings|cursor|regions|masks|privateSurveys|maxBids|history|queue|roundRemaining)"|private-geology-529/
  expect(JSON.stringify(room)).not.toMatch(secrets)
  expect(saved(code).deck.length).toBe(96)
  expect(room).toMatchObject({ plotCount: 81, bank: 1116000 })
  const current = () => humans.find((p) => p.seatId === room.active)!
  for (let i = 0; i < 12; i++) {
    const p = current()
    room = await move(p, { type: 'buy', plot: 81 - i })
    room = await move(p, { type: 'continue' })
  }
  const driller = current()
  const plot = room.seats.find((s) => s.id === driller.seatId)!.plots[0]
  room = await move(driller, { type: 'survey', plot })
  expect(room.surveys).toMatchObject([{ plot }])
  expect((await sync(tv)).surveys).toBeUndefined()
  const viewer = await client().emitWithAck('access', { type: 'watch', code: tv.room.watchCode! })
  expect(viewer.ok && viewer.snapshot?.surveys).toBeUndefined()
  expect(viewer.ok && viewer.snapshot?.finance).toBeUndefined()
  expect(
    room.activity?.flatMap((row) => row.payments).find((p) => p.category === 'survey'),
  ).not.toHaveProperty('plot')
  expect(JSON.stringify(viewer)).not.toMatch(secrets)
  const other = humans.find((h) => h !== driller)!
  expect((await sync(other)).surveys).toBeUndefined()
  expect(other.room.seats.filter((s) => s.cash !== null)).toHaveLength(1)
  for (const socket of clients) socket.disconnect()
  const before = saved(code)
  const settings = database((db) => db.prepare('SELECT settings FROM rooms WHERE code=?').get(code)!.settings)
  await server.close()
  await start()
  for (const [i, p] of humans.entries()) humans[i] = await enter({ type: 'resume', code, token: p.token! })
  expect(saved(code)).toEqual(before)
  const again = current()
  expect(again.room.surveys).toEqual(room.surveys)
  expect(database((db) => db.prepare('SELECT settings FROM rooms WHERE code=?').get(code)!.settings)).toEqual(
    settings,
  )
  const patch = (g: Game) =>
    database((db) => db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(g), code))
  const index = before.deck.findIndex((c) => c.kind === 'royalty')
  ;[before.deck[0], before.deck[index]] = [before.deck[index], before.deck[0]]
  patch(before)
  await move(again, { type: 'draw' })
  await move(again, { type: 'continue' })
  await move(again, { type: 'declare', count: 1 })
  const site = boardFor(room).sites.find((s) => s.plot === plot)!
  const outcome = discs.drill(site, JSON.parse(String(settings)).regions[site.region!])
  room = await move(again, { type: 'drill', siteId: site.id })
  expect(room.strikes.at(-1)).toMatchObject({ siteId: site.id, outcome })
  await move(again, { type: 'continue' })
  const g = saved(code)
  g.phase = 'debt'
  g.debt = { to: 'bank', amount: 100000, plot, category: 'drill' }
  patch(g)
  room = await move(again, { type: 'bankrupt' })
  expect(room.auctionProduction).toBe(0)
  const bidder = () => humans.find((p) => p.seatId === room.auction!.bidder)!
  const winner = bidder()
  room = await move(winner, { type: 'maxBid', amount: 5500 })
  expect(room.maxBid).toBe(5500)
  expect(room.auction?.bid).toBe(500)
  expect((await sync(bidder())).maxBid).toBeUndefined()
  for (let i = 0; i < 10; i++) room = await move(bidder(), { type: 'pass' })
  expect(room.hold?.kind).toBe('lot')
  expect((await sync(winner)).seats.find((s) => s.id === winner.seatId)!.plots).toContain(plot)
  const end = saved(code)
  expect(end.bank + end.seats.reduce((v, s) => v + s.cash, 0)).toBe(2076000)
  expect(winner.room.ledger.filter((r) => r.category === 'auction').map((s) => s.amount)).toEqual([-500])
}, 60000)

it('keeps regional test seeds private and reproducible inside one installation', async () => {
  const { presetConfig } = await import('@king/config')
  const config = presetConfig('expanded')
  const game = (seed: string) => enter({ ...solo, bots: Array(11).fill('easy'), setup: { seed, config } })
  const a = await game('same'),
    b = await game('same'),
    c = await game('different')
  const lookup = (p: Player) =>
    database((db) => db.prepare('SELECT settings FROM rooms WHERE code=?').get(p.room.code)!.settings)
  expect(lookup(a)).toEqual(lookup(b))
  expect(lookup(a)).not.toEqual(lookup(c))
  expect(saved(a.room.code).deck).toEqual(saved(b.room.code).deck)
  expect(a.room.seats).toHaveLength(12)
  expect(new Set(a.room.seats.map((s) => s.colour)).size).toBe(12)
  expect(a.room.plotCount).toBe(54)
  expect(a.room.terrain).toEqual(expect.any(Number))
  expect(a.room.terrain).toEqual(b.room.terrain)
  expect(a.room.terrain).not.toEqual(c.room.terrain)
  expect(a.room).not.toHaveProperty('seed')
  expect(a.room.config).not.toHaveProperty('seed')
  expect(a.room).not.toHaveProperty('deck')
  expect(typeof a.room.odds).toBe('number')
  expect(a.room.odds).toBe(b.room.odds)
}, 15000)

it('honors a solo pause in flight across a fast computer action only', async () => {
  const human = await enter({ ...solo, bots: ['easy'] })
  const { code, seats } = human.room
  await move(human, { type: 'pause', paused: true })
  fixture(code, (g) => {
    g.active = seats[1].id
    g.hold = { kind: 'drawOrder', at: Date.now(), message: 'Computer draws first.' }
  })
  vi.spyOn(computers, 'computerDelay').mockReturnValueOnce(50).mockReturnValue(3000)
  const { revision } = await move(human, { type: 'pause', paused: false })
  await expect.poll(() => human.room.revision).toBe(revision + 1)
  expect((await human.command('late-speed', revision, { type: 'botSpeed', speed: 'fast' })).ok).toBe(false)
  const pause = { type: 'pause', paused: true } as const
  expect(await human.command('late-pause', revision, pause)).toEqual({ ok: true, revision: revision + 2 })
  expect(human.room.paused).toBe(true)
  expect((await human.command('late-resume', revision, { type: 'pause', paused: false })).ok).toBe(false)
  await move(human, { type: 'pause', paused: false })
  expect((await human.command('older-pause', revision, pause)).ok).toBe(false)
  expect(human.room.paused).toBe(false)
})

it('ends an unfinished solo save across devices without closing a hosted table', async () => {
  const player = await enter(solo)
  const code = player.room.code
  const resume = { type: 'resume', code, token: player.token } as const
  const other = await enter(resume)
  const host = await enter({ type: 'create', publicCash: false })
  expect((await host.socket.emitWithAck('endSolo', code)).ok).toBe(false)
  expect((await host.socket.emitWithAck('endSolo', host.room.code)).ok).toBe(false)
  const ended = new Promise<string>((resolve) => other.socket.once('soloEnded', resolve))
  expect((await player.socket.emitWithAck('endSolo', code)).ok).toBe(true)
  expect(await ended).toBe(code)
  expect((await client().emitWithAck('access', resume)).ok).toBe(false)
})

it('keeps a portfolio private across reconnect and settles a single price for every plot', async () => {
  const { presetConfig } = await import('@king/config')
  const { tv, a, b, code } = await lobby(true)
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Cara' })
  await buyLand(a, [a, b, c])
  fixture(code, (game) => {
    game.config = { ...presetConfig('sandbox'), portfolios: true, properties: 18, supply }
    game.seats.find((s) => s.id === a.seatId)!.plots.push(4)
  })
  await move(a, {
    type: 'offer',
    portfolio: true,
    seller: a.seatId!,
    buyer: b.seatId!,
    plot: 1,
    price: 12500,
  })
  for (const other of [tv, c]) expect((await sync(other)).offer).toBeNull()
  for (const party of [tv, a, b])
    expect((await sync(party)).tradeNotice).toEqual({ from: a.seatId, to: b.seatId })
  expect((await sync(c)).tradeNotice).toBeUndefined()
  b.socket.disconnect()
  const resumed = await enter({ type: 'resume', code, token: b.token })
  expect(resumed.room.offer?.plots).toEqual([1, 4])
  const result = await move(resumed, { type: 'acceptPortfolio' })
  expect(result.seats.find((s) => s.id === b.seatId)?.plots).toEqual([2, 1, 4])
  expect(result.ledger[0]).toMatchObject({ category: 'trade', amount: -12500, plot: null })
  expect((await sync(tv)).tradeNotice).toBeUndefined()
})

it('hides proposed pipeline fees, restores the private reply and publishes accepted terms', async () => {
  const { presetConfig } = await import('@king/config')
  const { tv, a, b, code } = await lobby(true)
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Cara' })
  await buyLand(a, [a, b, c])
  fixture(code, (game) => {
    game.config = { ...presetConfig('sandbox'), agreements: true, refineries: true, properties: 18, supply }
    game.pipes.push({ from: 1, to: 2, id: 'demo' })
  })
  await move(a, { type: 'proposeRate', from: 1, to: 2, price: 13500 })
  const response = await move(b, { type: 'counterRate', price: 4500 })
  expect((await sync(tv)).tradeNotice).toEqual({ from: b.seatId, to: a.seatId })
  expect((await c.command('intruder', response.revision, { type: 'acceptRate' })).ok).toBe(false)
  for (const client of [c, tv]) {
    const view = await sync(client)
    expect(view.offer).toBeNull()
    expect(view.contracts).toBeUndefined()
    expect(JSON.stringify(view.events)).not.toMatch(/13,?500|4,?500/)
  }
  a.socket.disconnect()
  const seller = await enter({ type: 'resume', code, token: a.token })
  expect(seller.room.offer).toMatchObject({ routeTo: 2, price: 4500 })
  const accepted = await move(seller, { type: 'acceptRate' })
  expect(accepted.ledger[0]).toMatchObject({ category: 'contract', amount: 4500 })
  expect((await sync(c)).contracts).toEqual([{ from: 1, to: 2, count: 1 }])
  await move(seller, { type: 'continue' })
  await move(seller, { type: 'refine', plot: 1 })
  expect((await sync(tv)).plants).toEqual([1])
})

it('resumes timed planning from SQLite and keeps teammates’ balances private across transfers', async () => {
  const config = {
    ...presetConfig('sandbox'),
    maxPlayers: 4,
    teamSize: 2,
    teamGifts: true,
    planning: true,
    planSeconds: 30,
    turnSeconds: 60,
  }
  const tv = await enter({ type: 'create', publicCash: false, setup: { config } })
  const { code } = tv.room
  const players: Player[] = []
  for (const colour of ['red', 'blue', 'yellow', 'white'] as const)
    players.push(await enter({ type: 'join', code, name: colour, colour }))
  await buyLand(players[0], players)
  const [a, , c] = players
  const room = await sync(a)
  expect(room.planUntil).toBeGreaterThan(Date.now())
  expect(room.idleDeadline).toBeUndefined()
  expect((await a.command(randomUUID(), room.revision, { type: 'draw' })).ok).toBe(false)
  await server.close()
  fixture(code, (g) => {
    g.planUntil = Date.now() - 50
  })
  await start()
  await vi.waitFor(() => expect(saved(code).planUntil).toBeUndefined())
  const active = await enter({ type: 'resume', code, token: a.token })
  const mate = await enter({ type: 'resume', code, token: c.token })
  expect(active.room.idleDeadline).toBeGreaterThan(Date.now())
  const cash = mate.room.seats[2].cash!
  const gift = await move(active, { type: 'gift', recipient: mate.seatId!, amount: 500 })
  expect(gift.seats[2].cash).toBeNull()
  expect((await sync(mate)).seats[2].cash).toBe(cash + 500)
  expect(mate.room.seats[0].cash).toBeNull()
})

it('persists loan consent privately and validates both roles before posting cash', async () => {
  const { presetConfig } = await import('@king/config')
  const { tv, a, b, code } = await lobby(false)
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Cara' })
  await buyLand(a, [a, b, c])
  fixture(code, (game) => {
    game.config = { ...presetConfig('sandbox'), finance: true, properties: 18, supply }
    game.deck = [{ kind: 'fire', purchase: false, rate: 0, max: 0 }]
    game.cursor = 0
  })
  const offer = await move(a, { type: 'transfer', recipient: b.seatId!, amount: 5000, loan: true })
  expect(offer.loanOffers).toHaveLength(1)
  for (const observer of [tv, c]) expect((await sync(observer)).loanOffers).toEqual([])
  const accept = { type: 'loanReply', lender: a.seatId!, accept: true } as const
  expect((await c.command(randomUUID(), offer.revision, accept)).ok).toBe(false)
  await move(a, { type: 'draw' })
  await move(a, { type: 'continue' })
  await move(a, { type: 'end' })
  const restored = await enter({ type: 'resume', code, token: b.token })
  expect(restored.room.loanOffers).toEqual(offer.loanOffers)
  const borrowed = await move(restored, accept)
  expect(borrowed.loans).toEqual(offer.loanOffers)
  expect(borrowed.ledger[0]).toMatchObject({ category: 'loan', amount: 5000 })
  expect((await sync(tv)).loans).toEqual([])
  expect((await sync(c)).loans).toEqual([])
  expect((await restored.command(randomUUID(), borrowed.revision, accept)).ok).toBe(false)
  const paid = await move(restored, { type: 'repay', lender: a.seatId!, amount: 5000 })
  expect(paid.loans).toEqual([])
  expect(paid.ledger[0]).toMatchObject({ category: 'repayment', amount: -5000 })
})

it('isolates a live offer preference from the host, watch TV, other seats and shared revision', async () => {
  const config = { ...presetConfig('expanded'), computerOffers: true }
  const tv = await enter({ type: 'create', publicCash: false, setup: { config } })
  const { code } = tv.room
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Alice' })
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Bea' })
  const display = client()
  const watch = await display.emitWithAck('access', { type: 'watch', code: tv.room.watchCode! })
  expect(watch.ok).toBe(true)
  expect((await a.socket.emitWithAck('muteOffers', code, true)).ok).toBe(false)
  await move(tv, { type: 'addBot', difficulty: 'hard' })
  await move(a, { type: 'ready', ready: true })
  await move(b, { type: 'ready', ready: true })
  await move(a, { type: 'start' })
  const { revision } = await move(tv, { type: 'pause', paused: true })
  await sync(b)
  const changes = vi.fn()
  b.socket.on('snapshot', changes)
  for (const socket of [tv.socket, display])
    expect((await socket.emitWithAck('muteOffers', code, true)).ok).toBe(false)
  expect((await a.socket.emitWithAck('muteOffers', 'OTHER', true)).ok).toBe(false)
  expect(await a.socket.emitWithAck('muteOffers', code, true)).toEqual({ ok: true, revision })
  expect(a.room.offerInbox?.muted).toBe(true)
  expect((await sync(b)).offerInbox?.muted).toBe(false)
  expect(changes).not.toHaveBeenCalled()
  expect(tv.room.offerInbox).toBeUndefined()
  expect(saved(code).mutedOffers).toEqual([a.seatId])
  await move(tv, { type: 'pause', paused: false })
  expect((await sync(a)).offerInbox?.muted).toBe(true)
})

it('authorizes only the first player to skip the current human once across retries and reconnects', async () => {
  const { tv, a, b, code } = await lobby()
  const watch = await client().emitWithAck('access', { type: 'watch', code: tv.room.watchCode! })
  expect(watch.ok && watch.snapshot?.canSkipTurn).toBeUndefined()
  const buyer = await startPlay(a, [a, b])
  if (buyer === a) {
    await move(a, { type: 'continue' })
    await move(a, { type: 'buy', plot: 1 })
    await move(a, { type: 'continue' })
  }
  const before = await sync(a)
  expect(before).toMatchObject({ adminId: a.seatId, active: b.seatId, canSkipTurn: true })
  const action = { type: 'skipTurn', seatId: b.seatId! } as const
  for (const player of [tv, b]) {
    expect((await sync(player)).canSkipTurn).toBeUndefined()
    expect((await player.command(randomUUID(), before.revision, action)).ok).toBe(false)
  }
  a.socket.disconnect()
  b.socket.disconnect()
  const admin = await enter({ type: 'resume', code, token: a.token })
  const id = randomUUID()
  const first = await admin.command(id, before.revision, action)
  expect(first).toEqual({ ok: true, revision: before.revision + 1 })
  expect(await admin.command(id, before.revision, action)).toEqual(first)
  expect((await admin.command(randomUUID(), before.revision, action)).ok).toBe(false)
  expect((await sync(admin)).active).toBe(a.seatId)
  expect(admin.room.activity?.filter((row) => row.kind === 'skipTurn')).toHaveLength(1)
  expect(admin.room.canSkipTurn).toBeUndefined()
})
