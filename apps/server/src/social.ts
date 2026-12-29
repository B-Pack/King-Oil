import { randomInt, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Router } from 'express'
import { z } from 'zod'
import { companyMarks } from '@king/protocol'
import { authenticated, bearer, digest } from './accountAuth'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const roomCode = z.string().regex(/^[A-Z2-9]{6}$/)
const friendCode = z
  .string()
  .trim()
  .max(16)
  .transform((value) => value.toUpperCase().replace(/[ -]/g, ''))
  .pipe(z.string().regex(/^[A-Z2-9]{8}$/))
const label = z
  .string()
  .trim()
  .regex(/^[^\p{Cc}\p{Cf}]*$/u)
const id = z.uuid()
const mark = z.enum(companyMarks)
const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('list') }),
  z.strictObject({ type: z.literal('availability'), ready: z.boolean() }),
  z.strictObject({
    type: z.literal('profile'),
    nickname: label.min(1).max(24),
    company: label.max(40),
    mark,
    presence: z.boolean(),
    leaderboard: z.boolean(),
  }),
  z.strictObject({ type: z.literal('replace') }),
  z.strictObject({ type: z.literal('request'), code: friendCode }),
  z.strictObject({ type: z.enum(['accept', 'decline', 'cancel', 'block', 'unblock', 'remove']), id }),
  z.strictObject({ type: z.literal('invite'), id, room: roomCode, token: z.string().regex(/^[\w-]{43}$/) }),
  z.strictObject({ type: z.enum(['join', 'dismiss', 'withdraw']), invitation: id }),
])
const heartbeat = z.strictObject({ room: roomCode.optional() })
const ttl = 10 * 60_000
const oldRoom = 7 * 24 * 60 * 60_000

function newCode(db: DatabaseSync) {
  let code: string
  do {
    code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (db.prepare('SELECT 1 FROM profiles WHERE code=?').get(code))
  return code
}

// A stable random ID identifies existing relationships, separately from the
// replaceable request code. Never use an email address as a nickname.
export function ensureProfile(db: DatabaseSync, account: number) {
  if (!db.prepare('SELECT 1 FROM profiles WHERE account=?').get(account))
    db.prepare('INSERT INTO profiles(account,id,code,nickname) VALUES (?,?,?,?)').run(
      account,
      randomUUID(),
      newCode(db),
      'Prospector ' + randomInt(1000, 10000),
    )
}
function profile(db: DatabaseSync, account: number) {
  ensureProfile(db, account)
  const p = db
    .prepare('SELECT nickname,company,mark,code,presence,leaderboard,custom FROM profiles WHERE account=?')
    .get(account)!
  return { ...p, presence: !!p.presence, leaderboard: !!p.leaderboard }
}

const openLobby = `r.touched>=? AND json_extract(r.snapshot,'$.phase')='lobby'
  AND NOT coalesce(json_extract(r.snapshot,'$.solo'),0) AND NOT coalesce(json_extract(r.snapshot,'$.rematchLobby'),0)
  AND json_array_length(r.snapshot,'$.seats')<coalesce(json_extract(r.snapshot,'$.config.maxPlayers'),4)`

// A room may have started between the invitation being displayed and opened.
// The actual Join step still checks the room again and never reserves a seat.
function inbox(db: DatabaseSync, account: number, now: number) {
  db.prepare(
    `DELETE FROM invitations WHERE (sender=? OR target=?) AND
    (expires<=?
      OR EXISTS (SELECT 1 FROM seat_owners o WHERE o.account=invitations.target AND o.room=invitations.room)
      OR NOT EXISTS (SELECT 1 FROM rooms r WHERE r.code=invitations.room AND ${openLobby}))`,
  ).run(account, account, now, now - oldRoom)
  return Number(
    db
      .prepare(
        `SELECT
    (SELECT count(*) FROM friendships WHERE target=? AND accepted=0) +
    (SELECT count(*) FROM invitations WHERE target=? AND id NOT IN (SELECT invitation FROM admissions)) AS count`,
      )
      .get(account, account)!.count,
  )
}

function roster(db: DatabaseSync, account: number, now: number, session: string) {
  const count = inbox(db, account, now)
  const contacts = db
    .prepare(
      `SELECT p.id,p.nickname,p.company,p.mark,
    CASE WHEN f.accepted THEN 'friend' WHEN f.target=? THEN 'incoming' ELSE 'outgoing' END relation,
    CASE WHEN f.accepted AND p.presence THEN coalesce((
      SELECT CASE WHEN max(h.playing) THEN 'In game' WHEN max(h.session IN (SELECT session FROM available)) THEN 'Ready to play' ELSE 'Online' END FROM friend_presence h
      JOIN account_sessions s ON s.digest=h.session
      WHERE s.account=p.account AND s.expires>? AND h.seen>? HAVING count(*)>0
    ),'Offline') END status,
    received.id invitation,sent.id sent,
    (SELECT 1 FROM private_tables WHERE room=received.room) privateGame, received.expires inviteUntil
    FROM friendships f
    JOIN profiles p ON p.account=CASE WHEN f.sender=? THEN f.target ELSE f.sender END
    LEFT JOIN invitations received ON received.target=? AND received.sender=p.account AND received.id NOT IN (SELECT invitation FROM admissions)
    LEFT JOIN invitations sent ON sent.sender=? AND sent.target=p.account
    WHERE f.sender=? OR f.target=?
    ORDER BY p.nickname COLLATE NOCASE,p.id`,
    )
    .all(account, now, now - 65_000, account, account, account, account, account)
  const blocked = db
    .prepare('SELECT p.id,b.nickname FROM blocks b JOIN profiles p ON b.target=p.account WHERE b.owner=?')
    .all(account)
  const ready = !!db.prepare('SELECT 1 FROM available WHERE session=?').get(session)
  return { profile: profile(db, account), contacts, blocked, count, ready }
}

// The history table is the authority, including results from older releases.
// Only consenting friends' win and game counts cross account boundaries.
function scores(db: DatabaseSync, account: number) {
  const stats = db
    .prepare(
      `SELECT count(*) games,
    count(*) FILTER (WHERE json_extract(result,'$.place')=1) wins,
    count(*) FILTER (WHERE json_extract(result,'$.solo')) solo,
    count(*) FILTER (WHERE json_extract(result,'$.score') IS NULL) bankruptcies,
    max(json_extract(result,'$.score')) best,
    round(avg(json_extract(result,'$.place')),1) average,
    count(json_extract(result,'$.attempts')) tracked,
    sum(json_extract(result,'$.attempts')) attempts,
    sum(json_extract(result,'$.discoveries')) discoveries,
    sum(json_extract(result,'$.income')) income
    FROM account_history WHERE account=?`,
    )
    .get(account)
  const leaders = db
    .prepare(
      `SELECT p.account=? AS self, p.nickname, p.mark,
    count(h.id) games, count(h.id) FILTER (WHERE json_extract(h.result,'$.place')=1) wins
    FROM profiles p LEFT JOIN account_history h ON p.account=h.account
    WHERE p.account=? OR (p.leaderboard AND p.account IN (
      SELECT CASE WHEN sender=? THEN target ELSE sender END FROM friendships
      WHERE accepted AND (sender=? OR target=?)))
    GROUP BY p.account ORDER BY wins DESC, p.nickname COLLATE NOCASE, p.id`,
    )
    .all(account, account, account, account, account)
  return { stats, leaders }
}

class SocialError extends Error {}
function changed() {
  throw new SocialError('This request has changed. Refresh your friends and try again.')
}
function update(
  db: DatabaseSync,
  account: number,
  data: z.infer<typeof action>,
  now: number,
  session: string,
) {
  ensureProfile(db, account)
  if (data.type === 'list') return
  if (data.type === 'availability') {
    if (!profile(db, account).presence) throw new SocialError('Enable online status in Edit profile first.')
    if (data.ready) {
      db.prepare(
        'INSERT INTO friend_presence VALUES(?,?,0) ON CONFLICT(session) DO UPDATE SET seen=excluded.seen',
      ).run(session, now)
      db.prepare('INSERT OR IGNORE INTO available VALUES(?)').run(session)
    } else db.prepare('DELETE FROM available WHERE session=?').run(session)
    return
  }
  if (data.type === 'profile') {
    db.prepare(
      'UPDATE profiles SET custom=1,nickname=?,company=?,mark=?,presence=?,leaderboard=? WHERE account=?',
    ).run(data.nickname, data.company, data.mark, Number(data.presence), Number(data.leaderboard), account)
    if (!data.presence)
      db.prepare(
        'DELETE FROM friend_presence WHERE session IN (SELECT digest FROM account_sessions WHERE account=?)',
      ).run(account)
    return
  }
  if (data.type === 'replace') {
    db.prepare('UPDATE profiles SET code=? WHERE account=?').run(newCode(db), account)
    return
  }
  if ('invitation' in data) {
    inbox(db, account, now)
    if (data.type === 'join') {
      const locked = db
        .prepare(
          'SELECT i.room FROM invitations i JOIN private_tables t ON i.room=t.room WHERE i.id=? AND i.target=?',
        )
        .get(data.invitation, account)
      if (locked) {
        if (!db.prepare('INSERT OR IGNORE INTO admissions VALUES(?)').run(data.invitation).changes)
          throw new SocialError('Invitation already opened.')
        return locked.room
      }
    }
    const key = data.type === 'withdraw' ? 'sender' : 'target'
    const record = db
      .prepare('DELETE FROM invitations WHERE id=? AND ' + key + '=? RETURNING room')
      .get(data.invitation, account)
    if (!record) throw new SocialError('This invitation is no longer available.')
    if (data.type === 'join') return record.room
    return
  }
  const other =
    data.type === 'request'
      ? db.prepare('SELECT account,nickname FROM profiles WHERE code=?').get(data.code)
      : db.prepare('SELECT account,nickname FROM profiles WHERE id=?').get(data.id)
  const unavailable = 'Check the friend code or ask for a new one.'
  if (!other || other.account === account) throw new SocialError(unavailable)
  const target = Number(other.account)
  if (data.type === 'unblock') {
    if (!db.prepare('DELETE FROM blocks WHERE owner=? AND target=?').run(account, target).changes) changed()
    return
  }
  if (
    db
      .prepare('SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)')
      .get(account, target, target, account)
  )
    throw new SocialError(unavailable)
  const pair = [account, target, target, account]
  const either = '(sender=? AND target=?) OR (sender=? AND target=?)'
  const link = db.prepare('SELECT * FROM friendships WHERE ' + either).get(...pair)
  if (data.type === 'request') {
    if (link) throw new SocialError('This person is already in your friends or requests.')
    const count = db.prepare('SELECT count(*) n FROM friendships WHERE sender=? OR target=?')
    for (const who of [account, target])
      if (Number(count.get(who, who)!.n) >= 100) throw new SocialError('A friend list is full.')
    db.prepare('INSERT INTO friendships(sender,target) VALUES(?,?)').run(account, target)
    return
  }
  if (!link) return changed()
  if (data.type === 'accept') {
    if (
      !db
        .prepare('UPDATE friendships SET accepted=1 WHERE sender=? AND target=? AND accepted=0')
        .run(target, account).changes
    )
      changed()
    return
  }
  if (data.type === 'invite') {
    if (!link.accepted) return changed()
    const seat = db
      .prepare(
        `SELECT c.actor FROM credentials c JOIN rooms r ON c.room=r.code
      WHERE c.room=? AND c.digest=? AND ${openLobby}
        AND (NOT coalesce(json_extract(r.snapshot,'$.inviteOnly'),0) OR (c.actor='host'
          AND EXISTS(SELECT 1 FROM private_tables t WHERE t.room=r.code AND t.creator=?)))
        AND NOT EXISTS(SELECT 1 FROM seat_owners o WHERE o.account=? AND o.room=r.code)`,
      )
      .get(data.room, digest(data.token), now - oldRoom, account, target)
    if (!seat) throw new SocialError('Use an open lobby with a free seat for this friend.')
    inbox(db, account, now)
    const sent = db
      .prepare(
        `INSERT INTO invitations(id,sender,target,room,actor,expires)
      VALUES(?,?,?,?,?,?) ON CONFLICT(sender,target) DO NOTHING`,
      )
      .run(randomUUID(), account, target, data.room, seat.actor, now + ttl)
    if (!sent.changes) throw new SocialError('You already invited this friend.')
    return
  }
  if (data.type === 'block') {
    db.prepare('INSERT INTO blocks(owner,target,nickname) VALUES(?,?,?)').run(account, target, other.nickname)
  } else if (
    data.type === 'remove'
      ? !link.accepted
      : link.accepted || (data.type === 'decline' ? link.target : link.sender) !== account
  )
    return changed()
  db.prepare('DELETE FROM invitations WHERE ' + either).run(...pair)
  db.prepare('DELETE FROM friendships WHERE ' + either).run(...pair)
}

export function mountSocial(router: Router, db: DatabaseSync, allow?: (account: number) => boolean) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      id TEXT UNIQUE NOT NULL, code TEXT UNIQUE NOT NULL, nickname TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '', mark TEXT NOT NULL DEFAULT 'derrick',
      custom INTEGER NOT NULL DEFAULT 0, presence INTEGER NOT NULL DEFAULT 0, leaderboard INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS friendships (
      sender INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      accepted INTEGER NOT NULL DEFAULT 0, CHECK(sender<>target), PRIMARY KEY(sender,target)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS friend_pair ON friendships(min(sender,target),max(sender,target));
    CREATE INDEX IF NOT EXISTS received_requests ON friendships(target);
    CREATE TABLE IF NOT EXISTS blocks (
      owner INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      nickname TEXT NOT NULL, PRIMARY KEY(owner,target)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT UNIQUE NOT NULL, sender INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES profiles(account) ON DELETE CASCADE,
      room TEXT NOT NULL, actor TEXT NOT NULL, expires INTEGER NOT NULL,
      PRIMARY KEY(sender,target), FOREIGN KEY(room,actor) REFERENCES credentials ON DELETE CASCADE
    ) STRICT;
    CREATE INDEX IF NOT EXISTS received_invites ON invitations(target);
    CREATE TABLE IF NOT EXISTS admissions (
      invitation TEXT PRIMARY KEY REFERENCES invitations(id) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS friend_presence (
      session TEXT PRIMARY KEY REFERENCES account_sessions(digest) ON DELETE CASCADE,
      seen INTEGER NOT NULL, playing INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS available (
      session TEXT PRIMARY KEY REFERENCES friend_presence ON DELETE CASCADE
    ) STRICT;
  `)
  router.post(['/profile', '/friends', '/scores', '/pulse'], (req, res) => {
    const account = authenticated(db, req)
    if (!account) return res.status(401).json({ error: 'Session expired. Sign in again.' })
    const session = digest(bearer(req)!)
    const now = Date.now()
    const invalid = () => res.status(400).json({ error: 'Check the details and try again.' })
    if (req.path === '/pulse') {
      const pulse = heartbeat.safeParse(req.body)
      if (!pulse.success) return invalid()
      if (db.prepare('SELECT presence FROM profiles WHERE account=?').get(account)?.presence) {
        const playing =
          pulse.data.room &&
          db
            .prepare(
              `SELECT 1 FROM seat_owners o JOIN rooms r ON o.room=r.code
          WHERE o.room=? AND o.account=? AND json_extract(r.snapshot,'$.phase') NOT IN ('finished','lobby')`,
            )
            .get(pulse.data.room, account)
        db.prepare(
          'INSERT INTO friend_presence VALUES(?,?,?) ON CONFLICT(session) DO UPDATE SET seen=excluded.seen,playing=excluded.playing',
        ).run(session, now, Number(!!playing))
      }
      return res.json({ count: inbox(db, account, now) })
    }
    if (req.path === '/profile' || req.path === '/scores') {
      if (!z.strictObject({}).safeParse(req.body).success) return invalid()
      const own = profile(db, account)
      return res.json(req.path === '/profile' ? own : scores(db, account))
    }
    const input = action.safeParse(req.body)
    if (!input.success) return invalid()
    if ((input.data.type === 'request' || input.data.type === 'invite') && allow && !allow(account))
      return res.status(429).json({ error: 'Too many requests. Try again in a minute.' })
    db.exec('BEGIN IMMEDIATE')
    try {
      const room = update(db, account, input.data, now, session)
      const result = { ...roster(db, account, now, session), room }
      db.exec('COMMIT')
      return res.json(result)
    } catch (error) {
      db.exec('ROLLBACK')
      if (error instanceof SocialError) return res.status(400).json({ error: error.message })
      throw error
    }
  })
}
