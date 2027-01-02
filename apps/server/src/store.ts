import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setSignal } from './signals'
import { Accounts } from './accounts'
import { accountFor, digest } from './accountAuth'
import { dice, drillFor, regionalSettings, resizeRegions, type Settings } from './regions'
import { mapRevision } from '@king/config'
import {
  apply,
  financialAwards,
  setOfferMute,
  host,
  openRoom,
  RuleError,
  upgrade,
  type Game,
  type Move,
  type Posting,
} from '@king/engine'
import {
  soloSaveLimit,
  type SoloSave,
  type Access,
  type RematchPass,
  type GameSetup,
  type Category,
  type Command,
  type LedgerRow,
} from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'

export interface Session {
  code: string
  actor: string
  watchCode?: string
}

export const viewer = 'viewer'
// One private credential for the device, never a bundle of player tokens.
export const sharedDevice = 'pass-play'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const invitation = (length: number) =>
  Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('')
const ttl = 7 * 24 * 60 * 60 * 1000
// The same retention predicate protects sweep, resume and direct loads.
const retained = '(touched >= ? OR EXISTS (SELECT 1 FROM active_solo_saves WHERE room=rooms.code))'

export function nextDeadline(game: Game) {
  if (game.paused || game.phase === 'finished' || game.phase === 'lobby') return
  if (game.phase === 'auction' && !game.hold)
    return game.passPlay?.locked ? undefined : game.auction?.deadline
  if (game.offer?.replyBy !== undefined) return game.offer.replyBy
  const turn = game.planUntil ?? (game.idlePausedAt === undefined ? game.idleDeadline : undefined)
  if (turn === undefined) return game.drillDueAt
  return game.drillDueAt === undefined ? turn : Math.min(turn, game.drillDueAt)
}

function context(
  at: number,
  connected: ReadonlySet<string>,
  settings: Settings,
  game?: Pick<Game, 'drilling' | 'revision'>,
) {
  return {
    at,
    connected,
    newSeatId: randomUUID,
    random: dice(settings, 'action-' + (game?.revision ?? 0)),
    drill: drillFor(settings, game?.drilling),
  }
}

// Keep the event log independent of the replaceable snapshot. The event rows also
// serve as receipts for replay. The stored revision is the original success ack.
export class Store {
  private db: DatabaseSync
  readonly accounts: Accounts

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS seed_namespace (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL) STRICT;
      INSERT OR IGNORE INTO seed_namespace VALUES(1,hex(randomblob(32)));
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY, snapshot TEXT NOT NULL, settings TEXT NOT NULL,
        simulation TEXT NOT NULL, map_revision TEXT NOT NULL, touched INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS rematches (
        source TEXT PRIMARY KEY REFERENCES rooms ON DELETE CASCADE,
        destination TEXT UNIQUE NOT NULL REFERENCES rooms ON DELETE CASCADE,
        nonce TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS return_seats (
        source TEXT NOT NULL REFERENCES rematches ON DELETE CASCADE,
        previous TEXT NOT NULL, actor TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(source,previous)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS private_tables (
        room TEXT PRIMARY KEY REFERENCES rooms ON DELETE CASCADE,
        creator INTEGER REFERENCES accounts ON DELETE SET NULL, joined INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE TABLE IF NOT EXISTS credentials (
        room TEXT NOT NULL REFERENCES rooms ON DELETE CASCADE,
        actor TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (room, actor)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS rematch_passes (
        digest TEXT PRIMARY KEY, source TEXT NOT NULL, previous TEXT NOT NULL,
        original TEXT NOT NULL, expires INTEGER NOT NULL,
        FOREIGN KEY(source,previous) REFERENCES credentials(room,actor) ON DELETE CASCADE
      ) STRICT;
      CREATE INDEX IF NOT EXISTS pass_expiry ON rematch_passes(expires);
      CREATE TABLE IF NOT EXISTS watch_codes (
        room TEXT PRIMARY KEY REFERENCES rooms ON DELETE CASCADE, code TEXT NOT NULL UNIQUE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS events (
        room TEXT NOT NULL REFERENCES rooms ON DELETE CASCADE,
        revision INTEGER NOT NULL, turn INTEGER NOT NULL, actor TEXT NOT NULL,
        action_id TEXT NOT NULL, action TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (room, revision), UNIQUE (room, actor, action_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ledger (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        room TEXT NOT NULL, revision INTEGER NOT NULL, category TEXT NOT NULL,
        participant TEXT NOT NULL, counterparty TEXT, plot INTEGER, amount INTEGER NOT NULL,
        balance INTEGER NOT NULL CHECK(balance >= 0),
        from_plot INTEGER, line_count INTEGER, rate INTEGER, wells INTEGER, posting_turn INTEGER,
        FOREIGN KEY(room, revision) REFERENCES events ON DELETE CASCADE
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ledger_history ON ledger(room, participant, sequence DESC);
      CREATE INDEX IF NOT EXISTS ledger_event ON ledger(room, revision);
    `)
    // Existing saves predate pipelines. Keep their ordered receipts and balances intact.
    const columns = this.db.prepare('PRAGMA table_info(ledger)').all()
    for (const field of ['from_plot', 'line_count', 'rate', 'wells', 'posting_turn']) {
      if (!columns.some((column) => column.name === field))
        this.db.exec('ALTER TABLE ledger ADD COLUMN ' + field + ' INTEGER')
    }
    this.accounts = new Accounts(this.db)
    this.expire()
  }

  close() {
    this.db.close()
  }

  signal({ code, actor }: Session, round: unknown, intent: unknown) {
    return this.transaction(() => {
      const game = this.read(code)
      setSignal(game, actor, round, intent)
      this.db
        .prepare("UPDATE rooms SET snapshot=json_set(snapshot, '$.teamSignals', json(?)) WHERE code=?")
        .run(JSON.stringify(game.teamSignals), code)
      return game
    })
  }

  muteOffers({ code, actor }: Session, muted: boolean) {
    return this.transaction(() => {
      const game = this.read(code)
      setOfferMute(game, actor, muted)
      // Update only the preference. Preserve deadlines, revision and command IDs.
      this.db
        .prepare("UPDATE rooms SET snapshot=json_set(snapshot, '$.mutedOffers', json(?)) WHERE code=?")
        .run(JSON.stringify(game.mutedOffers), code)
      return game
    })
  }

  endSolo(code: string, actor: string, fromAccount?: { login: unknown }) {
    return this.transaction(() => {
      if (fromAccount) {
        const account = accountFor(this.db, fromAccount.login)
        if (
          !account ||
          !this.db
            .prepare('SELECT 1 FROM active_solo_saves WHERE room=? AND actor=? AND account=?')
            .get(code, actor, account)
        )
          throw new RuleError('This solo save is unavailable. Check your sign-in.')
      }
      const { game } = this.load(code)
      if (
        !game.solo ||
        game.passPlay ||
        game.report ||
        game.phase === 'finished' ||
        !game.seats.some((seat) => seat.id === actor && !seat.bot)
      )
        throw new RuleError('Only the solo player can end an unfinished solo game.')
      this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code)
      return game.revision
    })
  }

  expire() {
    this.db.prepare('DELETE FROM rematch_passes WHERE expires<=?').run(Date.now())
    return this.db
      .prepare('DELETE FROM rooms WHERE NOT ' + retained + ' RETURNING code')
      .all(Date.now() - ttl)
      .map((row) => String(row.code))
  }

  touch(code: string) {
    this.db.prepare('UPDATE rooms SET touched = ? WHERE code = ?').run(Date.now(), code)
  }

  // No awaits inside a mutation. BEGIN IMMEDIATE also protects the read/check
  // before a write. Validation or even a late journal error rolls everything back.
  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private load(code: string) {
    const row = this.db
      .prepare('SELECT * FROM rooms WHERE code = ? AND ' + retained)
      .get(code, Date.now() - ttl)
    if (!row) throw new RuleError('Room not found or expired.')
    if (row.simulation !== discs.version || row.map_revision !== String(mapRevision))
      throw new RuleError('This save needs its original board version.')
    return {
      game: upgrade(JSON.parse(String(row.snapshot)) as Game),
      settings: JSON.parse(String(row.settings)) as Settings,
    }
  }

  computerRandom(code: string, revision: number) {
    return dice(this.load(code).settings, 'strategy-' + revision)
  }

  read(code: string) {
    return this.load(code).game
  }

  ledger(code: string, actor: string): LedgerRow[] {
    // Neither a shared display nor a spectator gets a private ledger.
    if (actor === host || actor === viewer) return []
    return this.db
      .prepare(
        `SELECT l.sequence, COALESCE(l.posting_turn,e.turn) AS turn, l.revision, l.category, l.counterparty, l.plot,
                       l.from_plot, l.line_count, l.rate, l.wells, l.amount, l.balance
                FROM ledger AS l JOIN events AS e USING (room, revision)
                WHERE l.room = ? AND l.participant = ? ORDER BY l.sequence DESC`,
      )
      .all(code, actor)
      .map((row) => ({
        sequence: Number(row.sequence),
        turn: Number(row.turn),
        revision: Number(row.revision),
        category: row.category as Category,
        counterparty: row.counterparty as string | null,
        plot: row.plot as number | null,
        fromPlot: row.from_plot === null ? undefined : Number(row.from_plot),
        count: row.line_count === null ? undefined : Number(row.line_count),
        rate: row.rate === null ? undefined : Number(row.rate),
        wells: row.wells === null ? undefined : Number(row.wells),
        amount: Number(row.amount),
        balance: Number(row.balance),
      }))
  }

  timedRooms() {
    return this.db
      .prepare(
        `SELECT code FROM rooms WHERE simulation = ? AND map_revision = ?
                AND (json_extract(snapshot, '$.phase') = 'auction' OR json_extract(snapshot, '$.offer.replyBy') IS NOT NULL OR json_extract(snapshot, '$.planUntil') IS NOT NULL OR json_extract(snapshot, '$.drillDueAt') IS NOT NULL OR json_extract(snapshot, '$.idleDeadline') IS NOT NULL)`,
      )
      .all(discs.version, String(mapRevision))
      .map((row) => String(row.code))
  }

  // The timer is a wakeup only. Read the current lot again under the write lock
  // so a pause, an extension, or a previously committed win cannot settle twice.
  settleDeadline(code: string, connected: ReadonlySet<string>) {
    return this.transaction(() => {
      const { game, settings } = this.load(code)
      const at = Date.now()
      const deadline = nextDeadline(game)
      if (deadline === undefined || at < deadline) return { game, settled: false }
      const action =
        game.drillDueAt === deadline
          ? ({ type: 'settleDrill' } as const)
          : game.auction && !game.hold
            ? ({ type: 'expire' } as const)
            : ({ type: 'timeout' } as const)
      const result = apply(game, 'system', action, context(at, connected, settings, game))
      this.record(
        result.game,
        result.entries,
        'system',
        action.type + '-' + game.revision,
        JSON.stringify(action),
        at,
      )
      return { game: result.game, settled: true }
    })
  }

  private record(game: Game, entries: Posting[], actor: string, id: string, action: string, at: number) {
    this.db
      .prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)')
      .run(game.code, game.revision, game.turn, actor, id, action, at)
    const post = this.db.prepare(`INSERT INTO ledger
      (room, revision, category, participant, counterparty, plot, amount, balance,
       from_plot, line_count, rate, wells,posting_turn)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    for (const e of entries)
      post.run(
        game.code,
        game.revision,
        e.category,
        e.participant,
        e.counterparty,
        e.plot,
        e.amount,
        e.balance,
        e.fromPlot ?? null,
        e.count ?? null,
        e.rate ?? null,
        e.wells ?? null,
        e.turn ?? null,
      )
    if (game.report) game.report.awards = financialAwards(game, (seat) => this.ledger(game.code, seat))
    this.db
      .prepare('UPDATE rooms SET snapshot = ?, touched = ? WHERE code = ?')
      .run(JSON.stringify(game), at, game.code)
    if (game.phase === 'finished') this.accounts.record(game, at)
  }

  canResume({ code, token }: Extract<Access, { type: 'resume' }>) {
    return !!this.db
      .prepare(
        `SELECT 1 FROM credentials JOIN rooms ON room=code
      WHERE code=? AND digest=? AND ${retained} AND json_extract(snapshot,'$.phase')<>'finished'`,
      )
      .get(code, digest(token), Date.now() - ttl)
  }

  // Allocate on first host access, including when resuming an older save.
  // Watch invitations never grant a player seat or appear in game events.
  private watchCode(room: string) {
    const saved = this.db.prepare('SELECT code FROM watch_codes WHERE room = ?').get(room)
    if (saved) return String(saved.code)
    let code: string
    do {
      code = invitation(8)
    } while (this.db.prepare('SELECT 1 FROM watch_codes WHERE code = ?').get(code))
    this.db.prepare('INSERT INTO watch_codes (room, code) VALUES (?, ?)').run(room, code)
    return code
  }

  // Only the account bound to this seat can rotate its capability. The old
  // digest becomes invalid in the same transaction that checks the session.
  private recover(code: string, login: unknown) {
    const unavailable = new RuleError('No active player seat for this account. Check your sign-in.')
    if (typeof login !== 'string' || !/^[\w-]{43}$/.test(login)) throw unavailable
    const row = this.db
      .prepare(
        `
      SELECT o.actor FROM seat_owners o
        JOIN account_sessions s ON s.account = o.account
      WHERE o.room = ? AND s.digest = ? AND s.expires > ?
    `,
      )
      .get(code, digest(login), Date.now())
    if (!row) throw unavailable
    const actor = String(row.actor)
    const game = this.read(code)
    if (game.phase === 'finished' || !game.seats.some((s) => s.id === actor && !s.bot)) throw unavailable
    const token = randomBytes(32).toString('base64url')
    const updated = this.db
      .prepare('UPDATE credentials SET digest = ? WHERE room = ? AND actor = ?')
      .run(digest(token), code, actor)
    if (!updated.changes) throw unavailable
    this.touch(code)
    return { game, actor, token }
  }

  // Reserve account capacity inside the same write transaction as the new
  // game. A rejected fourth start must not leave an orphan or a rematch link.
  private bindSolo(game: Game, actor: string, login: unknown, creating: boolean): SoloSave | undefined {
    if (!game.solo || game.phase === 'finished' || !login) return
    const account = accountFor(this.db, login)
    if (!account || typeof login !== 'string') {
      if (creating) throw new RuleError('Sign in again to start a saved solo game.')
      return 'unlinked'
    }
    this.accounts.link(login, game.code, actor)
    const owner = this.db
      .prepare('SELECT account FROM seat_owners WHERE room=? AND actor=?')
      .get(game.code, actor)
    if (owner) return owner.account === account ? 'saved' : 'unlinked'
    if (creating)
      throw new RuleError(
        'All ' + soloSaveLimit + ' solo saves are in use. Finish or close a game in Account & history first.',
      )
    // Signing in partway through guest play must not strand the controller.
    return 'full'
  }

  access(
    request: Access,
    login?: unknown,
  ): { game: Game; actor: string; token?: string; watchCode?: string; soloSave?: SoloSave } {
    if (request.type === 'watch') {
      const row = this.db.prepare('SELECT room FROM watch_codes WHERE code = ?').get(request.code)
      if (!row) throw new RuleError('Watch code not found or expired.')
      const game = this.read(String(row.room))
      if (game.solo) throw new RuleError('Solo games are private.')
      return { game, actor: viewer, watchCode: request.code, token: undefined }
    }
    return this.transaction(() => {
      if (request.type === 'rematch' || request.type === 'recover') {
        const result = request.type === 'rematch' ? this.rematch(request) : this.recover(request.code, login)
        return {
          ...result,
          soloSave: this.bindSolo(result.game, result.actor, login, request.type === 'rematch'),
        }
      }
      if (request.type === 'resume') {
        const { code, token } = request
        const row = this.db
          .prepare('SELECT actor FROM credentials WHERE room = ? AND digest = ?')
          .get(code, digest(token))
        if (!row) throw new RuleError('Session not found. Check your room code.')
        const game = this.read(code)
        this.touch(code)
        const actor = String(row.actor)
        return {
          game,
          actor,
          token,
          soloSave: this.bindSolo(game, actor, login, false),
          watchCode: actor === host && !game.solo ? this.watchCode(code) : undefined,
        }
      }

      const at = Date.now()
      const actor =
        request.type === 'create' ? host : request.type === 'passPlay' ? sharedDevice : randomUUID()
      // A solo table has no host credential. Record the same seats, payments,
      // readiness and first draw as a hosted table, all in this one transaction.
      let game: Game
      const commit = (
        who: string,
        action: Move | Extract<Access, { type: 'create' | 'join' | 'solo' | 'passPlay' }>,
        result: { game: Game; entries: Posting[] },
      ) => {
        this.record(result.game, result.entries, who, randomUUID(), JSON.stringify(action), at)
        return result.game
      }
      if (request.type === 'join') {
        const loaded = this.load(request.code)
        if (loaded.game.rematchLobby)
          throw new RuleError('Use Play again or Join rematch on your original device to take your seat.')
        if (loaded.game.inviteOnly) {
          const account = accountFor(this.db, login)
          if (
            !account ||
            !(
              this.db
                .prepare('UPDATE private_tables SET joined=1 WHERE room=? AND creator=? AND joined=0')
                .run(request.code, account).changes ||
              this.db
                .prepare(
                  'DELETE FROM invitations WHERE room=? AND target=? AND expires>? AND id IN (SELECT invitation FROM admissions)',
                )
                .run(request.code, account, at).changes
            )
          )
            throw new RuleError('Invite only. Sign in and open your invitation in Friends.')
        }
        game = commit(
          actor,
          request,
          apply(loaded.game, actor, request, context(at, new Set(), loaded.settings)),
        )
      } else {
        const { opening, settings } = this.allocate(request.publicCash, request.setup)
        game = opening.game
        const code = game.code
        if (request.type === 'solo') {
          game.solo = true
          game.drilling = request.drilling ?? 'hard'
          game.botSpeed = request.speed ?? 'normal'
        }
        this.db
          .prepare('INSERT INTO rooms VALUES (?,?,?,?,?,?)')
          .run(code, JSON.stringify(game), JSON.stringify(settings), discs.version, String(mapRevision), at)
        if (request.type === 'create' && request.inviteOnly) {
          const account = accountFor(this.db, login)
          if (!account) throw new RuleError('Sign in to host an invite-only game.')
          game.inviteOnly = true
          this.db.prepare('INSERT INTO private_tables(room,creator) VALUES(?,?)').run(code, account)
        }
        commit(host, { ...request, setup: undefined }, opening)
        if (request.type === 'passPlay') {
          const seats = request.players.map(() => randomUUID())
          const ctx = context(at, new Set(seats), settings)
          game.drilling = request.drilling
          for (const [index, player] of request.players.entries()) {
            const id = seats[index]
            const join = { ...player, type: 'join' } as const
            const ready = { type: 'ready', ready: true } as const
            game = commit(id, join, apply(game, id, join, ctx))
            game = commit(id, ready, apply(game, id, ready, ctx))
          }
          game.passPlay = { seat: seats[0], locked: false }
          const start = { type: 'start' } as const
          game = commit(seats[0], start, apply(game, seats[0], start, ctx))
        }
        if (request.type === 'solo') {
          const ctx = context(at, new Set([actor]), settings)
          const step = (who: string, action: Move) => {
            game = commit(who, action, apply(game, who, action, ctx))
          }
          const { name, colour, company, bots, mark } = request
          step(actor, { type: 'join', name, colour, company, mark })
          step(actor, { type: 'ready', ready: true })
          for (const [index, difficulty] of bots.entries())
            step(host, { type: 'addBot', difficulty, personality: request.personalities?.[index] })
          step(actor, { type: 'start' })
        }
      }
      const token = randomBytes(32).toString('base64url')
      this.db.prepare('INSERT INTO credentials VALUES (?,?,?)').run(game.code, actor, digest(token))
      return {
        game,
        actor,
        token,
        soloSave: this.bindSolo(game, actor, login, true),
        watchCode: actor === host ? this.watchCode(game.code) : undefined,
      }
    })
  }

  private allocate(publicCash: boolean, setup?: GameSetup) {
    let code: string
    do {
      code = invitation(6)
    } while (this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code))
    const opening = openRoom(code, publicCash, setup?.config)
    const settings = this.newRegions(opening.game.plotCount ?? 18, setup?.seed)
    const game = opening.game
    // Public geometry has its own stream, independent of hidden geology.
    if (game.config && game.config.preset !== 'classic')
      game.lobbyTerrain = dice(settings, 'terrain')(0x40000000)

    return { opening, settings }
  }

  rematchOpen(code: string) {
    return !!this.db
      .prepare(
        "SELECT 1 FROM rematches m JOIN rooms r ON m.destination=r.code WHERE m.source=? AND json_extract(r.snapshot,'$.phase')='lobby'",
      )
      .get(code)
  }

  // Only issued to authenticated controllers at a shared table. A pass
  // cannot resume the finished room or authorize any other seat operation.
  issueRematchPass(game: Game, actor: string): RematchPass | null {
    if (game.phase !== 'finished' || !game.report || game.solo || game.passPlay || actor === viewer)
      return null
    const token = randomBytes(32).toString('base64url')
    const result = this.db
      .prepare(
        'INSERT INTO rematch_passes SELECT ?,room,actor,digest,? FROM credentials WHERE room=? AND actor=?',
      )
      .run(digest(token), Date.now() + 15 * 60_000, game.code, actor)
    return result.changes ? { type: 'rematch', code: game.code, token } : null
  }

  private pass({ code, token }: RematchPass) {
    return this.db
      .prepare(
        `SELECT previous,expires FROM rematch_passes p JOIN credentials c
        ON c.room=p.source AND c.actor=p.previous AND c.digest=p.original
        WHERE p.digest=? AND source=? AND expires>?`,
      )
      .get(digest(token), code, Date.now())
  }

  private destination(source: string) {
    const row = this.db.prepare('SELECT destination,nonce FROM rematches WHERE source=?').get(source)
    return row && { destination: String(row.destination), nonce: String(row.nonce) }
  }

  // Checking the home screen must never create a lobby, claim a seat or
  // extend a deadline. Recheck inside the transaction on the actual tap.
  rematchStatus(request: RematchPass) {
    const pass = this.pass(request)
    if (!pass) return null
    const prior = this.read(request.code)
    if (!prior.report || prior.phase !== 'finished') return null
    const link = this.destination(request.code)
    if (link) {
      const seat = this.rematchSeat(request, String(pass.previous), link)
      if (!seat || seat.game.phase !== 'lobby') return null
    }
    return { open: !!link, remainingMs: Number(pass.expires) - Date.now() }
  }

  private rematchSeat(
    { code: source, token: oldToken }: RematchPass,
    previous: string,
    link: { destination: string; nonce: string },
  ) {
    const game = this.read(link.destination)
    const claim = this.db
      .prepare('SELECT actor,claimed FROM return_seats WHERE source=? AND previous=?')
      .get(source, previous)
    if (!claim || game.phase === 'finished') return null
    const actor = String(claim.actor)
    if (actor !== host && actor !== sharedDevice && !game.seats.some((s) => s.id === actor && !s.bot))
      return null
    // A lost acknowledgement can be retried, but a transfer rotates the digest
    // and a removed seat can never be reclaimed through the finished table.
    const token = createHmac('sha256', link.nonce).update(oldToken).digest('base64url')
    if (
      claim.claimed &&
      !this.db
        .prepare('SELECT 1 FROM credentials WHERE room=? AND actor=? AND digest=?')
        .get(game.code, actor, digest(token))
    )
      return null
    return { game, actor, token, claimed: !!claim.claimed }
  }

  private rematch(request: RematchPass) {
    const { code: source } = request
    const controller = this.db
      .prepare('SELECT actor FROM credentials WHERE room=? AND digest=?')
      .get(source, digest(request.token))?.actor
    const previous = controller ?? this.pass(request)?.previous
    const denied = new RuleError('This rematch seat is unavailable.')
    if (typeof previous !== 'string') throw denied
    const prior = this.read(source)
    if (prior.phase !== 'finished' || !prior.report) throw new RuleError('Finish the current game first.')
    let link = this.destination(source)
    if (!link) {
      this.openRematch(prior)
      link = this.destination(source)!
    }
    const seat = this.rematchSeat(request, previous, link)
    if (!seat || (!controller && seat.game.phase !== 'lobby')) throw denied
    const { game, actor, token, claimed } = seat
    if (!claimed) {
      this.db.prepare('UPDATE return_seats SET claimed=1 WHERE source=? AND previous=?').run(source, previous)
      this.db.prepare('INSERT INTO credentials VALUES(?,?,?)').run(game.code, actor, digest(token))
    }
    return { game, actor, token, watchCode: actor === host ? this.watchCode(game.code) : undefined }
  }

  private openRematch(prior: Game) {
    const at = Date.now()
    const { opening, settings } = this.allocate(
      prior.publicCash,
      prior.config ? { config: prior.config } : undefined,
    )
    let game = opening.game
    const { code } = game
    const local = prior.solo || !!prior.passPlay
    game.solo = prior.solo
    game.rematchLobby = !local || undefined
    game.drilling = prior.drilling
    game.inactivity = prior.inactivity
    game.botSpeed = prior.botSpeed
    this.db
      .prepare('INSERT INTO rooms VALUES (?,?,?,?,?,?)')
      .run(code, JSON.stringify(game), JSON.stringify(settings), discs.version, String(mapRevision), at)
    this.record(game, opening.entries, host, randomUUID(), JSON.stringify({ type: 'rematch' }), at)
    this.db
      .prepare('INSERT INTO rematches VALUES(?,?,?)')
      .run(prior.code, code, randomBytes(32).toString('hex'))
    const reserve = this.db.prepare('INSERT INTO return_seats(source,previous,actor) VALUES(?,?,?)')
    if (!local) reserve.run(prior.code, host, host)
    if (prior.passPlay) reserve.run(prior.code, sharedDevice, sharedDevice)
    const present = new Set<string>()
    const ctx = context(at, present, settings)
    const step = (
      who: string,
      move: Move,
      returningBot?: { name: string; colour: Game['seats'][number]['colour'] },
    ) => {
      const next = apply(game, who, move, { ...ctx, returningBot })
      game = next.game
      this.record(game, next.entries, who, randomUUID(), JSON.stringify(move), at)
    }
    for (const { id, name, colour, mark, company, bot, personality } of prior.seats) {
      if (bot) {
        step(host, { type: 'addBot', difficulty: bot, personality }, { name, colour })
        continue
      }
      const actor = randomUUID()
      if (!prior.passPlay) reserve.run(prior.code, id, actor)
      step(actor, { type: 'join', name, colour, mark, company })
      if (local) {
        present.add(actor)
        step(actor, { type: 'ready', ready: true })
      }
    }
    if (local) {
      const first = game.seats[0].id
      if (prior.passPlay) game.passPlay = { seat: first, locked: false }
      step(first, { type: 'start' })
    }
  }

  private newRegions(count: number, seed?: string) {
    const key = seed ? String(this.db.prepare('SELECT value FROM seed_namespace').get()!.value) : undefined
    return regionalSettings(count, seed, key)
  }

  command({ code, actor }: Session, command: Command, connected: ReadonlySet<string>) {
    return this.transaction(() => {
      const { game, settings } = this.load(code)
      const payload =
        command.action.type === 'maxBid' ||
        command.action.type === 'transfer' ||
        command.action.type === 'freeSurvey' ||
        command.action.type === 'configure'
          ? digest(JSON.stringify(command.action))
          : JSON.stringify(command.action)
      const prior = this.db
        .prepare('SELECT revision, action FROM events WHERE room = ? AND actor = ? AND action_id = ?')
        .get(code, actor, command.id)
      if (prior) {
        if (prior.action !== payload) throw new RuleError('Command ID already used.')
        return { game, revision: Number(prior.revision), replay: true }
      }
      const at = Date.now()
      // A scheduled debit leaves the exact same drill reveal open.
      const sameReveal =
        command.action.type === 'continue' &&
        game.hold?.kind === 'drill' &&
        game.revision === command.revision + 1 &&
        this.db
          .prepare("SELECT 1 FROM events WHERE room=? AND revision=? AND actor='system' AND action_id=?")
          .get(code, game.revision, 'settleDrill-' + command.revision)
      if (game.revision !== command.revision && !sameReveal) {
        // A slow frame can leave a solo pause chasing every fast computer move.
        // Accept only that explicit pause, across recent computer commits only.
        // A human action, a timeout or even a pause/resume cycle invalidates it.
        const gap = game.revision - command.revision
        const mayPause =
          game.solo &&
          command.action.type === 'pause' &&
          command.action.paused &&
          gap > 0 &&
          gap <= 6 &&
          game.seats.some((s) => s.id === actor && !s.bot)
        const recent = mayPause
          ? this.db
              .prepare('SELECT actor FROM events WHERE room=? AND revision>? AND at>=?')
              .all(code, command.revision, at - 5000)
          : []
        if (
          !mayPause ||
          recent.length !== gap ||
          !recent.every((row) => game.seats.some((s) => s.id === row.actor && s.bot))
        )
          throw new RuleError('The board changed. Try again.')
      }
      const deadline = nextDeadline(game)
      if (deadline !== undefined && at >= deadline)
        throw new RuleError('Time has expired. Waiting for the next player.')
      // Receipt IDs remain scoped to the device after a handoff, so retrying a
      // successful action can never submit it again as the next player.
      const acting = actor === sharedDevice && game.passPlay ? game.passPlay.seat : actor
      const result = apply(game, acting, command.action, context(at, connected, settings, game))
      if (command.action.type === 'configure') {
        const { seed } = command.action.setup
        const count = result.game.plotCount ?? 18
        const next = seed === undefined ? resizeRegions(count, settings) : this.newRegions(count, seed)
        if (result.game.config?.preset === 'classic') delete result.game.lobbyTerrain
        else if (seed !== undefined || game.lobbyTerrain === undefined)
          result.game.lobbyTerrain = dice(next, 'terrain')(0x40000000)
        this.db.prepare('UPDATE rooms SET settings = ? WHERE code = ?').run(JSON.stringify(next), code)
      }
      if (command.action.type === 'remove')
        this.db
          .prepare('DELETE FROM credentials WHERE room = ? AND actor = ?')
          .run(code, command.action.seatId)
      this.record(result.game, result.entries, actor, command.id, payload, at)
      return { game: result.game, revision: result.game.revision, replay: false }
    })
  }
}
