import type express from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'

export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const sessionLifetime = 7 * 24 * 60 * 60000
export const bearer = (req: express.Request) =>
  /^Bearer ([\w-]{43})$/.exec(req.get('Authorization') ?? '')?.[1]

export function authenticated(db: DatabaseSync, req: express.Request): number | undefined {
  return accountFor(db, bearer(req))
}
export function accountFor(db: DatabaseSync, token: unknown): number | undefined {
  if (typeof token !== 'string' || token.length !== 43) return
  const who = db
    .prepare('SELECT account FROM account_sessions WHERE digest=? AND expires>?')
    .get(digest(token), Date.now())
  if (who) return Number(who.account)
}

export function createLogin(db: DatabaseSync, account: number) {
  const token = randomBytes(32).toString('base64url')
  const expires = Date.now() + sessionLifetime
  db.prepare('INSERT INTO account_sessions (digest,account,expires) VALUES (?,?,?)').run(
    digest(token),
    account,
    expires,
  )
  return { token, expires }
}
