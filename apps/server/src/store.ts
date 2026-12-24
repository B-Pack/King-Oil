import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Accounts } from './accounts'
import { resolveDrill } from './drilling'
import { mapRevision } from '@king/config'
import { apply, host, openRoom, RuleError, upgrade, type Game, type Move, type Posting } from '@king/engine'
import type { Access, Category, Command, LedgerRow, Difficulty } from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'

export interface Session {
  code: string
  actor: string
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const ttl = 7 * 24 * 60 * 60 * 1000

export function nextDeadline(game: Game) {
  if (game.paused || game.phase === 'finished' || game.phase === 'lobby') return
  if (game.phase === 'auction' && !game.hold) return game.auction?.deadline
  if (game.inactivity) return game.idleDeadline
}

function context(at: number, connected: ReadonlySet<string>, settings: number[], level?: Difficulty) {
  return {
    at,
    connected,
    newSeatId: randomUUID,
    random: (upperExclusive: number) => randomInt(upperExclusive),
    drill({ ring, slot }: { ring: number; slot: number }) {
      const outcome = resolveDrill({ ring, slot }, settings, level)
      return { outcome, cost: discs.costs[outcome] }
    },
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
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY, snapshot TEXT NOT NULL, settings TEXT NOT NULL,
        simulation TEXT NOT NULL, map_revision TEXT NOT NULL, touched INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS credentials (
        room TEXT NOT NULL REFERENCES rooms ON DELETE CASCADE,
        actor TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (room, actor)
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

  expire() {
    this.db.prepare('DELETE FROM rooms WHERE touched < ?').run(Date.now() - ttl)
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
      .prepare('SELECT * FROM rooms WHERE code = ? AND touched >= ?')
      .get(code, Date.now() - ttl)
    if (!row) throw new RuleError('Room not found or expired.')
    if (row.simulation !== discs.version || row.map_revision !== String(mapRevision))
      throw new RuleError('This save needs its original board version.')
    return {
      game: upgrade(JSON.parse(String(row.snapshot)) as Game),
      settings: JSON.parse(String(row.settings)) as number[],
    }
  }

  read(code: string) {
    return this.load(code).game
  }

  ledger(code: string, actor: string): LedgerRow[] {
    // Filter inside SQLite. The TV has no postings and receives no ledger.
    if (actor === host) return []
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
                AND (json_extract(snapshot, '$.phase') = 'auction' OR json_extract(snapshot, '$.idleDeadline') IS NOT NULL)`,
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
        game.auction && !game.hold ? ({ type: 'expire' } as const) : ({ type: 'timeout' } as const)
      const result = apply(game, 'system', action, context(at, connected, settings, game.drilling))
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
      .prepare('UPDATE rooms SET snapshot = ?, touched = ? WHERE code = ?')
      .run(JSON.stringify(game), at, game.code)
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
    if (game.phase === 'finished') this.accounts.record(game, at)
  }

  canResume({ code, token }: Extract<Access, { type: 'resume' }>) {
    return !!this.db
      .prepare(
        `SELECT 1 FROM credentials JOIN rooms ON room=code
      WHERE code=? AND digest=? AND touched>=? AND json_extract(snapshot,'$.phase')<>'finished'`,
      )
      .get(code, digest(token), Date.now() - ttl)
  }

  access(request: Access) {
    return this.transaction(() => {
      if (request.type === 'resume') {
        const { code, token } = request
        const row = this.db
          .prepare('SELECT actor FROM credentials WHERE room = ? AND digest = ?')
          .get(code, digest(token))
        if (!row) throw new RuleError('Session not found. Check your room code.')
        const game = this.read(code)
        this.touch(code)
        return { game, actor: String(row.actor), token }
      }

      const at = Date.now()
      const actor = request.type === 'create' ? host : randomUUID()
      // A solo table has no host credential. Record the same seats, payments,
      // readiness and first draw as a hosted table, all in this one transaction.
      let game: Game
      const commit = (
        who: string,
        action: Move | Exclude<Access, { type: 'resume' }>,
        result: { game: Game; entries: Posting[] },
      ) => {
        this.record(result.game, result.entries, who, randomUUID(), JSON.stringify(action), at)
        return result.game
      }
      if (request.type === 'join') {
        const loaded = this.load(request.code)
        game = commit(
          actor,
          request,
          apply(loaded.game, actor, request, context(at, new Set(), loaded.settings)),
        )
      } else {
        let code: string
        do {
          code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
        } while (this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code))
        const settings = discs.newSettings()
        const opening = openRoom(code, request.publicCash)
        game = opening.game
        if (request.type === 'solo') {
          game.solo = true
          game.drilling = request.drilling ?? 'hard'
          game.botSpeed = request.speed ?? 'normal'
        }
        this.db
          .prepare('INSERT INTO rooms VALUES (?,?,?,?,?,?)')
          .run(code, JSON.stringify(game), JSON.stringify(settings), discs.version, String(mapRevision), at)
        commit(host, request, opening)
        if (request.type === 'solo') {
          const ctx = context(at, new Set([actor]), settings)
          const step = (who: string, action: Move) => {
            game = commit(who, action, apply(game, who, action, ctx))
          }
          const { name, colour, company, bots } = request
          step(actor, { type: 'join', name, colour, company })
          step(actor, { type: 'ready', ready: true })
          for (const difficulty of bots) step(host, { type: 'addBot', difficulty })
          step(actor, { type: 'start' })
        }
      }
      const token = randomBytes(32).toString('base64url')
      this.db.prepare('INSERT INTO credentials VALUES (?,?,?)').run(game.code, actor, digest(token))
      return { game, actor, token }
    })
  }

  command({ code, actor }: Session, command: Command, connected: ReadonlySet<string>) {
    return this.transaction(() => {
      const { game, settings } = this.load(code)
      const payload = JSON.stringify(command.action)
      const prior = this.db
        .prepare('SELECT revision, action FROM events WHERE room = ? AND actor = ? AND action_id = ?')
        .get(code, actor, command.id)
      if (prior) {
        if (prior.action !== payload) throw new RuleError('Command ID already used.')
        return { game, revision: Number(prior.revision), replay: true }
      }
      if (game.revision !== command.revision) throw new RuleError('The board changed. Try again.')

      const at = Date.now()
      const deadline = nextDeadline(game)
      if (deadline !== undefined && at >= deadline)
        throw new RuleError('Time has expired. Waiting for the next player.')
      const result = apply(game, actor, command.action, context(at, connected, settings, game.drilling))
      if (command.action.type === 'remove')
        this.db
          .prepare('DELETE FROM credentials WHERE room = ? AND actor = ?')
          .run(code, command.action.seatId)
      this.record(result.game, result.entries, actor, command.id, payload, at)
      return { game: result.game, revision: result.game.revision, replay: false }
    })
  }
}
