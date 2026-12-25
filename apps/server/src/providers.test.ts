import { once } from 'node:events'
import { createHash } from 'node:crypto'
import type { Server } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeAll, afterEach, beforeEach, expect, it, vi } from 'vitest'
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
  const id = Number(
    db
      .prepare("INSERT INTO accounts(email,salt,password_hash) VALUES(?,'salt',?)")
      .run(email, '00'.repeat(64)).lastInsertRowid,
  )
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
