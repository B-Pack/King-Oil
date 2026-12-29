import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLogin } from './accountAuth'
import { Store } from './store'

const origin = 'https://example.org'
let db: DatabaseSync, store: Store, dir: string, url: string, server: Server
let a: string, b: string, c: string

function setup() {
  const app = express()
  store.accounts.mount(app, [origin], true)
  server = app.listen(0, '127.0.0.1')
}

async function start() {
  setup()
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Server not ready')
  url = 'http://127.0.0.1:' + address.port + '/account/'
}
function stop() {
  return new Promise<void>((resolve) => server.close(() => resolve()))
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'king-oil-social-'))
  const file = join(dir, 'game.sqlite')
  store = new Store(file)
  db = new DatabaseSync(file)
  await start()
  function login(email: string) {
    const id = db
      .prepare("INSERT INTO accounts(email,salt,password_hash) VALUES(?,'','')")
      .run(email).lastInsertRowid
    return createLogin(db, Number(id)).token
  }
  a = login('a@example.org')
  b = login('b@example.org')
  c = login('c@example.org')
})
afterEach(async () => {
  vi.restoreAllMocks()
  await stop()
  db.close()
  store.close()
  rmSync(dir, { recursive: true, force: true })
})

async function call(token: string, body: object, route = 'friends', status = 200) {
  const response = await fetch(url + route, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  })
  const result = await response.json()
  expect(response.status, JSON.stringify(result)).toBe(status)
  expect(response.headers.get('cache-control')).toBe('no-store')
  return result
}
it('isolates signed-in players sharing a tunnel peer without lifting their individual limits', async () => {
  for (let n = 0; n < 60; n++) await call(a, {}, 'pulse')
  await call(a, {}, 'pulse', 429)
  await call(b, {}, 'pulse')
})

const list = (token: string) => call(token, { type: 'list' })
const scores = (token: string) => call(token, {}, 'scores')
const profile = (nickname: string) => ({
  type: 'profile',
  nickname,
  company: 'Prairie Co',
  mark: 'drop',
  presence: false,
  leaderboard: false,
})

async function request() {
  const { profile: p } = await call(b, profile('Bea'))
  const formatted = (p.code.slice(0, 4) + ' ' + p.code.slice(4)).toLowerCase()
  const sender = await call(a, { type: 'request', code: formatted })
  expect(sender.contacts[0]).toMatchObject({
    relation: 'outgoing',
    nickname: 'Bea',
    mark: 'drop',
    company: 'Prairie Co',
    status: null,
  })
  const receiver = await list(b)
  expect(receiver.count).toBe(1)
  return { alice: receiver.contacts[0].id, bea: sender.contacts[0].id }
}
async function connect() {
  const pair = await request()
  const accepted = await call(b, { type: 'accept', id: pair.alice })
  expect(accepted.count).toBe(0)
  expect(accepted.contacts[0].relation).toBe('friend')
  return pair
}

it('authenticates every social endpoint and rejects invalid or forged updates', async () => {
  for (const route of ['profile', 'pulse', 'friends', 'scores']) {
    await call('x'.repeat(43), {}, route, 401)
    await call(a, { account: 2 }, route, 400)
  }
  const p = await call(a, {}, 'profile')
  expect(p).toMatchObject({ mark: 'derrick', presence: false, leaderboard: false })
  expect(p.code).toMatch(/^[A-Z2-9]{8}$/)
  expect(p.nickname).not.toContain('example.org')
  for (const body of [
    { ...profile('A'), mark: 'unsafe' },
    { ...profile('Alice'), company: 'x'.repeat(41) },
    profile(' '),
    profile('A\u202eB'),
    { type: 'request', code: p.code },
    { type: 'request', code: 'WRONG' },
  ]) {
    await call(a, body, 'friends', 400)
  }
  await call(a, {}, 'logout')
  await call(a, { type: 'list' }, 'friends', 401)
  db.exec('UPDATE account_sessions SET expires=1')
  await call(b, {}, 'scores', 401)
})

it('rotates a code without exposing the replacement, requires mutual consent and persists friends across restart', async () => {
  const { alice, bea } = await request()
  const { code } = await call(b, {}, 'profile')
  const rotated = await call(b, { type: 'replace' })
  expect(rotated.profile.code).not.toBe(code)
  await call(c, { type: 'request', code }, 'friends', 400)
  await call(a, { type: 'accept', id: bea }, 'friends', 400)
  await call(c, { type: 'accept', id: alice }, 'friends', 400)
  await call(b, { type: 'request', code: (await list(a)).profile.code }, 'friends', 400)
  await call(b, { type: 'accept', id: alice })
  await stop()
  await start()
  const data = await list(a)
  expect(data.contacts[0].relation).toBe('friend')
  for (const secret of [rotated.profile.code, 'example.org', b, 'account_sessions', 'password_hash'])
    expect(JSON.stringify(data)).not.toContain(secret)
  expect((await list(c)).contacts).toEqual([])
  await call(b, { type: 'decline', id: alice }, 'friends', 400)
  await call(a, { type: 'remove', id: bea })
  expect((await list(b)).contacts).toEqual([])
})

it('limits invitation delivery to a valid open lobby and its intended recipient', async () => {
  const { bea } = await connect()
  const holder = store.access({ type: 'create', publicCash: false })
  const room = holder.game.code
  const invite = { type: 'invite', id: bea, room, token: holder.token }
  await call(c, invite, 'friends', 400)
  await call(a, { ...invite, token: 'x'.repeat(43) }, 'friends', 400)
  const unrelated = store.access({ type: 'create', publicCash: false })
  await call(a, { ...invite, token: unrelated.token }, 'friends', 400)
  await call(a, { ...invite, token: holder.watchCode }, 'friends', 400)
  const sent = await call(a, invite)
  const invitation = sent.contacts[0].sent
  expect(invitation).toBeTruthy()
  expect((await call(b, {}, 'pulse')).count).toBe(1)
  const incoming = await list(b)
  expect(incoming.room).toBeUndefined()
  expect(incoming.contacts[0].invitation).toBe(invitation)
  expect(JSON.stringify(incoming)).not.toContain(holder.token)
  const accept = { type: 'join', invitation }
  await call(a, accept, 'friends', 400)
  await call(c, accept, 'friends', 400)
  const reply = await call(b, accept)
  expect(reply.room).toBe(room)
  expect(store.read(room).seats).toHaveLength(0)
  await call(b, accept, 'friends', 400)
  const player = store.access({ type: 'join', code: room, name: 'Ada', colour: 'blue' })
  await call(a, { ...invite, token: player.token })
  store.command(
    { code: room, actor: holder.actor },
    { revision: player.game.revision, id: randomUUID(), action: { type: 'remove', seatId: player.actor } },
    new Set(),
  )
  expect((await list(b)).count).toBe(0)
  await call(a, { ...invite, token: player.token }, 'friends', 400)
})

it('removes stale invitations when a recipient joins another way or the game starts', async () => {
  const { bea } = await connect()
  const host = store.access({ type: 'create', publicCash: false })
  const room = host.game.code
  const invite = { type: 'invite', id: bea, room, token: host.token }
  await call(a, invite)
  const first = store.access({ type: 'join', code: room, name: 'Bea', colour: 'blue' })
  store.accounts.link(b, room, first.actor)
  expect((await list(b)).count).toBe(0)
  await call(a, invite, 'friends', 400)
  const next = store.access({ type: 'create', publicCash: false })
  const code = next.game.code
  const sent = await call(a, { ...invite, room: code, token: next.token })
  const alice = store.access({ type: 'join', code, name: 'Alice', colour: 'blue' })
  const other = store.access({ type: 'join', code, name: 'Charlie', colour: 'red' })
  const connected = new Set([alice.actor, other.actor])
  for (const actor of connected) {
    store.command(
      { code, actor },
      { revision: store.read(code).revision, id: randomUUID(), action: { type: 'ready', ready: true } },
      connected,
    )
  }
  store.command(
    { code, actor: alice.actor },
    { revision: store.read(code).revision, id: randomUUID(), action: { type: 'start' } },
    connected,
  )
  await call(b, { type: 'join', invitation: sent.contacts[0].sent }, 'friends', 400)
  expect((await list(b)).count).toBe(0)
})

it('keeps one pending request per pair and restricts cancellation and decline to the correct party', async () => {
  const code = (await list(b)).profile.code
  const send = () =>
    fetch(url + 'friends', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + a },
      body: JSON.stringify({ type: 'request', code }),
    }).then((response) => response.status)
  expect((await Promise.all([send(), send()])).sort()).toEqual([200, 400])
  const bea = (await list(a)).contacts[0].id
  const alice = (await list(b)).contacts[0].id
  await call(b, { type: 'cancel', id: alice }, 'friends', 400)
  await call(a, { type: 'decline', id: bea }, 'friends', 400)
  await call(a, { type: 'cancel', id: bea })
  expect((await list(b)).count).toBe(0)
  expect(await send()).toBe(200)
  await call(b, { type: 'decline', id: alice })
  expect((await list(a)).contacts).toEqual([])
})

it('revokes invitations after expiry, withdrawal, dismissal, full rooms or a block', async () => {
  const { alice, bea } = await connect()
  const host = store.access({ type: 'create', publicCash: true })
  const room = host.game.code
  const invite = async () =>
    (await call(a, { type: 'invite', room, token: host.token, id: bea })).contacts[0].sent
  const withdrawn = await invite()
  await call(a, { type: 'withdraw', invitation: withdrawn })
  await call(b, { type: 'join', invitation: withdrawn }, 'friends', 400)
  await call(b, { type: 'dismiss', invitation: await invite() })
  const expired = await invite()
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 601000)
  await call(b, { type: 'join', invitation: expired }, 'friends', 400)
  expect((await list(a)).contacts[0].sent).toBeNull()
  const blocked = await invite()
  await call(b, { type: 'block', id: alice })
  await call(b, { type: 'join', invitation: blocked }, 'friends', 400)
  expect((await list(a)).contacts).toHaveLength(0)
  await call(a, { type: 'request', code: (await list(b)).profile.code }, 'friends', 400)
  await call(b, { type: 'request', code: (await list(a)).profile.code }, 'friends', 400)
  await call(b, { type: 'unblock', id: alice })
  expect((await list(a)).contacts).toHaveLength(0)
  await connect()
  const filled = await invite()
  for (const colour of ['blue', 'red', 'white', 'yellow'] as const)
    store.access({ type: 'join', code: room, colour, name: colour })
  await call(b, { type: 'join', invitation: filled }, 'friends', 400)
  await call(a, { type: 'invite', room, token: host.token, id: bea }, 'friends', 400)
})

it('limits opt-in presence to accepted friends and recently authenticated games', async () => {
  await connect()
  const status = async () => (await list(a)).contacts[0].status
  await call(b, {}, 'pulse')
  expect(await status()).toBeNull()
  const enabled = { ...profile('Bea'), presence: true }
  await call(b, enabled)
  await call(b, { room: 'ABC234' }, 'pulse')
  expect(await status()).toBe('Online')
  const solo = store.access({ type: 'solo', publicCash: false, bots: ['hard'], name: 'Bea', colour: 'red' })
  const room = solo.game.code
  store.accounts.link(b, room, solo.actor)
  await call(b, { room }, 'pulse')
  expect(await status()).toBe('In game')
  expect((await list(c)).contacts).toEqual([])
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 66000)
  expect(await status()).toBe('Offline')
  await call(b, { room }, 'pulse')
  await call(b, profile('Bea'))
  expect(await status()).toBeNull()
  expect(db.prepare('SELECT * FROM friend_presence').all()).toHaveLength(0)
  await call(b, enabled)
  await call(b, { room }, 'pulse')
  await call(b, {}, 'logout')
  expect(await status()).toBe('Offline')
})

it('uses all finished games for lifetime stats, exposing only opted-in friends’ wins and counts', async () => {
  const { bea } = await connect()
  const insert = db.prepare('INSERT INTO account_history(account,actor,result) VALUES(2,?,?)')
  for (const [place, score, solo] of [
    [1, 94000, true],
    [1, 80000, false],
    [4, null, false],
  ]) {
    insert.run(randomUUID(), JSON.stringify({ place, score, solo, tied: score === 80000 }))
  }
  expect((await scores(b)).stats).toEqual({
    games: 3,
    wins: 2,
    solo: 1,
    average: 2,
    best: 94000,
    bankruptcies: 1,
    tracked: 0,
    attempts: null,
    discoveries: null,
    income: null,
  })
  expect((await scores(a)).leaders).toHaveLength(1)
  await call(b, { ...profile('Bea'), leaderboard: true })
  expect((await scores(c)).leaders).toHaveLength(1)
  const visible = await scores(a)
  expect(visible.leaders[0]).toEqual({ games: 3, wins: 2, self: 0, nickname: 'Bea', mark: 'drop' })
  expect(JSON.stringify(visible)).not.toContain('94000')
  await call(b, profile('Bea'))
  expect((await scores(a)).leaders).toHaveLength(1)
  await call(b, { ...profile('Bea'), leaderboard: true })
  await call(a, { type: 'block', id: bea })
  expect((await scores(a)).leaders).toHaveLength(1)
})

it('tracks only measured games, combining attempts rather than averaging percentages', async () => {
  const insert = db.prepare('INSERT INTO account_history(account,actor,result) VALUES(2,?,?)')
  for (const row of [
    { place: 1, score: 5000 },
    { place: 1, score: 90000, attempts: 2, discoveries: 1, income: 4000 },
    { place: 2, score: null, attempts: 10, discoveries: 8, income: 32000 },
  ])
    insert.run(randomUUID(), JSON.stringify(row))
  expect((await scores(b)).stats).toMatchObject({
    games: 3,
    wins: 2,
    tracked: 2,
    attempts: 12,
    discoveries: 9,
    income: 36000,
  })
  expect((await scores(a)).stats).toMatchObject({ games: 0, tracked: 0, attempts: null })
})

it('limits Ready to play to visible sessions and clears it with consent', async () => {
  await connect()
  const status = async () => (await list(a)).contacts[0].status
  const ready = { type: 'availability', ready: true }
  await call(b, ready, 'friends', 400)
  await call(b, { ...profile('Bea'), presence: true })
  await call(b, ready)
  await call(b, {}, 'pulse')
  expect(await status()).toBe('Ready to play')
  expect((await list(c)).contacts).toEqual([])
  await call(b, { ...ready, ready: false })
  expect(await status()).toBe('Online')
  await call(b, ready)
  await call(b, profile('Bea'))
  expect(await status()).toBeNull()
  expect((await list(b)).ready).toBe(false)
})
it('checks private admission at seat creation and revokes even opened invitations', async () => {
  const { bea } = await connect()
  const create = { type: 'create', publicCash: false, inviteOnly: true } as const
  expect(() => store.access(create)).toThrow(/Sign in/)
  const host = store.access(create, a)
  const room = host.game.code
  const join = { type: 'join', code: room, colour: 'red', name: 'Bea' } as const
  const invite = { type: 'invite', room, token: host.token, id: bea }
  const opening = async () => {
    const invitation = (await call(a, invite)).contacts[0].sent
    expect((await list(b)).contacts[0].privateGame).toBe(1)
    expect((await call(b, { type: 'join', invitation })).room).toBe(room)
    expect((await list(b)).count).toBe(0)
    return invitation
  }
  expect(() => store.access(join, b)).toThrow(/Invite only/)
  const invitation = await opening()
  await call(a, { type: 'withdraw', invitation })
  expect(() => store.access(join, b)).toThrow(/Invite only/)
  await opening()
  expect(() => store.access(join, c)).toThrow(/Invite only/)
  expect(() => store.access(join)).toThrow(/Invite only/)
  store.access({ ...join, name: 'Alice', colour: 'blue' }, a)
  expect(() => store.access({ ...join, colour: 'blue' }, b)).toThrow(/colour/)
  expect(store.access(join, b).game.seats).toHaveLength(2)
  expect(() => store.access(join, b)).toThrow(/Invite only/)
})

it('requires the same host account and rechecks private invitation expiry and blocking', async () => {
  const { bea, alice } = await connect()
  const host = store.access({ type: 'create', publicCash: true, inviteOnly: true }, a)
  const room = host.game.code
  const invite = { type: 'invite', room, token: host.token, id: bea }
  await call(b, { ...invite, id: alice }, 'friends', 400)
  const accept = async () => {
    const invitation = (await call(a, invite)).contacts[0].sent
    await call(b, { type: 'join', invitation })
    return invitation as string
  }
  const join = { type: 'join', code: room, name: 'Bea', colour: 'red' } as const
  const expired = await accept()
  db.prepare('UPDATE invitations SET expires=0 WHERE id=?').run(expired)
  expect(() => store.access(join, b)).toThrow(/Invite only/)
  await accept()
  await call(a, { type: 'block', id: bea })
  expect(() => store.access(join, b)).toThrow(/Invite only/)
  expect(db.prepare('SELECT * FROM admissions').all()).toEqual([])
})
