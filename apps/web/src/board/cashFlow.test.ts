import { expect, it } from 'vitest'
import type { Snapshot, Activity } from '@king/protocol'
import { boardFor, pipeSegment } from '@king/config'
import { liveFlows, routeFlow, cashTags } from './cashFlow'
import { locate } from './usePlan'
import { plotFrame } from './navigation'

const bill = { category: 'payment' as const, fromPlot: 1, plot: 2, from: 'b', to: 'a', amount: 3000 }
const entry: Activity = {
  seatId: 'b',
  revision: 5,
  turn: 2,
  kind: 'payment',
  at: 1234,
  payments: [bill],
  text: '',
}
const room: Snapshot = {
  code: 'FLOW01',
  turn: 2,
  revision: 5,
  phase: 'draw',
  active: 'b',
  paused: false,
  publicCash: false,
  bank: 500000,
  ledger: [],
  report: null,
  hold: null,
  remaining: 0,
  card: null,
  closed: [],
  debt: null,
  offer: null,
  auction: null,
  events: [],
  strikes: [],
  activity: [entry],
  seats: ['a', 'b'].map((id, i) => ({
    id,
    name: i ? 'Beau' : 'Alice',
    plots: [i + 1],
    colour: i ? 'red' : 'blue',
    cash: null,
    connected: true,
    ready: true,
    eliminated: false,
    unpaid: 0,
  })),
  pipes: [],
}

it('points from payer to receiver after a sale or removal and separates planning from payment', () => {
  const line = routeFlow(room, { from: 1, to: 2, amount: -3000 })!
  expect(line.payer.point).toEqual(boardFor(room).plots[1].label)
  expect(line.receiver.point).toEqual(boardFor(room).plots[0].label)
  const [[x, y], [u, v]] = pipeSegment(1, 2, 0, room)!
  expect(line.crossing).toEqual([(x + u) / 2, (y + v) / 2])
  expect(cashTags([line])).toMatchObject([
    { title: 'Plot 2', label: '−$3,000' },
    { title: 'Plot 1', label: '+$3,000' },
  ])
  expect(cashTags([{ ...line, amount: 0 }], true).map((t) => t.label)).toEqual(['Target', 'Source'])
  expect(routeFlow(room, { from: 1, to: 18, amount: 10 })).toBeUndefined()
  expect(routeFlow(room, { from: 1, to: 88, amount: 10 })).toBeUndefined()
})

it('previews the future parallel bar and keeps both labels legible on nearby plots', () => {
  const planned = routeFlow(room, { from: 1, to: 2, count: 2, planned: true, amount: 9000 })!
  const [[x, y], [u, v]] = pipeSegment(1, 2, 1, room)!
  expect(planned.crossing).toEqual([(x + u) / 2, (y + v) / 2])
  const pair = routeFlow(room, { from: 14, to: 15, amount: 3000 })!
  expect(pair.payer.below).not.toBe(pair.receiver.below)
})

it('counts only paid invoices from the committed feed and groups badges for a shared payer', () => {
  const invisible = { ...entry, revision: 4, payments: [{ ...bill, amount: 40000 }] }
  const next = { ...entry, payments: [{ ...bill, amount: 5000 }] }
  const state = { ...room, activity: [invisible, entry, next] }
  const flows = liveFlows(state)
  expect(flows).toHaveLength(2)
  expect(cashTags(flows).map((t) => t.label)).toEqual(['−$8,000', '+$8,000'])
  expect(liveFlows({ ...room, paused: true })).toEqual([])
  expect(liveFlows({ ...room, skipping: true })).toEqual([])
  expect(
    liveFlows({
      ...room,
      activity: [{ ...entry, payments: [] }],
      pipelineBills: [{ ...bill, category: 'payment' }],
    }),
  ).toEqual([])
})

it('labels a company-level receipt without duplicating it across holdings', () => {
  const royalty = { from: 'bank', to: 'a', category: 'royalty' as const, amount: 27000 }
  const flows = liveFlows({ ...room, activity: [{ ...entry, kind: 'card', payments: [royalty] }] })
  expect(cashTags(flows)).toMatchObject([{ title: 'Alice', label: '+$27,000' }])
})

it('frames both route endpoints on Classic, rectangular and irregular fields', () => {
  for (const options of [{}, { plotCount: 54 }, { plotCount: 81, terrain: 21 }]) {
    const board = boardFor(options)
    for (const { a, b } of board.edges) {
      const start = board.plots[a - 1],
        end = board.plots[b - 1]
      const route = { from: a, to: b, amount: 3000 }
      const svg = locate(board, { filter: 'all', plot: a, route })
      for (const { x, y, span } of [plotFrame(start, end), svg])
        expect(
          [...start.polygon, ...end.polygon].every(
            ([u, v]) => Math.max(Math.abs(x - u), Math.abs(y - v)) < span / 2,
          ),
        ).toBe(true)
    }
  }
})
