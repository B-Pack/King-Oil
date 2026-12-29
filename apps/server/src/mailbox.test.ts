import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { indexMailboxes, insertAccount, lookupMailbox, normalizeEmail } from './mailbox'

it.each([
  'north.ridge@gmail.com',
  'n.o.r.t.h.r.i.d.g.e@gmail.com',
  'northridge+oil+test@gmail.com',
  'North.Ridge+Game@GoogleMail.COM',
  'NORTHRIDGE@GMAIL.COM',
  'northridge@googlemail.com',
])('matches Gmail aliases for %s', (email) => {
  expect(normalizeEmail(email)).toBe('northridge@gmail.com')
})

it('only folds case on other domains, including Gmail lookalikes', () => {
  for (const domain of ['example.org', 'gmail.com.example.org', 'company.googlemail.com']) {
    expect(normalizeEmail('FIRST.Last+Game@' + domain)).toBe('first.last+game@' + domain)
    expect(normalizeEmail('first.last@' + domain)).not.toBe(normalizeEmail('firstlast@' + domain))
    expect(normalizeEmail('first+tag@' + domain)).not.toBe(normalizeEmail('first@' + domain))
  }
})

it('indexes existing rows without overwriting, merging or choosing between legacy duplicates', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(`CREATE TABLE accounts (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
    ) STRICT`)
    const original = ['North.Ridge@gmail.com', 'northridge@googlemail.com', 'West.Fork+test@gmail.com']
    for (const address of original)
      db.prepare("INSERT INTO accounts(email,salt,password_hash) VALUES(?,'salt','hash')").run(address)
    indexMailboxes(db)
    indexMailboxes(db)
    expect(lookupMailbox(db, 'westfork@gmail.com')).toMatchObject({ id: 3, email: original[2] })
    expect(lookupMailbox(db, original[0])).toBe('ambiguous')
    expect(lookupMailbox(db, 'northridge+new@gmail.com', true)).toBe('ambiguous')
    expect(lookupMailbox(db, original[0].toLowerCase(), true)).toMatchObject({ id: 1 })
    expect(lookupMailbox(db, original[1], true)).toMatchObject({ id: 2 })
    expect(insertAccount(db, 'northridge@gmail.com', 'new', 'hash').changes).toBe(0)
    expect(
      db
        .prepare('SELECT email FROM accounts ORDER BY id')
        .all()
        .map((r) => r.email),
    ).toEqual(original)
  } finally {
    db.close()
  }
})
