import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { databasePath } from './config'

// SQLite's online backup captures committed WAL changes in one portable file.
const source = databasePath(process.env)
const directory = join(dirname(source), 'backups')
mkdirSync(directory, { recursive: true, mode: 0o700 })
const destination = join(directory, 'king-' + new Date().toISOString().replaceAll(':', '-') + '.sqlite')
const db = new DatabaseSync(source, { readOnly: true })
try {
  await backup(db, destination)
} finally {
  db.close()
}
const copy = new DatabaseSync(destination, { readOnly: true })
try {
  const check = copy.prepare('PRAGMA integrity_check').all()
  if (check.length !== 1 || check[0].integrity_check !== 'ok')
    throw new Error('Backup failed its integrity check.')
  console.log('Verified backup:', destination)
} finally {
  copy.close()
}
