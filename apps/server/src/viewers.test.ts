import { presetConfig } from '@king/config'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { io, type Socket } from 'socket.io-client'
import type {
  RematchPass,
  Access,
  Action,
  ClientEvents,
  Preview,
  ServerEvents,
  Snapshot,
} from '@king/protocol'
import type { Game } from '@king/engine'
import { digest } from './accountAuth'
import { createGameServer } from './server'
import * as computers from './computers'

type Client = Socket<ServerEvents, ClientEvents>
let directory: string,
  path: string,
  url: string,
  db: DatabaseSync,
  server: ReturnType<typeof createGameServer>
const sockets: Client[] = []

async function start() {
  server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('Missing local port')
  url = 'http://127.0.0.1:' + address.port
  db = new DatabaseSync(path)
}

beforeEach(async () => {
  vi.stubEnv('RESEND_API_KEY', '')
  vi.stubEnv('ACCOUNT_EMAIL_FROM', '')
  directory = mkdtempSync(join(tmpdir(), 'king-oil-views-'))
  path = join(directory, 'room.sqlite')
  await start()
})

async function stop() {
  for (const socket of sockets.splice(0)) socket.disconnect()
  db.close()
  await server.close()
}

afterEach(async () => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await stop()
  rmSync(directory, { recursive: true, force: true })
})

async function account(route: string, body: object, token?: string) {
  const result = await fetch(url + '/account/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  })
  expect(result.ok).toBe(true)
  return result.json()
}
const signIn = async (email: string, route = 'register'): Promise<string> =>
  (await account(route, { email, password: 'test only phrase' })).token

function connect(login?: string) {
  const socket: Client = io(url, {
    forceNew: true,
    reconnection: false,
    auth: { account: login },
    transports: ['websocket'],
    ackTimeout: 3000,
  })
  sockets.push(socket)
  return socket
}

async function enter(request: Access, login?: string) {
  const socket = connect(login)
  let room: Snapshot
  const previews: Preview[] = []
  const passes: RematchPass[] = []
  socket.on('rematchPass', (pass) => passes.push(pass))
  socket.on('snapshot', (value) => {
    room = value
  })
  socket.on('preview', (value) => previews.push(value))
  const result = await socket.emitWithAck('access', request)
  if (!result.ok || !result.snapshot) throw Error('Unable to join test game.')
  room = result.snapshot
  const sync = async () => {
    // An acknowledgement follows any pending messages on this socket.
    await socket.emitWithAck('clock')
    return room
  }
  return {
    socket,
    previews,
    passes,
    sync,
    seat: result.seatId,
    token: result.token,
    initial: result.snapshot,
    async move(action: Action) {
      const { revision } = await sync()
      const reply = await socket.emitWithAck('command', { revision, action, id: randomUUID() })
      expect(reply).toEqual({ ok: true, revision: revision + 1 })
      return room
    },
  }
}

it('reconfigures a live lobby atomically and keeps the host seed and settings private', async () => {
  const tv = await enter({ type: 'create', publicCash: true })
  const { code, watchCode } = tv.initial
  const watch = await enter({ type: 'watch', code: watchCode! })
  const person = await enter({ type: 'join', code, colour: 'red', name: 'Ada' })
  await person.move({ type: 'ready', ready: true })
  await tv.move({ type: 'addBot', difficulty: 'medium' })
  const before = await tv.move({ type: 'options', drilling: 'easy', inactivity: true })
  const seed = 'private-lobby-test'
  const config = {
    ...presetConfig('tycoon'),
    maxPlayers: 12,
    properties: 54,
    startingCash: 90000,
    turnSeconds: 45,
  }
  const edit = { type: 'configure', setup: { config, seed }, publicCash: false } as const
  const attempt = async (client: typeof tv, action: Action) => {
    const { revision } = await client.sync()
    const result = await client.socket.emitWithAck('command', { revision, id: randomUUID(), action })
    expect(result.ok).toBe(false)
    expect((await client.sync()).revision).toBe(revision)
  }
  expect(before.canConfigure).toBe(true)
  expect(person.initial.canConfigure).toBeUndefined()
  expect(watch.initial.canConfigure).toBeUndefined()
  await attempt(watch, edit)
  await attempt(person, edit)
  await attempt(tv, { ...edit, setup: { config: { ...config, economy: 'custom', supply: 24000 } } })
  const changed = await tv.move(edit)
  expect(changed).toMatchObject({ code, watchCode, plotCount: 54, inactivity: false, drilling: 'easy' })
  expect(changed.seats.map((s) => s.id)).toEqual(before.seats.map((s) => s.id))
  expect(changed.seats.map((s) => s.ready)).toEqual([false, true])
  expect((await person.sync()).seats.map((s) => s.cash)).toEqual([90000, null])
  expect((await watch.sync()).seats.map((s) => s.cash)).toEqual([null, null])
  expect(
    JSON.stringify([
      changed,
      await person.sync(),
      await watch.sync(),
      db.prepare('SELECT action FROM events').all(),
    ]),
  ).not.toContain(seed)
  const settings = () =>
    JSON.parse(String(db.prepare('SELECT settings FROM rooms WHERE code=?').get(code)!.settings))
  const first = settings()
  expect(first.regions).toHaveLength(3)
  await tv.move({ type: 'addBot', difficulty: 'easy' })
  const small = {
    ...config,
    maxPlayers: 2,
    properties: 12,
    startingCash: 12000,
    economy: 'custom' as const,
    supply: 24000,
  }
  const shrink = { ...edit, setup: { config: small } }
  await attempt(tv, shrink)
  expect(settings()).toEqual(first)
  const third = (await tv.sync()).seats[2]
  await tv.move({ type: 'remove', seatId: third.id })
  const reduced = await tv.move(shrink)
  expect(reduced.bank).toBe(0)
  expect((await person.sync()).seats[0].cash).toBe(12000)
  expect((await watch.sync()).joinCode).toBeUndefined()
  expect(settings().regions).toEqual(first.regions.slice(0, 1))
  const resized = await tv.move({ ...edit, setup: { config }, publicCash: true })
  expect((await watch.sync()).joinCode).toBe(code)
  expect(settings()).toEqual(first)
  const balances = db
    .prepare('SELECT participant, sum(amount) AS total FROM ledger GROUP BY participant')
    .all()
  const totals = Object.fromEntries(balances.map((r) => [r.participant, r.total]))
  expect(totals).toEqual({
    bank: resized.bank,
    [person.seat!]: 90000,
    [before.seats[1].id]: 90000,
    [third.id]: 0,
  })
  await person.move({ type: 'ready', ready: true })
  const started = await tv.move({ type: 'start' })
  expect(started.plotCount).toBe(54)
  expect(started.canConfigure).toBeUndefined()
  await attempt(tv, edit)
})

it('updates the watch TV invitation on capacity changes and stops showing it on a partial start', async () => {
  const tv = await enter({ type: 'create', publicCash: false })
  const { code, watchCode } = tv.initial
  const watch = { type: 'watch', code: watchCode! } as const
  const display = await enter(watch)
  const first = await enter({ type: 'join', code: display.initial.joinCode!, colour: 'red', name: 'Ada' })
  expect(first.initial.joinCode).toBeUndefined()
  await first.move({ type: 'ready', ready: true })
  for (let i = 0; i < 3; i++) await tv.move({ type: 'addBot', difficulty: 'easy' })
  const full = await display.sync()
  expect(full.joinCode).toBeUndefined()
  await tv.move({ type: 'remove', seatId: full.seats[3].id })
  expect((await display.sync()).joinCode).toBe(code)
  await tv.move({ type: 'start' })
  expect((await display.sync()).joinCode).toBeUndefined()
  expect((await enter(watch)).initial.joinCode).toBeUndefined()
})

it('keeps multiple watch displays synchronized and read-only at a full four-player table', async () => {
  const tv = await enter({ type: 'create', publicCash: false })
  const { code, watchCode } = tv.initial
  expect(watchCode).toMatch(/^[A-Z2-9]{8}$/)
  const watch = { type: 'watch', code: watchCode! } as const
  const screen = await enter(watch)
  expect(screen.token).toBeUndefined()
  expect(screen.seat).toBeUndefined()
  expect(screen.initial).toMatchObject({ code: watchCode, viewer: true, viewers: 1, seats: [], ledger: [] })
  expect(screen.initial.watchCode).toBeUndefined()
  expect(screen.initial.joinCode).toBe(code)
  expect(tv.initial.joinCode).toBeUndefined()
  expect((await connect().emitWithAck('access', { type: 'watch', code })).ok).toBe(false)
  expect(
    (
      await connect().emitWithAck('access', {
        type: 'join',
        code: watchCode!,
        colour: 'red',
        name: 'Visitor',
      })
    ).ok,
  ).toBe(false)
  const players = []
  for (const colour of ['red', 'blue', 'yellow', 'white'] as const) {
    const player = await enter({ type: 'join', colour, name: colour, code, mark: 'bolt' })
    expect(player.initial.watchCode).toBeUndefined()
    await player.move({ type: 'ready', ready: true })
    players.push(player)
  }
  const before = await screen.sync()
  expect(before.seats).toHaveLength(4)
  expect(before.joinCode).toBeUndefined()
  expect(before.seats.every((s) => s.cash === null && s.mark === 'bolt')).toBe(true)
  expect(before.ledger).toEqual([])
  expect(JSON.stringify(before)).not.toMatch(/settings|deck|token|cursor|digest|watchCode/)
  expect(
    await screen.socket.emitWithAck('command', {
      revision: before.revision,
      id: 'start',
      action: { type: 'start' },
    }),
  ).toMatchObject({ ok: false })
  const draw = await players[0].move({ type: 'start' })
  const winner = players.find((p) => p.seat === draw.active)!
  expect((await screen.sync()).hold).toEqual(draw.hold)
  expect(
    await screen.socket.emitWithAck('command', {
      revision: draw.revision,
      id: 'skip',
      action: { type: 'continue' },
    }),
  ).toMatchObject({ ok: false })
  await winner.move({ type: 'continue' })
  screen.socket.emit('preview', { plot: 2 })
  await screen.sync()
  await tv.sync()
  expect(tv.previews).toEqual([])
  winner.socket.emit('preview', { plot: 1 })
  await winner.sync()
  const other = await enter(watch)
  expect((await other.sync()).viewers).toBe(2)
  expect(other.previews).toEqual([{ plot: 1 }])
  const bought = await winner.move({ type: 'buy', plot: 1 })
  for (const display of [tv, screen, other]) {
    const next = await display.sync()
    expect(next.hold).toEqual(bought.hold)
    expect(next.code).toBe(display === tv ? code : watchCode)
    expect(next.joinCode).toBeUndefined()
    expect(next.watchCode).toBe(display === tv ? watchCode : undefined)
    expect(next.ledger).toEqual([])
    expect(next.viewers).toBe(2)
    expect(next.seats.every((s) => s.cash === null)).toBe(true)
    expect(display.previews).toEqual([{ plot: 1 }, null])
  }
  expect(db.prepare('SELECT count(*) n FROM credentials').get()?.n).toBe(5)
  expect(db.prepare('SELECT count(*) n FROM events WHERE action LIKE ?').get('%watch%')?.n).toBe(0)
  expect(await tv.move({ type: 'pause', paused: true })).toMatchObject({ paused: true })
  expect((await screen.sync()).paused).toBe(true)
  other.socket.disconnect()
  await expect.poll(async () => (await screen.sync()).viewers).toBe(1)
  await stop()
  await start()
  expect((await enter(watch)).initial).toMatchObject({ paused: true, hold: bought.hold, code: watchCode })
  expect((await enter({ type: 'resume', code, token: tv.token! })).initial.watchCode).toBe(watchCode)
})

it('does not touch abandoned games or schedule computer turns for viewers', async () => {
  const tv = await enter({ type: 'create', publicCash: true })
  const { code, watchCode } = tv.initial
  await tv.move({ type: 'addBot', difficulty: 'easy' })
  const human = await enter({ type: 'join', code, name: 'Ada', colour: 'red' })
  await human.move({ type: 'ready', ready: true })
  await human.move({ type: 'start' })
  await stop()
  await start()
  const game: Game = JSON.parse(String(db.prepare('SELECT snapshot FROM rooms').get()!.snapshot))
  game.active = game.seats.find((s) => s.bot)!.id
  game.hold = null
  const before = Date.now() - 50000
  db.prepare('UPDATE rooms SET snapshot=?, touched=?').run(JSON.stringify(game), before)
  const choose = vi.spyOn(computers, 'nextComputer')
  const display = await enter({ type: 'watch', code: watchCode! })
  expect((await display.sync()).seats[1].connected).toBe(false)
  expect(choose).not.toHaveBeenCalled()
  expect(db.prepare('SELECT touched FROM rooms').get()?.touched).toBe(before)
  db.prepare('UPDATE rooms SET touched=0').run()
  await stop()
  await start()
  expect(db.prepare('SELECT * FROM watch_codes').all()).toHaveLength(0)
  expect((await connect().emitWithAck('access', { type: 'watch', code: watchCode! })).ok).toBe(false)
})

it('rotates only the bound account’s seat across devices and restores pending play from backup', async () => {
  const accountA = await signIn('ada@example.org')
  const accountB = await signIn('bea@example.org')
  const tv = await enter({ type: 'create', publicCash: false }, accountB)
  const { code, watchCode } = tv.initial
  const screen = await enter({ type: 'watch', code: watchCode! }, accountB)
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Ada' }, accountA)
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Bea' })
  const old = { type: 'resume', code, token: a.token! } as const
  // A second account may earn history, but cannot take over another owner's seat.
  const second = await enter(old, accountB)
  const recover = { type: 'recover', code } as const
  expect((await account('games', {}, accountA)).games).toMatchObject([{ name: 'Ada', code }])
  expect((await account('games', {}, accountB)).games).toEqual([])
  for (const login of [undefined, accountB, 'x'.repeat(43)]) {
    expect((await connect(login).emitWithAck('access', recover)).ok).toBe(false)
  }
  await a.move({ type: 'ready', ready: true })
  await b.move({ type: 'ready', ready: true })
  const draw = await a.move({ type: 'start' })
  const winner = draw.active === a.seat ? a : b
  await winner.move({ type: 'continue' })
  for (const p of winner === a ? [a, b] : [b, a]) {
    await p.move({ type: 'buy', plot: p === a ? 1 : 2 })
    await p.move({ type: 'continue' })
  }
  const pending = await a.move({ type: 'offer', buyer: b.seat!, seller: a.seat!, plot: 1, price: 18500 })
  expect((await screen.sync()).offer).toBeNull()
  expect(pending.offer).toMatchObject({ price: 18500 })
  const notifications = [a, second].map(
    (p) => new Promise<void>((resolve) => p.socket.once('transferred', resolve)),
  )
  const replacement = await enter(recover, await signIn('ada@example.org', 'login'))
  await Promise.all(notifications)
  expect(replacement.seat).toBe(a.seat)
  expect(replacement.token).not.toBe(a.token)
  expect(replacement.initial).toEqual(pending)
  for (const prior of [a, second]) {
    expect(
      (
        await prior.socket.emitWithAck('command', {
          id: 'old',
          revision: pending.revision,
          action: { type: 'cancelOffer' },
        })
      ).ok,
    ).toBe(false)
    expect((await prior.socket.emitWithAck('access', old)).ok).toBe(false)
  }
  await b.move({ type: 'accept' })
  const receipt = await replacement.sync()
  expect(receipt.hold?.kind).toBe('sale')
  expect(receipt.ledger[0].amount).toBe(18500)
  expect(await connect().emitWithAck('resumable', old)).toBe(false)
  const copy = join(directory, 'restored.sqlite')
  await backup(db, copy)
  await stop()
  path = copy
  await start()
  expect((await connect().emitWithAck('access', old)).ok).toBe(false)
  const restored = await enter(recover, accountA)
  expect(restored.initial.hold).toEqual(receipt.hold)
  expect(restored.initial.ledger).toEqual(receipt.ledger)
  expect(restored.token).not.toBe(replacement.token)
  expect((await restored.move({ type: 'continue' })).ledger).toEqual(receipt.ledger)
  expect((await enter({ type: 'watch', code: watchCode! })).initial.ledger).toEqual([])
})

it('upgrades older host saves and never converts history links into control without the original seat', async () => {
  const login = await signIn('retro@example.org')
  const tv = await enter({ type: 'create', publicCash: false })
  const { code } = tv.initial
  const phone = await enter({ type: 'join', code, colour: 'yellow', name: 'Retro' }, login)
  db.exec('DROP TABLE seat_owners; DROP TABLE watch_codes')
  await stop()
  await start()
  expect(db.prepare('SELECT * FROM account_players').all()).toHaveLength(1)
  const recover = { type: 'recover', code } as const
  expect((await connect(login).emitWithAck('access', recover)).ok).toBe(false)
  const host = await enter({ type: 'resume', code, token: tv.token! })
  expect(host.initial.watchCode).toHaveLength(8)
  await enter({ type: 'resume', code, token: phone.token! }, login)
  expect((await enter(recover, login)).seat).toBe(phone.seat)
  await host.move({ type: 'remove', seatId: phone.seat! })
  expect((await connect(login).emitWithAck('access', recover)).ok).toBe(false)
  expect((await account('games', {}, login)).games).toEqual([])
})

it('keeps solo play private and denies expired account sessions and completed seat transfers', async () => {
  const login = await signIn('solo@example.org')
  const solo = await enter(
    { type: 'solo', name: 'Sam', colour: 'red', mark: 'sun', bots: ['easy'], publicCash: false },
    login,
  )
  expect(solo.initial.seats[0].mark).toBe('sun')
  expect(solo.initial.watchCode).toBeUndefined()
  expect(db.prepare('SELECT * FROM watch_codes').all()).toHaveLength(0)
  const { code } = solo.initial
  const recover = { type: 'recover', code } as const
  const previous = connect(login)
  await previous.emitWithAck('clock')
  db.prepare('UPDATE account_sessions SET expires=0').run()
  expect((await previous.emitWithAck('access', recover)).ok).toBe(false)
  const current = await signIn('solo@example.org', 'login')
  expect((await enter(recover, current)).seat).toBe(solo.seat)
  db.exec("UPDATE rooms SET snapshot=json_set(snapshot,'$.phase','finished')")
  expect((await connect(current).emitWithAck('access', recover)).ok).toBe(false)
  expect((await account('games', {}, current)).games).toEqual([])
})

it('leaves the original phone connected and its token valid if seat transfer rolls back', async () => {
  const login = await signIn('retry@example.org')
  const tv = await enter({ type: 'create', publicCash: false })
  const { code } = tv.initial
  const phone = await enter({ type: 'join', code, colour: 'red', name: 'Alex' }, login)
  const notice = vi.fn()
  phone.socket.on('transferred', notice)
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  // The room touch runs after updating the seat digest in the transaction.
  db.exec(
    "CREATE TRIGGER late_failure BEFORE UPDATE OF touched ON rooms BEGIN SELECT RAISE(ABORT,'test'); END;",
  )
  expect((await connect(login).emitWithAck('access', { type: 'recover', code })).ok).toBe(false)
  db.exec('DROP TRIGGER late_failure')
  expect(error).toHaveBeenCalledWith('Could not process a game request.')
  await phone.move({ type: 'ready', ready: true })
  expect(notice).not.toHaveBeenCalled()
  expect((await enter({ type: 'resume', code, token: phone.token! })).seat).toBe(phone.seat)
})

it('returns a mixed table in one fresh lobby, protecting each seat and rechecking transfers', async () => {
  const tv = await enter({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('tycoon'), teamSize: 2 }, seed: 'old-field' },
  })
  const code = tv.initial.code
  const back = (c: typeof tv) => ({ type: 'rematch', code, token: c.token! }) as const
  expect((await connect().emitWithAck('access', back(tv))).ok).toBe(false)
  await tv.move({ type: 'addBot', difficulty: 'hard', personality: 'strategic' })
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Ana', company: 'Petro', mark: 'drop' })
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Bea' })
  await tv.move({ type: 'addBot', difficulty: 'medium' })
  await tv.move({ type: 'options', drilling: 'easy', inactivity: true })
  await a.move({ type: 'ready', ready: true })
  await b.move({ type: 'ready', ready: true })
  const start = await tv.move({ type: 'start' })
  db.prepare(
    "UPDATE rooms SET snapshot=json_set(snapshot,'$.phase','finished','$.hold',NULL,'$.report',json(?)) WHERE code=?",
  ).run(JSON.stringify({ places: {}, history: [], winners: [] }), code)
  expect((await connect().emitWithAck('access', { type: 'rematch', code, token: 'x'.repeat(43) })).ok).toBe(
    false,
  )
  const login = await signIn('return@example.org')
  const [first, second] = await Promise.all([enter(back(a), login), enter(back(b))])
  const room = first.initial
  expect(second.initial.code).toBe(room.code)
  expect(room.code).not.toBe(code)
  expect(room).toMatchObject({
    phase: 'lobby',
    rematchLobby: true,
    inactivity: true,
    drilling: 'easy',
    turn: 0,
    publicCash: false,
    config: start.config,
  })
  const roster = (snapshot: Snapshot) =>
    snapshot.seats.map(({ name, bot, colour, company, mark, personality }) => ({
      name,
      bot,
      colour,
      company,
      mark,
      personality,
    }))
  expect(roster(room)).toEqual(roster(start))
  expect(room.seats.every((s) => !s.plots.length && s.ready === !!s.bot)).toBe(true)
  expect(first.seat).toBe(room.seats[1].id)
  expect(first.seat).not.toBe(a.seat)
  expect(first.token).not.toBe(a.token)
  expect((await enter(back(a), login)).token).toBe(first.token)
  expect(JSON.stringify(room)).not.toContain('old-field')
  expect(
    (await connect().emitWithAck('access', { type: 'join', name: 'Extra', colour: 'red', code: room.code }))
      .ok,
  ).toBe(false)
  const waiting = await enter({ type: 'resume', code, token: tv.token! })
  expect(waiting.initial.rematchOpen).toBe(true)
  const display = await enter(back(tv))
  const watch = await enter({ type: 'watch', code: display.initial.watchCode! })
  expect(watch.initial.joinCode).toBeUndefined()
  const transferred = await enter({ type: 'recover', code: room.code }, login)
  expect((await connect().emitWithAck('access', back(a))).ok).toBe(false)
  await transferred.move({ type: 'ready', ready: true })
  await second.move({ type: 'ready', ready: true })
  expect((await display.move({ type: 'start' })).phase).toBe('land')
})

it('keeps time-limited return passes separate from the game and rechecks every rematch seat', async () => {
  const host = await enter({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('tycoon'), teamSize: 2 } },
  })
  const { code, watchCode } = host.initial
  const watch = await enter({ type: 'watch', code: watchCode! })
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Ava' })
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Bea' })
  await host.move({ type: 'addBot', difficulty: 'easy' })
  await host.move({ type: 'addBot', difficulty: 'medium' })
  for (const player of [a, b]) await player.move({ type: 'ready', ready: true })
  await host.move({ type: 'start' })
  expect(a.passes).toHaveLength(0)
  db.prepare(
    "UPDATE rooms SET snapshot=json_set(snapshot,'$.phase','finished','$.hold',NULL,'$.report',json(?)) WHERE code=?",
  ).run(JSON.stringify({ places: {}, history: [], winners: [] }), code)
  // Rejoining publishes the final snapshot to the whole table.
  const again = await enter({ type: 'resume', code, token: a.token! })
  await Promise.all([a.sync(), b.sync(), host.sync(), watch.sync(), again.sync()])
  expect(watch.passes).toHaveLength(0)
  const [pass] = a.passes
  expect(pass.token).not.toBe(a.token)
  expect(JSON.stringify(await a.sync())).not.toContain(pass.token)
  expect(JSON.stringify(db.prepare('SELECT * FROM rematch_passes').all())).not.toContain(pass.token)
  const [expired] = again.passes
  expect(expired.token).not.toBe(pass.token)
  const probe = (request: RematchPass) => connect().emitWithAck('rematchStatus', request)
  const denied = async (request: RematchPass) => {
    expect(await probe(request)).toBeNull()
    expect((await connect().emitWithAck('access', request)).ok).toBe(false)
  }
  expect((await connect().emitWithAck('access', { ...pass, type: 'resume' })).ok).toBe(false)
  await denied({ ...pass, code: code === 'ABCDEF' ? 'GHIJKL' : 'ABCDEF' })
  const status = await probe(pass)
  expect(status?.open).toBe(false)
  expect(status?.remainingMs).toBeGreaterThan(14 * 60_000)
  expect(status?.remainingMs).toBeLessThanOrEqual(15 * 60_000)
  expect(db.prepare('SELECT * FROM rematches').all()).toHaveLength(0)
  db.prepare('UPDATE rematch_passes SET expires=0 WHERE digest=?').run(digest(expired.token))
  await denied(expired)
  await stop()
  await start()
  const login = await signIn('table@example.org')
  const results = await enter({ type: 'resume', code, token: b.token! })
  expect(results.initial.rematchOpen).toBeUndefined()
  const returning = await enter(pass, login)
  expect((await results.sync()).rematchOpen).toBe(true)
  const next = returning.initial
  expect((await enter(pass)).token).toBe(returning.token)
  expect((await probe(b.passes[0]))?.open).toBe(true)
  const display = await enter(host.passes[0])
  expect(display.initial.code).toBe(next.code)
  expect(display.initial.watchCode).toBeTruthy()
  expect(next.seats.slice(0, 2).map((s) => s.name)).toEqual(['Ava', 'Bea'])
  await display.move({ type: 'remove', seatId: next.seats[1].id })
  await denied(b.passes[0])
  await display.move({ type: 'addBot', difficulty: 'hard' })
  const moved = await enter({ type: 'recover', code: next.code }, login)
  await denied(pass)
  await moved.move({ type: 'ready', ready: true })
  expect((await display.move({ type: 'start' })).phase).toBe('land')
  await denied(host.passes[0])
})

it('scopes team signals to solvent human teammates without disturbing play or the clock', async () => {
  const tv = await enter({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('tycoon'), teamSize: 2, turnSeconds: 60 } },
  })
  const { code, watchCode } = tv.initial
  const watch = await enter({ type: 'watch', code: watchCode! })
  const a = await enter({ type: 'join', code, colour: 'red', name: 'Annie' })
  const b = await enter({ type: 'join', code, colour: 'blue', name: 'Ben' })
  const c = await enter({ type: 'join', code, colour: 'yellow', name: 'Clara' })
  await tv.move({ type: 'addBot', difficulty: 'medium' })
  for (const client of [a, b, c]) await client.move({ type: 'ready', ready: true })
  const intent = { kind: 'Review this plot', plot: 2 } as const
  const send = (client: typeof tv, round: number, plot = 2) =>
    client.socket.emitWithAck('signal', code, round, { ...intent, plot })
  expect((await send(a, 0)).ok).toBe(false)
  const start = await tv.move({ type: 'start' })
  const round = start.round ?? 0
  for (const client of [tv, watch, b]) expect((await send(client, round)).ok).toBe(false)
  expect((await send(a, round, 81)).ok).toBe(false)
  expect((await send(a, round + 1)).ok).toBe(false)
  expect(await send(a, round)).toEqual({ ok: true, revision: start.revision })
  const teammate = await c.sync()
  expect(teammate.teamSignals).toEqual([{ ...intent, from: a.seat, round }])
  expect(teammate.idleDeadline).toBe(start.idleDeadline)
  for (const client of [tv, watch, b]) expect((await client.sync()).teamSignals).toBeUndefined()
  const resumed = await enter({ type: 'resume', code, token: c.token! })
  expect(resumed.initial.teamSignals).toEqual(teammate.teamSignals)
  await send(a, round, 3)
  expect((await c.sync()).teamSignals).toHaveLength(1)
  await a.socket.emitWithAck('signal', code, round, null)
  expect((await c.sync()).teamSignals).toEqual([])
  await send(a, round)
  db.prepare("UPDATE rooms SET snapshot=json_set(snapshot,'$.round',?) WHERE code=?").run(round + 1, code)
  expect((await enter({ type: 'resume', code, token: c.token! })).initial.teamSignals).toEqual([])
})

it('rematches pass-and-play without multiplying credentials or copying hidden state', async () => {
  const original = await enter({
    type: 'passPlay',
    publicCash: false,
    drilling: 'medium',
    players: [
      { name: 'Lin', colour: 'red' },
      { name: 'Jean', colour: 'blue' },
    ],
  })
  const { code } = original.initial
  const before = db.prepare('SELECT settings FROM rooms WHERE code=?').get(code)
  db.prepare(
    "UPDATE rooms SET snapshot=json_set(snapshot,'$.phase','finished','$.hold',NULL,'$.report',json(?)) WHERE code=?",
  ).run(JSON.stringify({ places: {}, history: [], winners: [] }), code)
  const request = { type: 'rematch', code, token: original.token! } as const
  const next = await enter(request)
  expect(next.initial).toMatchObject({ phase: 'land', drilling: 'medium', passPlay: { locked: true } })
  expect(next.initial.seats.map((s) => s.name)).toEqual(['Lin', 'Jean'])
  expect(next.initial.seats.map((s) => s.id)).not.toEqual(original.initial.seats.map((s) => s.id))
  expect(next.initial.watchCode).toBeUndefined()
  expect(db.prepare('SELECT settings FROM rooms WHERE code=?').get(next.initial.code)).not.toEqual(before)
  expect(db.prepare('SELECT actor FROM credentials WHERE room=?').all(next.initial.code)).toEqual([
    { actor: 'pass-play' },
  ])
  await stop()
  await start()
  expect((await enter(request)).token).toBe(next.token)
})

it('retains three solo saves independently and releases slots only on closure or completion', async () => {
  const login = await signIn('save@example.org')
  const other = await signIn('other@example.org')
  const request: Access = { type: 'solo', colour: 'red', name: 'Field', bots: ['easy'], publicCash: false }
  const saves = async (token: string) => (await account('games', {}, token)).games
  const a = await enter(request, login)
  const b = await enter(request, login)
  const c = await enter(request, login)
  const { code } = a.initial
  const extra = await connect(login).emitWithAck('access', request)
  expect(extra).toMatchObject({ ok: false, error: expect.stringContaining('3 solo saves') })
  expect(db.prepare('SELECT code FROM rooms').all()).toHaveLength(3)
  expect(await saves(other)).toEqual([])
  expect((await connect(other).emitWithAck('closeSoloSave', code, a.seat!)).ok).toBe(false)
  expect((await connect(login).emitWithAck('closeSoloSave', code, b.seat!)).ok).toBe(false)
  const guest = await enter(request)
  const guestResume = { type: 'resume', code: guest.initial.code, token: guest.token! } as const
  expect(await connect(login).emitWithAck('access', guestResume)).toMatchObject({
    ok: true,
    soloSave: 'full',
  })
  expect(await saves(login)).toHaveLength(3)
  await stop()
  await start()
  db.prepare('UPDATE rooms SET touched=0').run()
  await stop()
  await start()
  expect(db.prepare('SELECT code FROM rooms').all()).toHaveLength(3)
  expect(await saves(login)).toHaveLength(3)
  expect(await connect().emitWithAck('resumable', { type: 'resume', code, token: a.token! })).toBe(true)
  const moved = await enter({ type: 'recover', code }, login)
  expect(moved.seat).toBe(a.seat)
  const ended = vi.fn()
  moved.socket.on('soloEnded', ended)
  expect((await connect(login).emitWithAck('closeSoloSave', code, a.seat!)).ok).toBe(true)
  await moved.socket.emitWithAck('clock')
  expect(ended).toHaveBeenCalledWith(code)
  expect((await connect(login).emitWithAck('access', { type: 'recover', code })).ok).toBe(false)
  expect((await account('history', {}, login)).games).toHaveLength(0)
  const replacement = await enter(request, login)
  expect(await saves(login)).toHaveLength(3)
  const finish = db.prepare(
    "UPDATE rooms SET touched=?,snapshot=json_set(snapshot,'$.phase','finished','$.hold',NULL,'$.report',json(?)) WHERE code=?",
  )
  finish.run(Date.now(), JSON.stringify({ places: {}, history: [], winners: [] }), b.initial.code)
  expect(await saves(login)).toHaveLength(2)
  await enter(request, login)
  const again = { type: 'rematch', code: b.initial.code, token: b.token! } as const
  expect(await connect(login).emitWithAck('access', again)).toMatchObject({
    ok: false,
    error: expect.stringContaining('3 solo saves'),
  })
  expect(db.prepare('SELECT * FROM rematches').all()).toHaveLength(0)
  expect((await replacement.socket.emitWithAck('endSolo', replacement.initial.code)).ok).toBe(true)
  expect((await enter(again, login)).initial.solo).toBe(true)
  expect(await saves(login)).toHaveLength(3)
  expect((await saves(login)).some((row: { code: string }) => row.code === c.initial.code)).toBe(true)
}, 15000)
