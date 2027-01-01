import { expect, it } from 'vitest'
import type { Activity, LedgerRow } from '@king/protocol'
import { awaySummary, decodeProgress, progressAt } from './recovery'

function event(revision: number, turn = 3): Activity {
  return { revision, turn, at: 1, kind: 'turn', text: '', seatId: 'other', payments: [] }
}
function posting(revision: number, amount: number, counterparty: string | null = 'other'): LedgerRow {
  return {
    revision,
    turn: 3,
    sequence: revision,
    category: 'payment',
    counterparty,
    amount,
    plot: 2,
    balance: 50000,
  }
}
const prior = { revision: 10, turn: 3 }
const room = {
  revision: 13,
  turn: 4,
  seats: ['me', 'other'],
  activity: [event(10), event(11), event(13), event(13, 4)],
  ledger: [posting(13, -4000), posting(13, -1000), posting(12, 3000, null), posting(10, -500)],
}

it('ignores first visits, foreground play, duplicate snapshots and quiet reconnects', () => {
  expect(progressAt(room, undefined, true)).toEqual({ revision: 13, turn: 4 })
  const here = progressAt(room, prior, false)
  expect(here.away).toBeUndefined()
  expect(progressAt(room, here, true)).toBe(here)
  const quiet = { ...room, activity: [event(10)], ledger: [], turn: 3 }
  expect(progressAt(quiet, prior, true).away).toBeUndefined()
})
it('keeps both sides of a turn handoff and counts each personal posting once, bounded by return', () => {
  const back = progressAt(room, prior, true)
  const later = {
    ...room,
    revision: 15,
    activity: [...room.activity, event(15, 4)],
    ledger: [posting(15, 5000), ...room.ledger],
  }
  const gap = progressAt(later, back, false).away!
  expect(gap).toEqual({ after: 10, through: 13, fromTurn: 3, toTurn: 4, read: false })
  const summary = awaySummary(later, gap)
  expect(summary.rows).toEqual(room.activity.slice(1))
  expect(summary).toMatchObject({ paid: 5000, received: 3000, partial: false })
  expect(summary.transfers.map((t) => t.other)).toEqual(['other', 'other', 'bank'])
})
it('retains payments beyond the table history and warns when the oldest turn drops out', () => {
  const twelve = { ...room, seats: Array.from({ length: 12 }), turn: 15, activity: [] }
  const gap = progressAt(twelve, prior, true).away!
  expect(awaySummary(twelve, gap).partial).toBe(false)
  expect(awaySummary({ ...twelve, turn: 16 }, gap)).toMatchObject({
    partial: true,
    rows: [],
    paid: 5000,
    received: 3000,
  })
  expect(awaySummary({ ...room, turn: 9 }, gap).partial).toBe(true)
})
it('keeps a read window across reloads, replaces it on a new absence and drops it on rewind', () => {
  const back = progressAt(room, prior, true)
  const read = { ...back, away: { ...back.away!, read: true } }
  expect(progressAt(room, decodeProgress(JSON.stringify(read)), true)).toEqual(read)
  expect(progressAt({ ...room, revision: 14, activity: [event(14, 4)] }, read, true).away).toMatchObject({
    after: 13,
    through: 14,
    read: false,
  })
  expect(progressAt({ ...room, revision: 9 }, read, true).away).toBeUndefined()
})
it('discards malformed storage and retains only position data', () => {
  for (const bad of [null, 'null', '{', '{}', '{"turn":-1,"revision":0}'])
    expect(decodeProgress(bad)).toBeUndefined()
  const back = progressAt(room, prior, true)
  const value = { ...back, ledger: room.ledger, away: { ...back.away, extra: 'discard' } }
  expect(decodeProgress(JSON.stringify(value))).toEqual(back)
  for (const changes of [{ through: 14 }, { after: 13 }, { toTurn: 6 }, { fromTurn: 1.5 }, { read: 'no' }]) {
    expect(
      decodeProgress(JSON.stringify({ ...back, away: { ...back.away, ...changes } }))?.away,
    ).toBeUndefined()
  }
})
