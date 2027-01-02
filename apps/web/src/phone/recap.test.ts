import { expect, it } from 'vitest'
import type { Activity } from '@king/protocol'
import { changedPlots, locations, highlights, recap, skippedRows } from './recap'

function row(turn: number, seatId: string, data: Partial<Activity> = {}): Activity {
  return { turn, seatId, revision: turn, at: turn, kind: 'turn', text: '', payments: [], ...data }
}

it('counts only my transfers since my last regular turn, including incoming bills', () => {
  const room = {
    turn: 13,
    strikes: [],
    activity: [
      row(1, 'me', {
        beginsTurn: true,
        payments: [{ from: 'me', to: 'bank', category: 'drill', amount: 2000 }],
      }),
      row(2, 'other', {
        beginsTurn: true,
        payments: [{ from: 'other', to: 'me', category: 'payment', amount: 4000 }],
      }),
      row(9, 'me', { kind: 'bid' }),
      row(12, 'other', {
        revision: 20,
        payments: [
          { from: 'other', to: 'bank', category: 'pipeline', amount: 25000 },
          { from: 'other', to: 'bank', category: 'land', amount: 9000 },
          { from: 'me', to: 'bank', category: 'auction', amount: 500 },
        ],
      }),
      row(13, 'me', {
        revision: 20,
        beginsTurn: true,
        kind: 'payment',
        payments: [{ from: 'me', to: 'other', category: 'payment', amount: 1000 }],
      }),
    ],
  }
  const result = recap(room, 'me', false)
  expect(result).toMatchObject({ previous: 1, received: 4000, paid: 1500, land: 2, pipes: 1 })
  expect(result.turns.map(([turn]) => turn)).toEqual([13, 12, 9, 2])
  expect(highlights(result.turns[1][1].changes)).toBe('2 deals · 1 line')
  expect(result.transfers.map((t) => [t.other, t.amount])).toEqual([
    ['other', -1000],
    ['bank', -500],
    ['other', 4000],
  ])
  expect(recap(room, 'me', true).paid).toBe(3500)
})

it('uses committed results even if the plot has since been retired', () => {
  const room = {
    turn: 3,
    strikes: [],
    activity: [
      row(2, 'other', { kind: 'drill', siteId: 'x', discovery: 'medium' }),
      row(2, 'other', { kind: 'drill', siteId: 'y', discovery: 'dry' }),
      row(2, 'other', { kind: 'drill', siteId: 'z', discovery: 'deep' }),
    ],
  }
  const result = recap(room, 'me', false)
  expect(highlights(result.turns[0][1].changes)).toBe('2 oil · 1 dry')
  expect(result).toMatchObject({ oil: 2, dry: 1, unknown: 0, transfers: [] })
})

it('shows available history on older saves without guessing missing drilling results', () => {
  const result = recap(
    {
      turn: 5,
      strikes: [{ siteId: 'x', outcome: 'shallow', cost: 2000, seatId: 'me', at: 3 }],
      activity: [
        row(3, 'me', { kind: 'drill', siteId: 'x' }),
        row(4, 'other', { kind: 'drill', siteId: 'y', text: 'Oil' }),
        row(5, 'me', { kind: 'turn' }),
      ],
    },
    'me',
    false,
  )
  expect(result).toMatchObject({ previous: undefined, oil: 1, dry: 0, unknown: 1 })
  expect(result.turns).toHaveLength(3)
})

it('outlines every changed endpoint while payment links only locate their route', () => {
  const result = recap(
    {
      turn: 3,
      strikes: [],
      activity: [
        row(1, 'me', { beginsTurn: true, kind: 'land', plot: 1 }),
        row(2, 'other', { kind: 'fire', relatedPlots: [9, 6] }),
        row(2, 'other', { kind: 'pipe', plot: 6, relatedPlots: [7] }),
        row(3, 'me', { beginsTurn: true, kind: 'payment', plot: 4, relatedPlots: [5] }),
        row(3, 'me', { kind: 'survey', text: 'Plot 8' }),
      ],
    },
    'me',
    false,
  )
  expect(changedPlots(result.turns)).toEqual([6, 7, 9])
  expect(locations(result.turns[0][1].rows[0])).toEqual([4, 5])
})

it('keeps the last skip separate from the next human bill in the same revision', () => {
  const activity = [
    row(2, 'bot', { revision: 3 }),
    row(4, 'bot', { revision: 8, kind: 'card' }),
    row(4, 'bot', { revision: 9, kind: 'end' }),
    row(5, 'me', { revision: 9, beginsTurn: true, kind: 'payment' }),
    row(6, 'bot', { revision: 12 }),
  ]
  const room = {
    seats: [{ id: 'me' }, { id: 'bot', bot: 'medium' as const }],
    activity,
    lastSkip: { firstTurn: 4, stoppedTurn: 5, from: 8, through: 9 },
  }
  expect(skippedRows(room)).toEqual(activity.slice(1, 3))
  expect(skippedRows({ ...room, lastSkip: undefined })).toEqual([])
  expect(skippedRows({ ...room, skipping: true })).toEqual([])
  expect(skippedRows({ ...room, activity: undefined })).toEqual([])
})

it('links an old payment to a unique personal invoice only', () => {
  const entry = row(7, 'me', { payments: [{ from: 'me', to: 'a', category: 'payment', amount: 4000 }] })
  const invoice = {
    sequence: 1,
    turn: 7,
    revision: 7,
    category: 'payment' as const,
    counterparty: 'a',
    fromPlot: 1,
    plot: 2,
    wells: 4,
    rate: 1000,
    count: 1,
    amount: -4000,
    balance: 5000,
  }
  const room = { turn: 7, activity: [entry], strikes: [], ledger: [invoice] }
  expect(recap(room, 'me', true).transfers[0].route).toMatchObject({ fromPlot: 1, plot: 2, rate: 1000 })
  expect(entry.payments[0].fromPlot).toBeUndefined()
  room.ledger.push({ ...invoice, sequence: 2, fromPlot: 3 })
  expect(recap(room, 'me', true).transfers[0].route).toBeUndefined()
})
