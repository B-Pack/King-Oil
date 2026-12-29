import { presetConfig } from '@king/config'
import { accountPresetLimit } from '@king/protocol'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Store } from './store'

const localFetch = globalThis.fetch
const origin = 'https://play.example.org'
const email = 'player@example.org'
const password = 'test-only passphrase'
let directory: string, url: string, db: DatabaseSync, store: Store, server: Server
const outbox: { to: string[]; text: string }[] = []

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'king-oil-accounts-'))
  const path = join(directory, 'game.sqlite')
  store = new Store(path)
  db = new DatabaseSync(path)
  vi.stubEnv('RESEND_API_KEY', '')
  vi.stubEnv('ACCOUNT_EMAIL_FROM', '')
  // The account server can only send to this in-memory mailbox.
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (endpoint, options) => {
    expect(endpoint).toBe('https://api.resend.com/emails')
    expect(options).toMatchObject({
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: 'Bearer fixture' },
    })
    outbox.push(JSON.parse(String(options?.body)))
    return new Response('{}')
  })
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  outbox.length = 0
  await new Promise<void>((resolve) => server.close(() => resolve()))
  db.close()
  store.close()
  rmSync(directory, { recursive: true, force: true })
})

async function start(production = false, mail = false) {
  if (mail) {
    vi.stubEnv('RESEND_API_KEY', 'fixture')
    vi.stubEnv('ACCOUNT_EMAIL_FROM', 'game@example.org')
  }
  const app = express()
  store.accounts.mount(app, [origin], production)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected a test port.')
  url = 'http://127.0.0.1:' + address.port + '/account/'
}
function post(route: string, body: object, token?: string) {
  return localFetch(url + route, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  })
}
async function login(route: 'register' | 'login', address = email, pass = password, code?: string) {
  const response = await post(route, { email: address, password: pass, code })
  expect(response.status).toBe(200)
  const { token } = await response.json()
  expect(token).toMatch(/^[\w-]{43}$/)
  return String(token)
}
function latestCode(recipient = email) {
  const letter = outbox.at(-1)
  expect(letter?.to).toEqual([recipient])
  const code = letter?.text.match(/\b\d{8}\b/)?.[0]
  if (!code) throw new Error('Missing email code.')
  return code
}

it(
  'verifies mailbox ownership without exposing registration status and revokes all sessions on reset',
  { timeout: 15000 },
  async () => {
    await start(true, true)
    const signup = await post('register', { email, password })
    expect(signup.status).toBe(202)
    const signupCode = latestCode()
    expect(await signup.json()).toEqual({ verify: true })
    const first = await login('register', email, password, signupCode)
    const second = await login('login', email.toUpperCase())
    expect(first).not.toBe(second)
    expect(await (await post('register', { email, password })).json()).toEqual({ verify: true })
    expect(outbox).toHaveLength(1)
    const unknown = await post('forgot', { email: 'another@example.org' })
    const known = await post('forgot', { email })
    expect(known.status).toBe(202)
    expect(known.status).toBe(unknown.status)
    expect(await known.json()).toEqual(await unknown.json())
    expect(outbox).toHaveLength(2)
    const code = latestCode()
    const update = { email, password: 'a replacement test passphrase', code }
    const incorrect = { ...update, code: code === '00000000' ? '00000001' : '00000000' }
    expect((await post('reset', incorrect)).status).toBe(400)
    expect((await post('reset', update)).status).toBe(200)
    expect((await post('reset', update)).status).toBe(400)
    for (const token of [first, second]) expect((await post('history', {}, token)).status).toBe(401)
    const rejected = await post('login', { email, password })
    const missing = await post('login', { email: 'another@example.org', password })
    expect(rejected.status).toBe(401)
    expect(await rejected.json()).toEqual(await missing.json())
    const renewed = await login('login', email, update.password)
    const account = db.prepare('SELECT * FROM accounts').get()
    expect(account?.password_hash).toMatch(/^[0-9a-f]{128}$/)
    expect(account?.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(db.prepare('SELECT digest FROM account_sessions').get()?.digest).not.toEqual(renewed)
  },
)

it('limits guesses, code issuance and lifetime, including unknown email addresses', async () => {
  await start(true, true)
  const issue = () => post('register', { email, password })
  await issue()
  const code = latestCode()
  const bad = code === '11111111' ? '00000000' : '11111111'
  for (let i = 0; i < 5; i++)
    expect((await post('register', { email, password, code: bad })).status).toBe(400)
  expect((await post('register', { email, password, code })).status).toBe(400)
  await issue()
  await issue()
  expect((await issue()).status).toBe(429)
  for (let i = 0; i < 3; i++) expect((await post('forgot', { email })).status).toBe(202)
  expect((await post('forgot', { email })).status).toBe(429)
  expect(outbox).toHaveLength(3)
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16 * 60_000)
  expect((await post('register', { email, password, code: latestCode() })).status).toBe(400)
  expect((await issue()).status).toBe(202)
})

it('requires an allowed Origin in production, limits JSON and keeps existing login available without mail', async () => {
  // Provision an existing local account before starting a production instance.
  await start()
  await login('register')
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await start(true)
  for (const value of [undefined, 'https://play.example.org.invalid', new URL(url).origin]) {
    const headers = value ? { Origin: value } : undefined
    const response = await localFetch(url + 'history', { method: 'OPTIONS', headers })
    expect(response.status).toBe(403)
    expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false)
  }
  const response = await localFetch(url + 'history', { method: 'OPTIONS', headers: { Origin: origin } })
  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect((await post('register', { email, password })).status).toBe(503)
  expect((await post('forgot', { email })).status).toBe(503)
  expect((await post('login', { email, password: 'tiny' })).status).toBe(400)
  expect((await post('login', { email, password: 'X'.repeat(4096) })).status).toBe(400)
  expect((await post('login', { email, password, extra: true })).status).toBe(400)
  const token = await login('login')
  expect((await post('history', { token })).status).toBe(400)
  expect((await post('history', {}, token)).status).toBe(200)
  db.prepare('UPDATE account_sessions SET expires = 0').run()
  expect((await post('history', {}, token)).status).toBe(401)
  expect(outbox).toHaveLength(0)
})

it('credits a midgame sign-in once after logout and retains the private result beyond room expiry', async () => {
  await start()
  const { game, actor } = store.access({
    type: 'solo',
    name: 'Ada',
    company: 'Prairie',
    colour: 'red',
    bots: ['easy'],
    publicCash: false,
  })
  const { code } = game
  const token = await login('register')
  const other = await login('register', 'other@example.org')
  const bot = game.seats.find((s) => s.bot)!
  store.accounts.link(other, code, bot.id)
  store.accounts.link(other, code, 'host')
  store.accounts.link('x'.repeat(43), code, actor)
  expect(db.prepare('SELECT * FROM account_players').all()).toHaveLength(0)
  store.accounts.link(token, code, actor)
  store.accounts.link(token, code, actor)
  expect((await (await post('history', {}, token)).json()).games).toEqual([])
  expect((await post('logout', {}, token)).status).toBe(200)
  expect((await post('history', {}, token)).status).toBe(401)

  // Start directly at a final unpayable bill and let the real engine settle it.
  game.phase = 'debt'
  game.hold = null
  game.active = actor
  game.turn = 17
  game.debt = { amount: 100_000, to: 'bank', category: 'drill', plot: null }
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
  const command = { action: { type: 'bankrupt' as const }, id: randomUUID(), revision: game.revision }
  const finish = () => store.command({ code, actor }, command, new Set([actor]))
  db.exec(
    "CREATE TRIGGER fail_result BEFORE INSERT ON account_history BEGIN SELECT RAISE(ABORT,'test rollback'); END;",
  )
  expect(finish).toThrow('test rollback')
  expect(store.read(code).phase).toBe('debt')
  db.exec('DROP TRIGGER fail_result')
  const final = finish().game
  expect(final.phase).toBe('finished')
  expect(finish().replay).toBe(true)
  store.accounts.link(other, code, actor)
  store.accounts.record(final, Date.now())
  db.exec('UPDATE rooms SET touched=0')
  store.expire()
  expect(db.prepare('SELECT * FROM account_players').all()).toHaveLength(0)
  const replacement = await login('login')
  const history = await (await post('history', {}, replacement)).json()
  expect(history.games).toHaveLength(1)
  expect(history.games[0]).toEqual({
    at: expect.any(Number),
    name: 'Ada',
    company: 'Prairie',
    attempts: 0,
    discoveries: 0,
    income: 0,
    replay: expect.any(Number),
    place: 2,
    players: 2,
    tied: false,
    turns: 17,
    solo: true,
    drilling: 'hard',
    reason: 'solvent',
    score: null,
  })
  expect((await (await post('history', {}, other)).json()).games).toEqual([])
  const id = history.games[0].replay
  expect((await post('replay', { id })).status).toBe(401)
  expect((await post('replay', { id }, other)).status).toBe(404)
  expect((await post('replay', { id, account: 1 }, replacement)).status).toBe(400)
  const result = await post('replay', { id }, replacement)
  expect(result.headers.get('cache-control')).toBe('no-store')
  expect(await result.json()).toEqual({
    seats: final.seats.map(({ id, name, colour }) => ({ id, name, colour })),
    history: final.report!.history.map(({ event, turn, bank, board, players }) => ({
      event,
      turn,
      bank,
      board,
      players: players.map(({ seatId, cash, eliminated }) => ({ seatId, cash, eliminated })),
    })),
  })
  expect(db.prepare('SELECT * FROM replay_archive').all()).toHaveLength(1)
})

it('keeps wins and ties newest first across pages and a server restart', async () => {
  await start()
  const token = await login('register')
  for (let n = 1; n <= 13; n++) {
    const { game, actor } = store.access({
      type: 'solo',
      name: 'Player ' + n,
      colour: 'red',
      bots: ['easy'],
      drilling: 'medium',
      publicCash: true,
    })
    const { code } = game
    store.accounts.link(token, code, actor)
    // The active player confirms the last royalty after the bank ran dry.
    game.active = actor
    game.phase = 'draw'
    game.hold = { kind: 'card', at: Date.now(), message: 'Final royalty' }
    game.bank = 0
    for (const seat of game.seats) {
      seat.cash = 346_000
      if (seat.id === actor && n !== 13) seat.unpaid = 500
    }
    db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
    store.command(
      { code, actor },
      { revision: game.revision, id: randomUUID(), action: { type: 'continue' } },
      new Set([actor]),
    )
  }
  await new Promise<void>((resolve) => server.close(() => resolve()))
  store.close()
  store = new Store(join(directory, 'game.sqlite'))
  await start()
  const page = await (await post('history', {}, token)).json()
  expect(page.games).toHaveLength(12)
  const result = await post('replay', { id: page.games[0].replay }, token)
  expect(result.status).toBe(200)
  expect((await result.json()).history[0].board).toEqual({})
  expect(page.games[0]).toMatchObject({
    name: 'Player 13',
    place: 1,
    tied: true,
    score: 346_000,
    drilling: 'medium',
    reason: 'bank',
  })
  const last = await (await post('history', { before: page.next }, token)).json()
  expect(last.next).toBeUndefined()
  expect(last.games).toHaveLength(1)
  expect(last.games[0]).toMatchObject({ name: 'Player 1', place: 1, tied: false, score: 346_500 })
})

it('stores one replay for linked accounts and counts only earned cash and their own discoveries', async () => {
  await start()
  const { game, actor } = store.access({
    type: 'solo',
    name: 'Ada',
    colour: 'red',
    bots: ['easy'],
    publicCash: false,
  })
  const first = await login('register')
  const second = await login('register', 'second@example.org')
  store.accounts.link(first, game.code, actor)
  store.accounts.link(second, game.code, actor)
  const bot = game.seats.find((s) => s.bot)!
  game.history[0].drills = [
    { seatId: actor, outcome: 'shallow' },
    { seatId: actor, outcome: 'dry' },
    { seatId: bot.id, outcome: 'deep' },
  ]
  game.phase = 'draw'
  game.active = actor
  game.hold = { kind: 'card', at: Date.now(), message: 'Final royalty' }
  game.bank = 0
  game.seats[0].cash = 612000
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), game.code)
  const add = db.prepare(
    'INSERT INTO ledger(room, revision, category, participant, amount, balance) VALUES (?,?,?,?,?,?)',
  )
  for (const [category, amount] of [
    ['payment', 12000],
    ['trade', 4500],
    ['depletion', 500],
    ['royalty', 2000],
    ['payment', -1000],
  ] as const) {
    add.run(game.code, game.revision, category, actor, amount, 80000)
  }
  add.run(game.code, game.revision, 'royalty', bot.id, 60000, 80000)
  store.command(
    { code: game.code, actor },
    { revision: game.revision, id: randomUUID(), action: { type: 'continue' } },
    new Set([actor]),
  )
  const archiveCount = () => db.prepare('SELECT count(*) n FROM replay_archive').get()!.n
  expect(archiveCount()).toBe(1)
  const ids = []
  for (const token of [first, second]) {
    const { games } = await (await post('history', {}, token)).json()
    expect(games[0]).toMatchObject({ attempts: 2, discoveries: 1, income: 19000 })
    ids.push(games[0].replay)
    expect((await post('replay', { id: games[0].replay }, token)).status).toBe(200)
  }
  expect((await post('replay', { id: ids[0] }, second)).status).toBe(404)
  db.exec('PRAGMA foreign_keys=ON')
  const remove = db.prepare('DELETE FROM account_history WHERE id=?')
  remove.run(ids[0])
  expect(archiveCount()).toBe(1)
  remove.run(ids[1])
  expect(archiveCount()).toBe(0)
})

it('keeps full saved setups private, checks revisions and restores after sign-in on another device', async () => {
  await start()
  const owner = await login('register')
  const other = await login('register', 'other@example.org')
  const name = 'Team night'
  const setup = { config: { ...presetConfig('tycoon'), teamSize: 2 }, seed: 'local test seed' }
  const save = { type: 'save', name, setup }
  const list = { type: 'list' }
  expect((await post('presets', list)).status).toBe(401)
  for (const input of [
    { ...save, name: '  ' },
    { ...save, setup: { ...setup, token: 'invalid' } },
    { ...save, setup: { config: { ...setup.config, version: 100 } } },
    { ...save, account: 2 },
  ]) {
    expect((await post('presets', input, owner)).status).toBe(400)
  }
  const result = await post('presets', save, owner)
  expect(result.status).toBe(200)
  expect(result.headers.get('cache-control')).toBe('no-store')
  const { presets } = await result.json()
  expect(presets[0]).toMatchObject({ name, setup })
  const { revision } = presets[0]
  expect(await (await post('presets', list, other)).json()).toEqual({ presets: [] })
  expect((await post('presets', { type: 'delete', revision, name }, other)).status).toBe(409)
  expect((await post('presets', { ...save, revision }, other)).status).toBe(409)
  expect((await post('presets', save, owner)).status).toBe(409)
  await post('logout', {}, owner)
  expect((await post('presets', list, owner)).status).toBe(401)
  const next = await login('login')
  expect(await (await post('presets', list, next)).json()).toEqual({ presets })
  const updated = await post('presets', { ...save, revision, setup: { ...setup, seed: 'new' } }, next)
  const current = (await updated.json()).presets[0]
  expect(current.revision).not.toBe(revision)
  expect((await post('presets', { type: 'delete', name, revision }, next)).status).toBe(409)
  expect((await post('presets', { type: 'delete', name, revision: current.revision }, next)).status).toBe(200)
  expect(await (await post('presets', list, next)).json()).toEqual({ presets: [] })
})
it('bounds the private library and keeps the single automatic slot separate', async () => {
  await start()
  const token = await login('register')
  const setup = { config: presetConfig('sandbox') }
  for (let i = 0; i < accountPresetLimit; i++) {
    expect((await post('presets', { type: 'save', name: 'Test ' + i, setup }, token)).status).toBe(200)
  }
  expect((await post('presets', { type: 'save', name: 'Extra', setup }, token)).status).toBe(409)
  for (const seed of ['old', 'latest'])
    expect((await post('presets', { type: 'latest', setup: { ...setup, seed } }, token)).status).toBe(200)
  const { presets } = await (await post('presets', { type: 'list' }, token)).json()
  expect(presets).toHaveLength(accountPresetLimit + 1)
  expect(presets[0]).toMatchObject({ name: '', setup: { seed: 'latest' } })
})

it(
  'shares Gmail lookup and code budgets across aliases while keeping the original spelling',
  { timeout: 15000 },
  async () => {
    await start(true, true)
    const original = 'North.Ridge+Oil@GoogleMail.com'
    const alias = 'northridge@gmail.com'
    expect((await post('register', { email: original, password })).status).toBe(202)
    await login('register', original, password, latestCode(original))
    const session = await login('login', alias)
    expect(await (await post('history', {}, session)).json()).toMatchObject({ email: original })
    for (const variant of [alias, 'north.ridge+other@gmail.com'])
      expect((await post('register', { email: variant, password })).status).toBe(202)
    expect(outbox).toHaveLength(1)
    expect((await post('register', { email: 'north.ridge@gmail.com', password })).status).toBe(429)

    expect((await post('forgot', { email: alias })).status).toBe(202)
    const replacement = 'a new test passphrase'
    const body = { email: 'north.ridge@gmail.com', password: replacement, code: latestCode(original) }
    expect((await post('reset', body)).status).toBe(200)
    expect((await post('history', {}, session)).status).toBe(401)
    await login('login', alias, replacement)
    expect(db.prepare('SELECT email FROM accounts').all()).toEqual([{ email: original }])
  },
)

it('permits only one registration when Gmail spellings race', { timeout: 15000 }, async () => {
  await start()
  const emails = ['ridgecamp@gmail.com', 'Ridge.Camp+test@googlemail.com']
  const results = await Promise.all(emails.map((email) => post('register', { email, password })))
  expect(results.map((r) => r.status).sort()).toEqual([200, 400])
  expect(db.prepare('SELECT email FROM accounts').all()).toEqual([
    { email: emails[results.findIndex((r) => r.ok)] },
  ])
})
