import { createHash, randomBytes, randomInt } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Express, Request, Response, Router } from 'express'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
import { authenticated, createLogin } from './accountAuth'
import { insertAccount, lookupMailbox } from './mailbox'
import { ensureProfile } from './social'

const googleAuth = 'https://accounts.google.com/o/oauth2/v2/auth'
const steamAuth = 'https://steamcommunity.com/openid/login'
const identifier = 'http://specs.openid.net/auth/2.0/identifier_select'
const openId = 'http://specs.openid.net/auth/2.0'
const ttl = 5 * 60_000
const random = () => randomBytes(32).toString('base64url')
const digest = (s: string) => createHash('sha256').update(s).digest('base64url')
const binding = (req: Request) => digest(req.get('Authorization') ?? '')
const provider = z.enum(['google', 'steam'])
const selection = z.strictObject({ provider })
const ticket = z.string().regex(/^[\w-]{43}$/)
const confirmation = z.discriminatedUnion('next', [
  z.strictObject({
    next: z.literal('create'),
    ticket,
    nickname: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .regex(/^[^\p{Cc}\p{Cf}]*$/u),
    code: z
      .string()
      .regex(/^\d{8}$/)
      .optional(),
  }),
  z.strictObject({ next: z.literal('link'), ticket, password: z.string().min(12).max(128) }),
])
type GoogleFlow = {
  send: (res: Response, email: string, payload: object) => void
  verify: (email: string, code: string) => boolean
  link: (
    res: Response,
    email: string,
    password: string,
    google: { subject: string; expires: number },
  ) => Promise<Response>
}
const completion = z.strictObject({
  interactive: z.literal(true).optional(),
  challenge: z.string().regex(/^[\w-]{43}$/),
  proof: z.string().regex(/^\d{8}$/),
})
const consent = z.strictObject({ enabled: z.boolean() })
type Provider = z.infer<typeof provider>
type Identity = { subject: string; email?: string; authoritative?: boolean }
type Attempt = {
  provider: Provider
  origin: string
  callback: string
  expires: number
  account?: number
  binding: string
  challenge: string
  verifier: string
  nonce: string
  pending?: { subject: string; email: string; next: 'link' | 'create'; checkMail: boolean }
  verified?: { identity: Identity; proof: string; remaining: number }
}
type Config = { client: string; secret: string; keys: ReturnType<typeof createRemoteJWKSet> }
const reject = (res: Response) =>
  res.status(400).json({ error: 'Could not verify this request. Start again from King Oil.' })
const expired = (res: Response) => res.status(401).json({ error: 'Sign in again to manage linked accounts.' })
const conflict = (res: Response) =>
  res.status(409).json({
    error: 'Unable to link this identity. Sign in to the original account and check linked accounts.',
  })

function permitted(url: string, production: boolean) {
  try {
    const u = new URL(url)
    return (
      u.origin === url &&
      (u.protocol === 'https:' ||
        (!production && u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)))
    )
  } catch {
    return false
  }
}

function authorizationURL(attempt: Attempt, state: string, client: string) {
  if (attempt.provider === 'google') {
    const url = new URL(googleAuth)
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: client,
      redirect_uri: attempt.callback,
      scope: 'openid email',
      prompt: 'select_account',
      state,
      nonce: attempt.nonce,
      code_challenge_method: 'S256',
      code_challenge: digest(attempt.verifier),
    }).toString()
    return url.href
  }
  const url = new URL(steamAuth)
  url.search = new URLSearchParams({
    'openid.ns': openId,
    'openid.mode': 'checkid_setup',
    'openid.return_to': attempt.callback,
    'openid.realm': new URL(attempt.callback).origin + '/',
    'openid.claimed_id': identifier,
    'openid.identity': identifier,
  }).toString()
  return url.href
}

async function googleIdentity(
  attempt: Attempt,
  params: URLSearchParams,
  google: Config,
): Promise<Identity | undefined> {
  const code = params.get('code')
  if (!code || params.has('error')) return
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      code,
      grant_type: 'authorization_code',
      client_id: google.client,
      client_secret: google.secret,
      redirect_uri: attempt.callback,
      code_verifier: attempt.verifier,
    }),
  })
  if (!response.ok) return
  const token = z.object({ id_token: z.string() }).parse(await response.json())
  const { payload } = await jwtVerify(token.id_token, google.keys, {
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
    audience: google.client,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'iat', 'exp', 'nonce'],
    maxTokenAge: '5m',
    clockTolerance: 5,
  })
  const address = z.string().trim().max(254).email().safeParse(payload.email)
  if (
    !address.success ||
    payload.email_verified !== true ||
    payload.nonce !== attempt.nonce ||
    !payload.sub ||
    payload.sub.length > 255 ||
    (payload.azp !== undefined && payload.azp !== google.client)
  )
    return
  // Google cannot vouch for continuing ownership of an external mailbox.
  const authoritative =
    address.data.toLowerCase().endsWith('@gmail.com') || (typeof payload.hd === 'string' && !!payload.hd)
  return { subject: payload.sub, email: address.data, authoritative }
}

async function steamIdentity(attempt: Attempt, params: URLSearchParams): Promise<Identity | undefined> {
  const get = (key: string) => params.get('openid.' + key) ?? ''
  const id = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(get('claimed_id'))
  const signed = get('signed').split(',')
  const stamp = get('response_nonce').slice(0, 20)
  const time = Date.parse(stamp)
  if (
    !id ||
    get('identity') !== get('claimed_id') ||
    get('return_to') !== attempt.callback ||
    get('ns') !== openId ||
    get('op_endpoint') !== steamAuth ||
    get('mode') !== 'id_res' ||
    !get('sig') ||
    !Number.isFinite(time) ||
    Math.abs(time - Date.now()) > ttl ||
    !['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle'].every(
      (k) => get(k) && signed.includes(k),
    )
  )
    return
  // Always verify with the known provider, never a URL taken from the assertion.
  const body = new URLSearchParams()
  for (const [key, value] of params) if (key.startsWith('openid.')) body.set(key, value)
  body.set('openid.mode', 'check_authentication')
  const response = await fetch(steamAuth, {
    method: 'POST',
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if (response.ok && /^is_valid:true\r?$/m.test(await response.text())) return { subject: id[1] }
}

// The popup can deliver only a short-lived proof. The initiating tab must
// also hold the challenge and, for linking, the original account session.
function callbackPage(res: Response, origin?: string, proof?: string) {
  const nonce = random()
  res.set({
    'Content-Security-Policy':
      "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; style-src 'nonce-" +
      nonce +
      "'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  })
  // origin was checked against the allowlist and is a serialized URL origin.
  const body = proof
    ? '<p>Return to your game. If it asks for a code, enter the number below.</p><strong>' +
      proof +
      '</strong><p>Keep this number private. Enter it only in the King Oil tab where you started.</p>'
    : '<p>Verification did not finish. Close this window and try again from the game.</p>'
  const message = origin
    ? 'if(window.opener)window.opener.postMessage({type:"king-oil-proof",proof:' +
      JSON.stringify(proof ?? null) +
      '},' +
      JSON.stringify(origin) +
      ')'
    : ''
  res
    .status(proof ? 200 : 400)
    .type('html')
    .send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>King Oil</title><style nonce="${nonce}">body{background:#faf1d5;color:#133e32;text-align:center;font:17px/1.5 system-ui;max-width:24em;padding:2em 1em;margin:auto}strong{font-size:2em;letter-spacing:.1em}h1{font:900 2em Georgia}</style></head><body><h1>KING OIL</h1>${body}<script nonce="${nonce}">history.replaceState(null,"",location.pathname);${message}</script></body></html>`,
    )
}

function attach(db: DatabaseSync, attempt: Attempt, identity: Identity, res: Response) {
  const { subject, email } = identity
  const { account, provider } = attempt
  const link = db
    .prepare('SELECT account FROM provider_links WHERE provider=? AND subject=?')
    .get(provider, subject)
  if (account) {
    if (provider === 'google') {
      const match = email && lookupMailbox(db, email)
      if (match === 'ambiguous') return conflict(res)
      if (!match || match.id !== account)
        return res.status(409).json({ error: 'Use the Google address that matches your King Oil account.' })
    }
    const result = db
      .prepare('INSERT OR IGNORE INTO provider_links(provider,subject,account) VALUES(?,?,?)')
      .run(provider, subject, account)
    return result.changes ? res.json({ ok: true }) : conflict(res)
  }
  if (provider !== 'google' || !email) return reject(res)
  if (link) return res.json(createLogin(db, Number(link.account)))
  if (!identity.authoritative)
    return res
      .status(400)
      .json({ error: 'Create an email account first, then link Google after signing in.' })
  return createGoogle(db, res, email, subject)
}

function createGoogle(db: DatabaseSync, res: Response, email: string, subject: string, nickname?: string) {
  db.exec('BEGIN IMMEDIATE')
  try {
    // No password until the owner sets one via verified email recovery.
    // A full-length random placeholder keeps normal login comparisons safe.
    const row = insertAccount(db, email, '', randomBytes(64).toString('hex'))
    if (!row.changes) {
      db.exec('ROLLBACK')
      return res
        .status(409)
        .json({ error: 'This email already has an account. Sign in using your password, then link Google.' })
    }
    const id = Number(row.lastInsertRowid)
    if (
      !db
        .prepare("INSERT OR IGNORE INTO provider_links(provider,subject,account) VALUES('google',?,?)")
        .run(subject, id).changes
    ) {
      db.exec('ROLLBACK')
      return conflict(res)
    }
    if (nickname) {
      ensureProfile(db, id)
      db.prepare('UPDATE profiles SET custom=1,nickname=? WHERE account=?').run(nickname, id)
    }
    const session = createLogin(db, id)
    db.exec('COMMIT')
    return res.json(session)
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function mountProviders(
  router: Router,
  db: DatabaseSync,
  app: Express,
  origins: string[],
  production: boolean,
  flow: GoogleFlow,
) {
  const env = process.env
  const api = env.PUBLIC_API_URL?.trim().replace(/\/$/, '') ?? ''
  const google = {
    client: env.GOOGLE_CLIENT_ID?.trim() ?? '',
    secret: env.GOOGLE_CLIENT_SECRET?.trim() ?? '',
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), {
      timeoutDuration: 5000,
    }),
  }
  const steamKey = env.STEAM_WEB_API_KEY?.trim()
  const enabled = {
    google: permitted(api, production) && !!google.client && !!google.secret,
    steam: permitted(api, production) && env.STEAM_LINK_ENABLED === 'true',
  }
  const discovery = enabled.steam && !!steamKey
  const attempts = new Map<string, Attempt>()
  const stateMap = new Map<string, string>()
  const searches = new Map<number, number>()
  db.exec(`CREATE TABLE IF NOT EXISTS provider_links(
    provider TEXT NOT NULL,subject TEXT NOT NULL, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
    discoverable INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(provider,subject),UNIQUE(provider,account)
  ) STRICT;`)

  function allowed(req: Request) {
    const origin = req.get('Origin')
    return origin &&
      permitted(origin, production) &&
      (origins.includes(origin) || (!production && origin === api))
      ? origin
      : undefined
  }

  router.post('/providers', (req, res) => {
    const owner = authenticated(db, req)
    if (!owner && req.get('Authorization')) return expired(res)
    const rows = owner
      ? db.prepare('SELECT provider, discoverable FROM provider_links WHERE account=?').all(owner)
      : []
    const steam = rows.find((row) => row.provider === 'steam')
    const address = allowed(req)
    res.json({
      passPlay: true,
      expansion: true,
      playTogether: true,
      googleSignup: true,
      accountPresets: true,
      google: !!address && enabled.google,
      steam: !!address && enabled.steam,
      discovery: !!address && discovery,
      linkedGoogle: rows.some((row) => row.provider === 'google'),
      linkedSteam: !!steam,
      discoverable: !!steam?.discoverable,
      password: !!owner && !!db.prepare("SELECT 1 FROM accounts WHERE id=? AND salt<>''").get(owner),
    })
  })

  router.post('/providers/start', (req, res) => {
    const input = selection.safeParse(req.body)
    const origin = allowed(req)
    if (!input.success || !origin || !enabled[input.data.provider]) return reject(res)
    const account = authenticated(db, req)
    if (!account && (req.get('Authorization') || input.data.provider === 'steam')) return expired(res)
    for (const [key, a] of attempts) if (a.expires <= Date.now()) attempts.delete(key)
    for (const [key, c] of stateMap) if (!attempts.has(c)) stateMap.delete(key)
    if (attempts.size >= 512)
      return res.status(429).json({ error: 'Sign-in is busy. Please try again shortly.' })
    const state = random(),
      challenge = random()
    const provider = input.data.provider
    const callback =
      api + '/account/providers/' + provider + '/callback' + (provider === 'steam' ? '?state=' + state : '')
    const attempt = {
      provider,
      account,
      origin,
      callback,
      expires: Date.now() + ttl,
      binding: binding(req),
      challenge,
      verifier: random(),
      nonce: random(),
    }
    attempts.set(challenge, attempt)
    stateMap.set(state, challenge)
    res.json({ url: authorizationURL(attempt, state, google.client), challenge, api })
  })

  app.get('/account/providers/:provider/callback', async (req, res) => {
    const params = new URL(req.originalUrl, 'https://localhost').searchParams
    const state = params.get('state') ?? ''
    const attempt = attempts.get(stateMap.get(state) ?? '')
    if (
      !attempt ||
      req.params.provider !== attempt.provider ||
      attempt.expires <= Date.now() ||
      params.size !== new Set(params.keys()).size
    )
      return callbackPage(res)
    stateMap.delete(state)
    let identity: Identity | undefined
    try {
      identity =
        attempt.provider === 'google'
          ? await googleIdentity(attempt, params, google)
          : await steamIdentity(attempt, params)
    } catch {
      // Never return or log provider responses, authorization codes or claims.
    }
    if (!identity || attempt.expires <= Date.now()) {
      attempts.delete(attempt.challenge)
      return callbackPage(res, attempt.origin)
    }
    const proof = randomInt(100_000_000).toString().padStart(8, '0')
    attempt.verified = { identity, proof, remaining: 5 }
    callbackPage(res, attempt.origin, proof)
  })

  router.post('/providers/finish', (req, res) => {
    const data = completion.safeParse(req.body)
    if (!data.success) return reject(res)
    const attempt = attempts.get(data.data.challenge)
    if (
      !attempt?.verified ||
      attempt.expires <= Date.now() ||
      allowed(req) !== attempt.origin ||
      attempt.binding !== binding(req) ||
      authenticated(db, req) !== attempt.account
    )
      return reject(res)
    if (data.data.proof !== attempt.verified.proof) {
      if (--attempt.verified.remaining === 0) attempts.delete(attempt.challenge)
      return reject(res)
    }
    attempts.delete(attempt.challenge)
    const identity = attempt.verified.identity
    const { email, subject } = identity
    if (
      data.data.interactive &&
      !attempt.account &&
      attempt.provider === 'google' &&
      email &&
      !db.prepare("SELECT 1 FROM provider_links WHERE provider='google' AND subject=?").get(subject)
    ) {
      const existing = lookupMailbox(db, email)
      if (existing === 'ambiguous') return conflict(res)
      if (
        existing &&
        (!existing.salt ||
          db.prepare("SELECT 1 FROM provider_links WHERE provider='google' AND account=?").get(existing.id))
      )
        return conflict(res)
      const next = existing ? 'link' : 'create'
      const checkMail = !existing && !identity.authoritative
      const ticket = random()
      // Consume the popup proof before issuing a distinct one-use confirmation.
      attempt.verified = undefined
      attempt.pending = { email, subject, next, checkMail }
      attempts.set(ticket, attempt)
      const details = { ticket, next, email, checkMail }
      if (checkMail) return flow.send(res, email, details)
      return res.json(details)
    }
    return attach(db, attempt, identity, res)
  })

  router.post('/providers/confirm', (req, res) => {
    const data = confirmation.safeParse(req.body)
    if (!data.success || req.get('Authorization')) return reject(res)
    const input = data.data
    const attempt = attempts.get(input.ticket)
    if (
      !attempt?.pending ||
      attempt.pending.next !== input.next ||
      attempt.expires <= Date.now() ||
      attempt.origin !== allowed(req)
    )
      return reject(res)
    const { subject, email, checkMail } = attempt.pending
    if (input.next === 'create' && checkMail && (!input.code || !flow.verify(email, input.code)))
      return res
        .status(400)
        .json({ error: 'Invalid or expired email code. Check your inbox or start again.' })
    attempts.delete(input.ticket)
    if (input.next === 'link')
      return flow.link(res, email, input.password, { subject, expires: attempt.expires })
    return createGoogle(db, res, email, subject, input.nickname)
  })

  router.post('/providers/unlink', (req, res) => {
    const account = authenticated(db, req)
    if (!account) return expired(res)
    const input = selection.safeParse(req.body)
    if (!input.success) return reject(res)
    if (
      input.data.provider === 'google' &&
      !db.prepare("SELECT 1 FROM accounts WHERE id=? AND salt<>''").get(account)
    )
      return res.status(409).json({ error: 'Set a password through email recovery before unlinking Google.' })
    db.prepare('DELETE FROM provider_links WHERE account=? AND provider=?').run(account, input.data.provider)
    res.json({ ok: true })
  })

  router.post('/providers/discovery', (req, res) => {
    const owner = authenticated(db, req)
    if (!owner) return expired(res)
    const input = consent.safeParse(req.body)
    if (!input.success || (input.data.enabled && !discovery)) return reject(res)
    if (input.data.enabled) ensureProfile(db, owner)
    const update = db
      .prepare("UPDATE provider_links SET discoverable=? WHERE account=? AND provider='steam'")
      .run(Number(input.data.enabled), owner)
    if (!update.changes) return reject(res)
    res.json({ ok: true })
  })

  router.post('/providers/suggestions', async (req, res) => {
    const owner = authenticated(db, req)
    if (!owner) return expired(res)
    const match = db.prepare(
      "SELECT subject FROM provider_links WHERE account=? AND provider='steam' AND discoverable=1",
    )
    const steam = match.get(owner)
    if (!discovery || !steam || !steamKey) return reject(res)
    const now = Date.now()
    for (const [account, until] of searches) if (until <= now) searches.delete(account)
    if (searches.has(owner))
      return res.status(429).json({ error: 'Wait a minute before checking Steam again.' })
    searches.set(owner, now + 60_000)
    let ids: string[]
    try {
      const url = new URL('https://api.steampowered.com/ISteamUser/GetFriendList/v1/')
      url.searchParams.set('steamid', String(steam.subject))
      url.searchParams.set('relationship', 'friend')
      const response = await fetch(url, {
        headers: { 'x-webapi-key': steamKey },
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
      })
      if (!response.ok) throw new Error()
      const list = z
        .object({
          friendslist: z.object({
            friends: z
              .array(z.object({ steamid: z.string().regex(/^\d{17}$/), relationship: z.literal('friend') }))
              .max(10000),
          }),
        })
        .parse(await response.json())
      ids = list.friendslist.friends.map((f) => f.steamid)
    } catch {
      return res
        .status(503)
        .json({ error: 'Steam’s friend list is private or unavailable. You can still use friend codes.' })
    }
    if (authenticated(db, req) !== owner || match.get(owner)?.subject !== steam.subject) return reject(res)
    // Resolve only mutual opt-ins. Steam's raw list lives for this request only.
    const suggestions = db
      .prepare(
        `
      SELECT p.nickname, p.code FROM profiles p JOIN provider_links l ON l.account=p.account
      WHERE l.provider='steam' AND l.discoverable=1 AND p.account<>?
        AND l.subject IN (SELECT value FROM json_each(?))
        AND NOT EXISTS (SELECT 1 FROM blocks WHERE (owner=? AND target=p.account) OR (target=? AND owner=p.account))
        AND NOT EXISTS (SELECT 1 FROM friendships WHERE (sender=? AND target=p.account) OR (target=? AND sender=p.account))
      ORDER BY p.nickname COLLATE NOCASE LIMIT 50`,
      )
      .all(owner, JSON.stringify(ids), owner, owner, owner, owner)
    res.json({ suggestions })
  })
}
