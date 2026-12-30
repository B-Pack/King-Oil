import { indexMailboxes, insertAccount, lookupMailbox, normalizeEmail } from './mailbox'
import { mountPresets } from './presets'
import { authenticated, bearer, digest, sessionLifetime } from './accountAuth'
import { mountSocial } from './social'
import { mountProviders } from './providers'
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import express, { type Response } from 'express'
import { z } from 'zod'
import { host, type Game } from '@king/engine'
import { soloSaveLimit, type Replay } from '@king/protocol'

const minute = 60_000
const pageSize = 12
const email = z.string().trim().max(254).email()
const password = z.string().min(12).max(128)
const code = z.string().regex(/^\d{8}$/)
const credentials = z.strictObject({ email, password })
const registration = credentials.extend({ code: code.optional() })
const recovery = z.strictObject({ email })
const reset = credentials.extend({ code })
const replayRequest = z.strictObject({ id: z.number().int().positive() })
const page = z.strictObject({ before: z.number().int().positive().optional() })

const invalid = (res: Response) => res.status(400).json({ error: 'Check the details and try again.' })
const limited = (res: Response) => res.status(429).json({ error: 'Too many attempts. Try again later.' })
const invalidCode = (res: Response) =>
  res.status(400).json({ error: 'Invalid or expired code. Check your email or request a new code.' })

// The async work runs outside SQLite transactions. Bound concurrent scrypt memory use.
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

type Purpose = 'register' | 'reset'
type MailPurpose = Purpose | 'google'
type Mail = { key: string; from: string }

async function deliver(mail: Mail, to: string, purpose: MailPurpose, code: string) {
  const action = purpose === 'reset' ? 'reset your King Oil password' : 'create your King Oil account'
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: 'Bearer ' + mail.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: mail.from,
      to: [to],
      subject: 'Your King Oil verification code',
      text: `Use ${code} to ${action}. This code expires in ${purpose === 'google' ? 5 : 15} minutes. Do not share it. If you did not request this, ignore this email.`,
    }),
  })
  await response.body?.cancel()
  if (!response.ok) throw new Error('Delivery failed.')
}

export class Accounts {
  private working = 0
  private limits = new Map<string, { hits: number; until: number }>()
  private challenges = new Map<string, { mac: Buffer; until: number; attempts: number }>()
  private codeKey = randomBytes(32)
  private nextSweep = 0

  constructor(private db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS account_sessions (
        digest TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
        expires INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS session_owner ON account_sessions(account);
      CREATE INDEX IF NOT EXISTS session_expiry ON account_sessions(expires);
      CREATE TABLE IF NOT EXISTS account_players (
        room TEXT NOT NULL, actor TEXT NOT NULL, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
        FOREIGN KEY (room, actor) REFERENCES credentials ON DELETE CASCADE, PRIMARY KEY (room, account)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS seat_owners (
        room TEXT NOT NULL, actor TEXT NOT NULL, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
        FOREIGN KEY (room, actor) REFERENCES credentials ON DELETE CASCADE, PRIMARY KEY (room, actor), UNIQUE (room,account)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS owner_rooms ON seat_owners(account);
      CREATE VIEW IF NOT EXISTS active_solo_saves AS
        SELECT o.room, o.actor, o.account FROM seat_owners o JOIN rooms r ON r.code=o.room
        WHERE json_extract(r.snapshot,'$.solo')=1 AND json_extract(r.snapshot,'$.phase')<>'finished';
      CREATE TABLE IF NOT EXISTS account_history (
        id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
        actor TEXT NOT NULL, result TEXT NOT NULL, UNIQUE (account, actor)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS player_history ON account_history(account, id DESC);
      CREATE TABLE IF NOT EXISTS replay_archive (
        id INTEGER PRIMARY KEY, body TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS history_replays (
        history INTEGER PRIMARY KEY REFERENCES account_history ON DELETE CASCADE,
        replay INTEGER NOT NULL REFERENCES replay_archive ON DELETE CASCADE
      ) STRICT;
      CREATE INDEX IF NOT EXISTS archive_links ON history_replays(replay);
      CREATE TRIGGER IF NOT EXISTS delete_unlinked_replay AFTER DELETE ON history_replays
      WHEN NOT EXISTS (SELECT 1 FROM history_replays WHERE replay=OLD.replay)
      BEGIN
        DELETE FROM replay_archive WHERE id=OLD.replay;
      END;
    `)
    indexMailboxes(db)
  }

  // Seat credentials were checked by access(). Signing out does not erase participation.
  link(token: string, code: string, seatId: string) {
    if (seatId === host || typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return
    // Prior history links alone never grant control. Ownership starts with an
    // authenticated seat on this release. Another login can still earn history.
    this.db
      .prepare(
        `
      INSERT INTO account_players (room, actor, account)
      SELECT c.room, c.actor, s.account FROM credentials c
        JOIN rooms r ON c.room = r.code JOIN account_sessions s ON s.digest = ?
      WHERE c.room = ? AND c.actor = ? AND s.expires > ? AND json_extract(r.snapshot, '$.phase') <> 'finished'
      ON CONFLICT (room, account) DO NOTHING
    `,
      )
      .run(digest(token), code, seatId, Date.now())
    this.db
      .prepare(
        `
      INSERT INTO seat_owners (room,actor,account)
      SELECT p.room,p.actor,p.account FROM account_players p
      JOIN account_sessions s ON s.account=p.account JOIN rooms r ON r.code=p.room
      WHERE s.digest=? AND s.expires>? AND p.room=? AND p.actor=?
        AND json_extract(r.snapshot, '$.phase') <> 'finished'
        AND (json_extract(r.snapshot,'$.solo') IS NOT 1 OR
             (SELECT COUNT(*) FROM active_solo_saves WHERE account=p.account) < ?)
      ON CONFLICT DO NOTHING`,
      )
      .run(digest(token), Date.now(), code, seatId, soloSaveLimit)
  }

  // Called inside the transaction that commits the final game. Human seat UUIDs
  // outlive reusable invitation codes, and summaries survive deletion of the room.
  record(game: Game, at: number) {
    const { report } = game
    if (game.phase !== 'finished' || !report || game.hold || game.passPlay) return
    if (!this.db.prepare('SELECT 1 FROM account_players WHERE room=? LIMIT 1').get(game.code)) return
    const save = this.db.prepare(`
      INSERT INTO account_history (account, actor, result)
      SELECT account, actor, ? FROM account_players WHERE room = ? AND actor = ?
      ON CONFLICT (account, actor) DO NOTHING RETURNING id
    `)
    const income = this.db.prepare(`
      SELECT coalesce(sum(amount),0) AS total FROM ledger
      WHERE room=? AND participant=? AND amount>0 AND category IN ('royalty','depletion','payment','trade')
    `)
    const linked: number[] = []
    const tracked = !!report.history[0]?.board
    const drills = report.history.flatMap((f) => f.drills ?? [])
    for (const seat of game.seats) {
      if (seat.bot) continue
      const standing = report.history.at(-1)?.players.find((p) => p.seatId === seat.id)
      const place = report.places?.[seat.id]
      const attempts = drills.filter((s) => s.seatId === seat.id)
      const summary = {
        ...(tracked && {
          attempts: attempts.length,
          discoveries: attempts.filter((s) => s.outcome !== 'dry').length,
          income: income.get(game.code, seat.id)!.total,
        }),
        at,
        name: seat.name,
        company: seat.company,
        place,
        players: game.seats.length,
        tied: report.teams
          ? report.teams.filter((t) => t.place === place).length > 1
          : !!place && Object.values(report.places ?? {}).filter((n) => n === place).length > 1,
        turns: game.turn,
        solo: !!game.solo,
        drilling: game.drilling ?? 'hard',
        reason: report.reason,
        score: standing && !standing.eliminated ? standing.cash + standing.assets + standing.unpaid : null,
      }
      for (const row of save.all(JSON.stringify(summary), game.code, seat.id)) linked.push(Number(row.id))
    }
    // One immutable, read-only archive per completed game. No room code, login
    // identifiers, socket credentials, private negotiations or future cards.
    if (tracked && linked.length) {
      const replay: Replay = {
        plotCount: game.plotCount,
        terrain: game.terrain,
        seats: game.seats.map(({ id, name, colour }) => ({ id, name, colour })),
        history: report.history.map(({ event, turn, bank, board, players }) => ({
          event,
          turn,
          bank,
          board,
          players: players.map(({ seatId, cash, eliminated }) => ({ seatId, cash, eliminated })),
        })),
      }
      const archive = this.db
        .prepare('INSERT INTO replay_archive(body) VALUES (?)')
        .run(JSON.stringify(replay)).lastInsertRowid
      const link = this.db.prepare('INSERT INTO history_replays(history,replay) VALUES (?,?)')
      for (const id of linked) link.run(id, archive)
    }
  }

  private allow(key: string, max: number, interval = 15 * minute) {
    const now = Date.now()
    if (now >= this.nextSweep) {
      this.nextSweep = now + minute
      for (const [id, entry] of this.limits) if (entry.until <= now) this.limits.delete(id)
      for (const [id, entry] of this.challenges) if (entry.until <= now) this.challenges.delete(id)
      this.db.prepare('DELETE FROM account_sessions WHERE expires <= ?').run(now)
    }
    let entry = this.limits.get(key)
    if (!entry || entry.until <= now) {
      if (this.limits.size >= 10_000) return false
      entry = { hits: 0, until: now + interval }
      this.limits.set(key, entry)
    }
    return ++entry.hits <= max
  }

  private mac(key: string, value: string) {
    return createHmac('sha256', this.codeKey).update(key).update(value).digest()
  }

  private challenge(
    res: Response,
    mail: Mail | undefined,
    address: string,
    purpose: MailPurpose,
    payload: object = { verify: true },
  ) {
    if (!mail)
      return res.status(503).json({ error: 'Email delivery is off on this server. Contact the host.' })
    if (!this.allow(purpose + ':' + digest(normalizeEmail(address)), 3)) return limited(res)
    const match = lookupMailbox(this.db, address, purpose === 'reset')
    // Same response and rate accounting for every address. Delivery is never on
    // the HTTP response path. Never log provider bodies, addresses or codes.
    res.status(202).json(payload)
    if (match === 'ambiguous' || !!match !== (purpose === 'reset')) return
    // Send recovery mail only to the original address. Bind the code to
    // that spelling so legacy accounts sharing a key stay independent.
    const recipient = match ? String(match.email) : address
    const key = purpose + ':' + digest(purpose === 'reset' ? recipient : normalizeEmail(recipient))
    const value = randomInt(100_000_000).toString().padStart(8, '0')
    const entry = {
      mac: this.mac(key, value),
      until: Date.now() + (purpose === 'google' ? 5 : 15) * minute,
      attempts: 5,
    }
    this.challenges.set(key, entry)
    void deliver(mail, recipient, purpose, value).catch(() => {
      if (this.challenges.get(key) === entry) this.challenges.delete(key)
      console.error('Account email delivery failed. Check the server mail settings.')
    })
  }

  private consume(address: string, purpose: MailPurpose, value: string) {
    const key = purpose + ':' + digest(purpose === 'reset' ? address : normalizeEmail(address))
    const entry = this.challenges.get(key)
    if (!entry || entry.until <= Date.now()) return false
    const ok = timingSafeEqual(entry.mac, this.mac(key, value))
    if (ok || --entry.attempts <= 0) this.challenges.delete(key)
    return ok
  }

  private async authenticate(
    res: Response,
    purpose: Purpose | 'login',
    address: string,
    password: string,
    verification?: string,
    google?: { subject: string; expires: number },
  ) {
    // A busy server should not use up a valid email code.
    if (this.working >= 3) return limited(res)
    const match = purpose === 'register' ? undefined : lookupMailbox(this.db, address, !google)
    if (purpose === 'reset' && (!match || match === 'ambiguous')) return invalidCode(res)
    // Resolve once to the stored address before checking the credential.
    // The transaction below continues to target a single exact account.
    if (match && match !== 'ambiguous') address = String(match.email)
    if (verification && purpose !== 'login' && !this.consume(address, purpose, verification))
      return invalidCode(res)
    if (!this.allow(purpose + '-password:' + digest(normalizeEmail(address)), 8)) return limited(res)
    const row =
      match && match !== 'ambiguous'
        ? this.db.prepare('SELECT salt, password_hash FROM accounts WHERE id = ?').get(match.id)
        : undefined
    const login = purpose === 'login'
    const salt = login && row ? String(row.salt) : randomBytes(16).toString('hex')
    let hash: Buffer
    this.working++
    try {
      hash = await derive(password, salt)
    } finally {
      this.working--
    }
    const encoded = hash.toString('hex')
    if (login) {
      // Unknown addresses also pay the full scrypt cost.
      const expected = row ? Buffer.from(String(row.password_hash), 'hex') : Buffer.alloc(hash.length)
      if (!timingSafeEqual(hash, expected) || !row)
        return res.status(401).json({ error: 'Incorrect email or password.' })
    }
    const token = randomBytes(32).toString('base64url')
    const expires = Date.now() + sessionLifetime
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (purpose === 'reset') {
        this.db
          .prepare('UPDATE accounts SET salt = ?, password_hash = ? WHERE email = ?')
          .run(salt, encoded, address)
        this.db
          .prepare('DELETE FROM account_sessions WHERE account = (SELECT id FROM accounts WHERE email = ?)')
          .run(address)
        this.challenges.delete('reset:' + digest(address))
      } else {
        if (!login) {
          const created = insertAccount(this.db, address, salt, encoded)
          if (!created.changes) {
            this.db.exec('ROLLBACK')
            return invalid(res)
          }
        }
        // Recheck the hash after awaiting scrypt. A simultaneous password reset
        // must invalidate this sign-in even if verification began beforehand.
        const session = this.db
          .prepare(
            `
          INSERT INTO account_sessions(digest, account, expires)
          SELECT ?, id, ? FROM accounts WHERE email = ? AND password_hash = ?
        `,
          )
          .run(digest(token), expires, address, encoded)
        if (!session.changes) {
          this.db.exec('ROLLBACK')
          return res.status(401).json({ error: 'Sign in again with your current password.' })
        }
        if (
          google &&
          (google.expires <= Date.now() ||
            !this.db
              .prepare(
                "INSERT OR IGNORE INTO provider_links(provider,subject,account) SELECT 'google',?,id FROM accounts WHERE email=? AND salt<>''",
              )
              .run(google.subject, address).changes)
        ) {
          this.db.exec('ROLLBACK')
          return res
            .status(409)
            .json({ error: 'Google could not be linked. Check Connections or start again.' })
        }
      }
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return res.json(purpose === 'reset' ? { ok: true } : { token, expires })
  }

  mount(app: express.Express, origins: string[], production: boolean) {
    const key = process.env.RESEND_API_KEY?.trim()
    const from = process.env.ACCOUNT_EMAIL_FROM?.trim()
    const mail = key && from ? { key, from } : undefined
    const router = express.Router()
    router.use((req, res, next) => {
      res.set('Cache-Control', 'no-store').vary('Origin')
      const origin = req.get('Origin')
      const host = req.get('Host')
      const local = !production && (!origin || origin === 'http://' + host || origin === 'https://' + host)
      if (!local && (!origin || !origins.includes(origin))) return res.sendStatus(403)
      if (origin) res.set('Access-Control-Allow-Origin', origin)
      if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Methods', 'POST')
        res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        return res.sendStatus(204)
      }
      if (req.method !== 'POST' || !req.is('application/json') || req.url.includes('?')) return invalid(res)
      // All browsers can share a tunnel peer. Charge authenticated game and social
      // traffic to the account while keeping the login budget independent.
      const member = [
        '/presets',
        '/profile',
        '/friends',
        '/scores',
        '/pulse',
        '/history',
        '/games',
        '/replay',
      ].includes(req.path)
        ? authenticated(this.db, req)
        : undefined
      const bucket = member ? 'account:' + member : 'ip:' + req.socket.remoteAddress
      if (!this.allow(bucket, 60, minute)) return limited(res)
      next()
    })
    mountPresets(router, this.db)
    router.use(express.json({ limit: '2kb', inflate: false }))
    mountSocial(router, this.db)
    mountProviders(router, this.db, app, origins, production, {
      send: (res, address, payload) => this.challenge(res, mail, address, 'google', payload),
      verify: (address, code) => this.consume(address, 'google', code),
      link: (res, address, password, google) =>
        this.authenticate(res, 'login', address, password, undefined, google),
    })
    router.post('/games', (req, res) => {
      const id = authenticated(this.db, req)
      if (!id) return res.status(401).json({ error: 'Sign in again to see your games.' })
      // Project single-seat labels only. Never return the private room aggregate.
      const games = this.db
        .prepare(
          `
        SELECT r.code AS code, r.touched AS touched, json_extract(seat.value,'$.name') AS name,
        json_extract(r.snapshot,'$.turn') AS turn, json_extract(r.snapshot,'$.solo') AS solo,
        CASE WHEN json_extract(r.snapshot,'$.solo') THEN p.actor END AS soloSeat,
        json_extract(r.snapshot,'$.paused') AS paused
        FROM seat_owners p JOIN rooms r ON p.room=r.code,
          json_each(r.snapshot,'$.seats') seat
        WHERE p.account=? AND p.actor=json_extract(seat.value,'$.id') AND (r.touched>=? OR json_extract(r.snapshot,'$.solo')=1)
          AND json_extract(r.snapshot,'$.phase') <> 'finished'
        ORDER BY solo DESC, r.touched DESC LIMIT 50`,
        )
        .all(id, Date.now() - sessionLifetime)
      return res.json({ games })
    })
    router.post('/register', (req, res) => {
      const input = registration.safeParse(req.body)
      if (!input.success) return invalid(res)
      const { email, password, code } = input.data
      if ((production || mail) && !code) return this.challenge(res, mail, email, 'register')
      return this.authenticate(res, 'register', email, password, code)
    })
    router.post('/login', (req, res) => {
      const input = credentials.safeParse(req.body)
      if (!input.success) return invalid(res)
      return this.authenticate(res, 'login', input.data.email, input.data.password)
    })
    router.post('/forgot', (req, res) => {
      const input = recovery.safeParse(req.body)
      if (!input.success) return invalid(res)
      return this.challenge(res, mail, input.data.email, 'reset')
    })
    router.post('/reset', (req, res) => {
      const input = reset.safeParse(req.body)
      if (!input.success) return invalid(res)
      const { email, code, password } = input.data
      return this.authenticate(res, 'reset', email, password, code)
    })
    router.post('/logout', (req, res) => {
      const token = bearer(req)
      if (token) this.db.prepare('DELETE FROM account_sessions WHERE digest = ?').run(digest(token))
      res.json({ ok: true })
    })
    router.post('/replay', (req, res) => {
      const account = authenticated(this.db, req)
      if (!account) return res.status(401).json({ error: 'Sign in again to see your replays.' })
      const request = replayRequest.safeParse(req.body)
      if (!request.success) return invalid(res)
      const saved = this.db
        .prepare(
          `
        SELECT a.body FROM account_history h JOIN history_replays l ON l.history=h.id
        JOIN replay_archive a ON a.id=l.replay WHERE h.account=? AND h.id=?
      `,
        )
        .get(account, request.data.id)
      if (!saved) return res.status(404).json({ error: 'Replay unavailable.' })
      res.type('application/json').send(saved.body)
    })
    router.post('/history', (req, res) => {
      const input = page.safeParse(req.body)
      if (!input.success) return invalid(res)
      const token = bearer(req)
      const player =
        token &&
        this.db
          .prepare(
            `
        SELECT a.id, a.email FROM accounts a JOIN account_sessions s ON s.account = a.id
        WHERE s.digest = ? AND s.expires > ?
      `,
          )
          .get(digest(token), Date.now())
      if (!player) return res.status(401).json({ error: 'Session expired. Sign in again.' })
      const rows = this.db
        .prepare(
          `
        SELECT h.id, h.result, l.history AS replay FROM account_history h
        LEFT JOIN history_replays l ON l.history=h.id
        WHERE h.account = ? AND h.id < ? ORDER BY h.id DESC LIMIT ?
      `,
        )
        .all(player.id, input.data.before ?? Number.MAX_SAFE_INTEGER, pageSize + 1)
      const next = rows.length > pageSize ? rows[pageSize - 1].id : undefined
      res.json({
        email: player.email,
        games: rows.slice(0, pageSize).map((r) => ({
          ...JSON.parse(String(r.result)),
          replay: r.replay ?? undefined,
        })),
        next,
      })
    })
    // Never delegate body parser errors (which may include the request body)
    // to Express's default logger or error page.
    router.use(((error, _req, res, _next) => {
      if (error.status >= 400 && error.status < 500) return invalid(res)
      res.status(503).json({ error: 'Account service unavailable. Try again later.' })
    }) as express.ErrorRequestHandler)
    app.use('/account', router)
  }
}
