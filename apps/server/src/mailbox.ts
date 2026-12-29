import type { DatabaseSync } from 'node:sqlite'

// Comparison only. Never use this value as the stored or displayed address.
export function normalizeEmail(email: string): string {
  const lower = email.toLowerCase()
  const at = lower.lastIndexOf('@')
  const domain = lower.slice(at + 1)
  if (at < 0 || (domain !== 'gmail.com' && domain !== 'googlemail.com')) return lower
  const local = lower.slice(0, at).split('+', 1)[0].replaceAll('.', '')
  return local + '@gmail.com'
}

export function indexMailboxes(db: DatabaseSync) {
  if (
    !db
      .prepare('PRAGMA table_info(accounts)')
      .all()
      .some((c) => c.name === 'email_key')
  )
    db.exec('ALTER TABLE accounts ADD COLUMN email_key TEXT')
  // Older releases allowed multiple spellings. Preserve all of those accounts.
  db.exec('CREATE INDEX IF NOT EXISTS account_mailbox ON accounts(email_key)')
  const missing = db.prepare('SELECT id,email FROM accounts WHERE email_key IS NULL').all()
  if (!missing.length) return
  db.exec('BEGIN IMMEDIATE')
  try {
    const update = db.prepare('UPDATE accounts SET email_key=? WHERE id=?')
    for (const row of missing) update.run(normalizeEmail(String(row.email)), row.id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Password users with a pre-existing collision can still use their original
// spelling. Google must never pick a winner, even for an exact spelling.
export function lookupMailbox(db: DatabaseSync, email: string, allowExact = false) {
  const rows = db.prepare('SELECT id,email,salt FROM accounts WHERE email_key=?').all(normalizeEmail(email))
  if (!rows.length) return undefined
  if (rows.length === 1) return rows[0]
  if (allowExact) {
    const exact = rows.filter((row) => String(row.email).toLowerCase() === email.toLowerCase())
    if (exact.length === 1) return exact[0]
  }
  return 'ambiguous' as const
}

// Both creation paths hold BEGIN IMMEDIATE. Check again at insertion time,
// after any password hashing, email verification or Google confirmation.
export function insertAccount(db: DatabaseSync, email: string, salt: string, hash: string) {
  const key = normalizeEmail(email)
  return db
    .prepare(
      `INSERT INTO accounts(email,email_key,salt,password_hash)
    SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE email_key=?)
    ON CONFLICT(email) DO NOTHING`,
    )
    .run(email, key, salt, hash, key)
}
