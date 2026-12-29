import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import express, { type Router } from 'express'
import { z } from 'zod'
import { setupSchema } from '@king/config'
import { accountPresetLimit, type SavedSetup } from '@king/protocol'
import { authenticated } from './accountAuth'

// The empty name is the one automatic slot. Named presets require the
// current version for edits, including deletion from another device.
const name = z
  .string()
  .trim()
  .min(1)
  .max(36)
  .regex(/^[^\p{Cc}\p{Cf}]*$/u)
const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('list') }),
  z.strictObject({ type: z.literal('latest'), setup: setupSchema }),
  z.strictObject({ type: z.literal('save'), name, revision: z.uuid().optional(), setup: setupSchema }),
  z.strictObject({ type: z.literal('delete'), name: z.union([name, z.literal('')]), revision: z.uuid() }),
])

function writePreset(
  db: DatabaseSync,
  owner: number,
  input: Exclude<z.infer<typeof action>, { type: 'list' }>,
) {
  if (input.type === 'delete')
    return db
      .prepare('DELETE FROM account_presets WHERE account=? AND name=? AND revision=?')
      .run(owner, input.name, input.revision)

  const revision = randomUUID()
  const setup = JSON.stringify(input.setup)
  const now = Date.now()
  if (input.type === 'latest')
    return db
      .prepare(
        `INSERT INTO account_presets VALUES(?,'',?,?,?) ON CONFLICT(account,name)
         DO UPDATE SET revision=excluded.revision,setup=excluded.setup,updated=excluded.updated`,
      )
      .run(owner, revision, setup, now)
  if (input.revision)
    return db
      .prepare(
        'UPDATE account_presets SET revision=?,setup=?,updated=? WHERE account=? AND name=? AND revision=?',
      )
      .run(revision, setup, now, owner, input.name, input.revision)

  // Check the limit and insert in one statement so concurrent devices cannot exceed it.
  return db
    .prepare(
      `INSERT OR IGNORE INTO account_presets SELECT ?,?,?,?,?
       WHERE (SELECT count(*) FROM account_presets WHERE account=? AND name<>'')<?`,
    )
    .run(owner, input.name, revision, setup, now, owner, accountPresetLimit)
}

export function mountPresets(router: Router, db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_presets(
    account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
    name TEXT NOT NULL, revision TEXT NOT NULL, setup TEXT NOT NULL, updated INTEGER NOT NULL,
    PRIMARY KEY(account,name)
  ) STRICT;`)
  router.post('/presets', express.json({ limit: '68kb', inflate: false }), (req, res) => {
    const owner = authenticated(db, req)
    if (!owner) return res.status(401).json({ error: 'Sign in again to access saved presets.' })
    const parsed = action.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Check the preset name and game settings.' })
    const input = parsed.data
    if (input.type !== 'list') {
      const changed = writePreset(db, owner, input)
      if (!changed.changes)
        return res
          .status(409)
          .json({ error: 'Your preset list changed or is full. Refresh before trying again.' })
      if (input.type === 'latest') return res.json({ ok: true })
    }
    const presets: SavedSetup[] = db
      .prepare(
        `SELECT name,revision,setup,updated FROM account_presets
      WHERE account=? ORDER BY (name='') DESC,updated DESC,name`,
      )
      .all(owner)
      .map((row) => ({
        name: String(row.name),
        revision: String(row.revision),
        updated: Number(row.updated),
        setup: JSON.parse(String(row.setup)),
      }))
    return res.json({ presets })
  })
}
