import { once } from 'node:events'
import { createHash } from 'node:crypto'
import type { Server } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeAll, afterEach, beforeEach, expect, it, vi } from 'vitest'
import { insertAccount } from './mailbox'
import { Accounts } from './accounts'
import { createLogin } from './accountAuth'
import { ensureProfile } from './social'

const local = globalThis.fetch
const site = 'https://game.example.org'
const publicApi = 'https://api.example.org'
const googleUser = 'player@gmail.com'
const steam = '76561190000000001'
const client = 'fixture.apps.googleusercontent.com'
let db: DatabaseSync, server: Server, base: string
let emailCode: string
let keys: Awaited<ReturnType<typeof generateKeyPair>>
let idToken = '',
  authorized = true,
  friends: string[] = [],
  privateList = false
const requests: string[] = []
beforeAll(async () => {
  keys = await generateKeyPair('RS256')
})
beforeEach(async () => {
  db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  const accounts = new Accounts(db)
  const app = express()
  const disabled = express()
  vi.stubEnv('PUBLIC_API_URL', '')
  accounts.mount(disabled, [site], true)
  app.use('/disabled', disabled)
  const remote = await exportJWK(keys.publicKey)
  const cfg = {
    RESEND_API_KEY: 'fixture',
    ACCOUNT_EMAIL_FROM: 'tester@example.org',
    GOOGLE_CLIENT_ID: client,
    GOOGLE_CLIENT_SECRET: 'fixture-secret',
    STEAM_LINK_ENABLED: 'true',
    STEAM_WEB_API_KEY: 'fixture-key',
    PUBLIC_API_URL: publicApi,
  }
  for (const [name, value] of Object.entries(cfg)) vi.stubEnv(name, value)
  idToken = ''
  authorized = true
  privateList = false
  friends = []
  requests.length = 0
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (target, options) => {
    const url = new URL(String(target))
    requests.push(url.hostname)
    if (url.hostname === 'api.resend.com') {
      emailCode = JSON.parse(String(options?.body)).text.match(/[0-9]{8}/)[0]
      return Response.json({})
    }
    if (url.href === 'https://www.googleapis.com/oauth2/v3/certs')
      return Response.json({ keys: [{ ...remote, kid: 'fixture', use: 'sig', alg: 'RS256' }] })
    if (url.href === 'https://oauth2.googleapis.com/token') {
      const body = options?.body as URLSearchParams
      expect(body.get('client_secret')).toBe('fixture-secret')
      expect(body.get('redirect_uri')).toBe(publicApi + '/account/providers/google/callback')
      expect(body.get('code_verifier')).toHaveLength(43)
      expect(createHash('sha256').update(body.get('code_verifier')!).digest('base64url')).toBe(
        body.get('code'),
      )
      return Response.json({ id_token: idToken })
    }
    if (url.href === 'https://steamcommunity.com/openid/login') {
      expect((options?.body as URLSearchParams).get('openid.mode')).toBe('check_authentication')
      return new Response('ns:http://specs.openid.net/auth/2.0\nis_valid:' + authorized + '\n')
    }
    if (url.origin + url.pathname === 'https://api.steampowered.com/ISteamUser/GetFriendList/v1/') {
      expect(url.searchParams.get('steamid')).toBe(steam)
      expect(url.searchParams.has('key')).toBe(false)
      expect(options?.headers).toEqual({ 'x-webapi-key': 'fixture-key' })
      if (privateList) return new Response('private', { status: 401 })
      return Response.json({
        friendslist: { friends: friends.map((steamid) => ({ steamid, relationship: 'friend' })) },
      })
    }
    throw Error('Unexpected provider request')
  })
  accounts.mount(app, [site], true)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error('missing test port')
  base = 'http://127.0.0.1:' + addr.port
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await new Promise((resolve) => server.close(resolve))
  db.close()
})

function post(route: string, data: object = {}, token?: string, origin = site) {
  return local(base + '/account/providers' + route, {
    method: 'POST',
    body: JSON.stringify(data),
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
  })
}
function account(email: string) {
  const id = Number(insertAccount(db, email, 'salt', '00'.repeat(64)).lastInsertRowid)
  ensureProfile(db, id)
  db.prepare('UPDATE profiles SET nickname=? WHERE account=?').run('Player ' + id, id)
  return { id, ...createLogin(db, id) }
}

async function start(provider: string, token?: string) {
  const response = await post('/start', { provider }, token)
  expect(response.status).toBe(200)
  const { url, challenge, api } = await response.json()
  expect(api).toBe(publicApi)
  expect(url).not.toContain(challenge)
  expect(url).not.toContain('fixture-secret')
  if (token) expect(url).not.toContain(token)
  return { url: new URL(url), challenge }
}

async function callback(url: URL, status = 200) {
  const response = await local(base + url.pathname + url.search)
  expect(response.status).toBe(status)
  expect(response.headers.get('cache-control')).toBe('no-store')
  const html = await response.text()
  expect(html).not.toContain('fixture-secret')
  expect(html).not.toContain(steam)
  expect(html).not.toContain('gmail.com')
  if (status === 200) expect(html).toContain(site)
  return html.match(/<strong>(\d{8})<\/strong>/)?.[1]
}
async function google(token?: string, claims: Record<string, unknown> = {}, status = 200) {
  const { url, challenge } = await start('google', token)
  const p = url.searchParams
  expect(url.origin).toBe('https://accounts.google.com')
  expect(p.get('scope')).toBe('openid email')
  idToken = await new SignJWT({
    sub: 'fixture-subject',
    nonce: p.get('nonce'),
    iss: 'https://accounts.google.com',
    aud: client,
    email: googleUser,
    email_verified: true,
    ...claims,
  })
    .setIssuedAt()
    .setExpirationTime('4m')
    .setProtectedHeader({ alg: 'RS256', kid: 'fixture' })
    .sign(keys.privateKey)
  const reply = new URL(p.get('redirect_uri')!)
  reply.searchParams.set('state', p.get('state')!)
  reply.searchParams.set('code', p.get('code_challenge')!)
  const proof = await callback(reply, status)
  return { challenge, proof }
}
async function steamLogin(token: string) {
  const { url, challenge } = await start('steam', token)
  const reply = new URL(url.searchParams.get('openid.return_to')!)
  const id = 'https://steamcommunity.com/openid/id/' + steam
  const assertions = {
    mode: 'id_res',
    claimed_id: id,
    identity: id,
    op_endpoint: url.origin + url.pathname,
    return_to: reply.href,
    ns: 'http://specs.openid.net/auth/2.0',
    signed: 'claimed_id,identity,return_to,op_endpoint,response_nonce,assoc_handle',
    response_nonce: new Date().toISOString().slice(0, 19) + 'Zfixture',
    sig: 'fixture',
    assoc_handle: 'fixture',
  }
  for (const [name, value] of Object.entries(assertions)) reply.searchParams.set('openid.' + name, value)
  return { reply, challenge }
}

it('keeps external providers disabled without an API origin and rejects incomplete configuration', async () => {
  base += '/disabled'
  const state = await post('')
  expect(await state.json()).toMatchObject({ google: false, steam: false, discovery: false })
  expect((await post('/start', { provider: 'google' })).status).toBe(400)
  expect((await post('/start', { provider: 'steam' })).status).toBe(400)
  expect(requests).toEqual([])
})

it('accepts a verified Google sign-in once and preserves the only sign-in method', async () => {
  const proof = await google()
  const first = await post('/finish', proof)
  expect(first.status).toBe(200)
  const session = await first.json()
  expect(session.token).toHaveLength(43)
  expect((await post('/finish', proof)).status).toBe(400)
  expect((await post('/unlink', { provider: 'google' }, session.token)).status).toBe(409)
  const second = await post('/finish', await google())
  expect(second.status).toBe(200)
  expect((await second.json()).token).not.toBe(session.token)
  expect(db.prepare('SELECT COUNT(*) n FROM accounts').get()?.n).toBe(1)
})

it('requires an explicit Google link, matching email and the initiating session', async () => {
  const a = account(googleUser),
    b = account('another@example.org')
  expect((await post('/finish', await google())).status).toBe(409)
  expect((await post('/finish', await google(b.token), b.token)).status).toBe(409)
  const result = await google(a.token)
  expect((await post('/finish', result, b.token)).status).toBe(400)
  expect((await post('/finish', result)).status).toBe(400)
  expect((await post('/finish', result, a.token)).status).toBe(200)
  expect(await (await post('', {}, a.token)).json()).toMatchObject({ linkedGoogle: true })
  expect((await post('/unlink', { provider: 'google' }, a.token)).status).toBe(200)
  expect((await post('/finish', await google())).status).toBe(409)
})

it('refuses invalid Google claims, foreign origins, expired challenges and repeated guesses', async () => {
  for (const claims of [
    { aud: 'wrong' },
    { iss: 'https://example.org' },
    { nonce: 'another' },
    { email_verified: false },
    { azp: 'wrong' },
  ]) {
    expect((await google(undefined, claims, 400)).proof).toBeUndefined()
  }
  expect(
    (await post('/start', { provider: 'google' }, undefined, 'https://foreign.example.org')).status,
  ).toBe(403)
  const answer = await google()
  for (let i = 0; i < 5; i++)
    expect(
      (await post('/finish', { ...answer, proof: answer.proof === '00000000' ? '11111111' : '00000000' }))
        .status,
    ).toBe(400)
  expect((await post('/finish', answer)).status).toBe(400)
  const stale = await google()
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000)
  expect((await post('/finish', stale)).status).toBe(400)
  expect(db.prepare('SELECT COUNT(*) n FROM account_sessions').get()?.n).toBe(0)
})

it('verifies Steam with the fixed provider and rejects incomplete, replayed and revoked links', async () => {
  const { token } = account(googleUser)
  expect((await post('/start', { provider: 'steam' })).status).toBe(401)
  const bad = await steamLogin(token)
  bad.reply.searchParams.set('openid.return_to', 'https://foreign.example.org/')
  await callback(bad.reply, 400)
  expect(requests).toHaveLength(0)
  const unsigned = await steamLogin(token)
  unsigned.reply.searchParams.set('openid.signed', 'identity')
  await callback(unsigned.reply, 400)
  expect(requests).toHaveLength(0)
  authorized = false
  await callback((await steamLogin(token)).reply, 400)
  expect(requests).toEqual(['steamcommunity.com'])
  authorized = true
  const { reply, challenge } = await steamLogin(token)
  const proof = await callback(reply)
  await callback(reply, 400)
  db.exec('DELETE FROM account_sessions')
  expect((await post('/finish', { proof, challenge }, token)).status).toBe(400)
  expect(db.prepare('SELECT COUNT(*) n FROM provider_links').get()?.n).toBe(0)
})

it('matches only opt-in Steam friends, excludes blocks and requests, rate limits and clears on unlink', async () => {
  const { id, token } = account(googleUser)
  const { reply, challenge } = await steamLogin(token)
  const proof = await callback(reply)
  expect((await post('/finish', { proof, challenge }, token)).status).toBe(200)
  expect((await post('/suggestions', {}, token)).status).toBe(400)
  expect((await post('/discovery', { enabled: true }, token)).status).toBe(200)
  const add = db.prepare(
    "INSERT INTO provider_links(provider,subject,account,discoverable) VALUES ('steam',?,?,?)",
  )
  for (let i = 2; i <= 8; i++) {
    const other = account('friend' + i + '@example.org')
    friends.push(steam.slice(0, -1) + i)
    add.run(friends.at(-1)!, other.id, Number(i !== 2))
    if (i === 3 || i === 4)
      db.prepare("INSERT INTO blocks(owner,target,nickname) VALUES(?,?,'Blocked')").run(
        i === 3 ? id : other.id,
        i === 3 ? other.id : id,
      )
    if (i === 5 || i === 6 || i === 7)
      db.prepare('INSERT INTO friendships(sender,target,accepted) VALUES(?,?,?)').run(
        i === 5 ? id : other.id,
        i === 5 ? other.id : id,
        Number(i === 7),
      )
  }
  const results = await (await post('/suggestions', {}, token)).json()
  expect(results).toEqual({ suggestions: [{ nickname: 'Player 8', code: expect.any(String) }] })
  expect((await post('/suggestions', {}, token)).status).toBe(429)
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
  privateList = true
  expect((await post('/suggestions', {}, token)).status).toBe(503)
  expect((await post('/unlink', { provider: 'steam' }, token)).status).toBe(200)
  expect((await post('/suggestions', {}, token)).status).toBe(400)
  expect(db.prepare('SELECT 1 FROM provider_links WHERE account=?').get(id)).toBeUndefined()
})

async function interactive(claims: Record<string, unknown> = {}) {
  const proof = await google(undefined, claims)
  const result = await post('/finish', { ...proof, interactive: true })
  expect(result.ok).toBe(true)
  return result.json()
}

it('creates a passwordless profile with a chosen username after a verified Google callback', async () => {
  const next = await interactive()
  expect(next).toMatchObject({ next: 'create', email: googleUser, checkMail: false })
  expect(db.prepare('SELECT * FROM accounts').all()).toHaveLength(0)
  const confirm = { next: 'create', ticket: next.ticket, nickname: 'North Star' }
  expect((await post('/confirm', { ...confirm, email: 'other@example.org' })).status).toBe(400)
  expect((await post('/confirm', confirm, undefined, 'https://other.example.org')).status).toBe(403)
  expect((await post('/confirm', { ...confirm, nickname: '  ' })).status).toBe(400)
  const session = await (await post('/confirm', confirm)).json()
  expect(session.token).toHaveLength(43)
  expect((await post('/confirm', confirm)).status).toBe(400)
  expect(
    db
      .prepare(
        'SELECT email,salt,nickname,custom FROM accounts JOIN profiles ON profiles.account=accounts.id',
      )
      .get(),
  ).toMatchObject({ email: googleUser, salt: '', nickname: 'North Star', custom: 1 })
  expect((await interactive()).token).toHaveLength(43)
  expect(db.prepare('SELECT COUNT(*) n FROM accounts').get()?.n).toBe(1)
})

it('links a dotted Google address with the password and preserves the profile, history and friends', async () => {
  const { id } = account(googleUser)
  const other = account('peer@example.org')
  const password = 'a local test passphrase'
  const { scryptSync } = await import('node:crypto')
  db.prepare('UPDATE accounts SET password_hash=? WHERE id=?').run(
    scryptSync(password, 'salt', 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }).toString('hex'),
    id,
  )
  db.prepare("UPDATE profiles SET nickname='Old nickname',custom=1 WHERE account=?").run(id)
  db.prepare('INSERT INTO friendships VALUES(?,?,1)').run(id, other.id)
  db.prepare("INSERT INTO account_history(account,actor,result) VALUES(?,'old-seat','{}')").run(id)
  const bad = await interactive()
  expect(bad.next).toBe('link')
  const body = { next: 'link', ticket: bad.ticket, password }
  expect((await post('/confirm', { ...body, password: 'wrong password' })).status).toBe(401)
  expect((await post('/confirm', body)).status).toBe(400)
  expect(db.prepare('SELECT * FROM provider_links').all()).toHaveLength(0)
  const { ticket, next } = await interactive({ email: 'play.er@gmail.com' })
  expect(next).toBe('link')
  const ok = await post('/confirm', { ...body, ticket })
  expect(ok.status).toBe(200)
  const { token } = await ok.json()
  expect(db.prepare('SELECT id,email FROM accounts JOIN provider_links ON account=id').get()).toEqual({
    id,
    email: googleUser,
  })
  expect(await (await post('', {}, token)).json()).toMatchObject({ linkedGoogle: true, password: true })
  expect((await interactive()).token).toHaveLength(43)
  expect(
    db
      .prepare(
        "SELECT p.account,p.nickname FROM profiles p JOIN provider_links l USING(account) JOIN account_history h USING(account) JOIN friendships f ON f.sender=p.account WHERE h.actor='old-seat'",
      )
      .get(),
  ).toMatchObject({ account: id, nickname: 'Old nickname' })
  expect(db.prepare('SELECT COUNT(*) n FROM accounts').get()?.n).toBe(2)
})

it('expires signup tickets without leaving a partial account', async () => {
  const pending = await interactive({ email: 'person@workspace.example', hd: 'workspace.example' })
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 301000)
  expect((await post('/confirm', { next: 'create', ticket: pending.ticket, nickname: 'New' })).status).toBe(
    400,
  )
  expect(db.prepare('SELECT * FROM accounts').all()).toHaveLength(0)
})

it('requires current mailbox ownership for a Google identity using external mail', async () => {
  const pending = await interactive({ email: 'outside@example.org' })
  expect(pending.checkMail).toBe(true)
  const body = { next: 'create', ticket: pending.ticket, nickname: 'Frontier' }
  expect((await post('/confirm', body)).status).toBe(400)
  expect(db.prepare('SELECT * FROM accounts').all()).toHaveLength(0)
  expect(emailCode).toMatch(/^[0-9]{8}$/)
  expect((await post('/confirm', { ...body, code: emailCode })).status).toBe(200)
  expect((await post('/confirm', { ...body, code: emailCode })).status).toBe(400)
})

it('rolls back a second signup if another tab links the same Google identity first', async () => {
  const first = await interactive()
  const second = await interactive({ email: 'updated@gmail.com' })
  const create = (ticket: string) => post('/confirm', { next: 'create', ticket, nickname: 'Mesa' })
  expect((await create(first.ticket)).status).toBe(200)
  expect((await create(second.ticket)).status).toBe(409)
  expect(db.prepare('SELECT email FROM accounts').all()).toEqual([{ email: googleUser }])
  for (const table of ['account_sessions', 'provider_links', 'profiles'])
    expect(db.prepare('SELECT COUNT(*) n FROM ' + table).get()?.n).toBe(1)
})

it('links a signed-in alias and refuses a different Google subject for that mailbox', async () => {
  const { id, token } = account('Play.er+table@GoogleMail.com')
  expect((await post('/finish', await google(token), token)).status).toBe(200)
  const other = { sub: 'another-subject', email: 'p.layer+other@gmail.com' }
  expect((await post('/finish', await google(token, other), token)).status).toBe(409)
  const proof = await google(undefined, other)
  expect((await post('/finish', { ...proof, interactive: true })).status).toBe(409)
  expect(db.prepare('SELECT subject,account FROM provider_links').all()).toEqual([
    { subject: 'fixture-subject', account: id },
  ])
})

it('checks mailbox uniqueness again after Google signup confirmation', async () => {
  const { ticket } = await interactive()
  const original = account('p.layer+kingoil@googlemail.com')
  expect((await post('/confirm', { next: 'create', ticket, nickname: 'New' })).status).toBe(409)
  expect(db.prepare('SELECT id FROM accounts').all()).toEqual([{ id: original.id }])
  expect(db.prepare('SELECT * FROM provider_links').all()).toHaveLength(0)
})
