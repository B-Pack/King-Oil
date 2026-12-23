import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { mapRevision } from '@king/config'
import { apply, host, openRoom, RuleError, type Game, type Posting } from '@king/engine'
import type { Access, Command, Outcome } from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'

export interface Session {
  code: string
  actor: string
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const ttl = 7 * 24 * 60 * 60 * 1000

// Keep the event log independent of the replaceable snapshot. The event rows also
// serve as receipts for replay. The stored revision is the original success ack.
export class Store {
  private db: DatabaseSync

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
        FOREIGN KEY(room, revision) REFERENCES events ON DELETE CASCADE
      ) STRICT;
    `)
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
      game: JSON.parse(String(row.snapshot)) as Game,
      settings: JSON.parse(String(row.settings)) as number[],
    }
  }

  read(code: string) {
    return this.load(code).game
  }

  private record(
    game: Game,
    entries: Posting[],
    actor: string,
    id: string,
    action: string,
    turn: number,
    at: number,
  ) {
    this.db
      .prepare('UPDATE rooms SET snapshot = ?, touched = ? WHERE code = ?')
      .run(JSON.stringify(game), at, game.code)
    this.db
      .prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)')
      .run(game.code, game.revision, turn, actor, id, action, at)
    const post = this.db.prepare(`INSERT INTO ledger
      (room, revision, category, participant, counterparty, plot, amount, balance)
      VALUES (?,?,?,?,?,?,?,?)`)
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
      )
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
      let state: { game: Game; entries: Posting[] }
      if (request.type === 'create') {
        let code: string
        do {
          code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
        } while (this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code))
        state = openRoom(code, request.publicCash)
        this.db
          .prepare('INSERT INTO rooms VALUES (?,?,?,?,?,?)')
          .run(
            code,
            JSON.stringify(state.game),
            JSON.stringify(discs.newSettings()),
            discs.version,
            String(mapRevision),
            at,
          )
      } else {
        state = apply(this.read(request.code), actor, request, {
          at,
          connected: new Set(),
          tieBreak: 0,
          drill() {
            throw new Error('No drilling in lobby')
          },
        })
      }
      const token = randomBytes(32).toString('base64url')
      this.db.prepare('INSERT INTO credentials VALUES (?,?,?)').run(state.game.code, actor, digest(token))
      this.record(state.game, state.entries, actor, randomUUID(), JSON.stringify(request), 0, at)
      return { game: state.game, actor, token }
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
      const result = apply(game, actor, command.action, {
        at,
        connected,
        tieBreak: command.action.type === 'buy' ? (randomInt(2) as 0 | 1) : 0,
        drill({ ring, slot }) {
          const outcome = discs.drill({ ring, slot }, settings) as Outcome
          return { outcome, cost: discs.costs[outcome] }
        },
      })
      if (command.action.type === 'remove')
        this.db
          .prepare('DELETE FROM credentials WHERE room = ? AND actor = ?')
          .run(code, command.action.seatId)
      this.record(result.game, result.entries, actor, command.id, payload, game.turn, at)
      return { game: result.game, revision: result.game.revision, replay: false }
    })
  }
}
