import { expect, test } from 'vitest'
import { boardFor } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { decisionKey, matches, plotFacts, plotFrame, type Chart } from './navigation'
import { locate } from './usePlan'

test('framing keeps the entire outline in view across board sizes and both expansion shapes', () => {
  for (const plotCount of [7, 12, 27, 36, 54, 81])
    for (const terrain of [undefined, 0, 47]) {
      const board = boardFor({ plotCount, terrain })
      for (const p of board.plots) {
        const camera = plotFrame(p)
        const plan = locate(board, { filter: 'all', plot: p.id })
        for (const { x, y, span } of [camera, plan]) {
          expect(p.polygon.every(([a, b]) => Math.abs(a - x) < span / 2 && Math.abs(b - y) < span / 2)).toBe(
            true,
          )
        }
      }
    }
})

const room: Chart = {
  plotCount: 54,
  terrain: 47,
  seats: [{ id: 'a', colour: 'blue', plots: [1, 19] }],
  closed: [54],
  pipes: [
    { from: 19, to: 20, id: 'a' },
    { from: 18, to: 19, id: 'b' },
    { from: 1, to: 2, id: 'c' },
  ],
  plants: [19],
  modifiers: [{ id: 'moratorium', value: 0, through: 8, region: 1 }],
  strikes: [
    { siteId: '19-01', outcome: 'deep' },
    { siteId: '19-02', outcome: 'shallow', capped: true },
    { siteId: '19-03', outcome: 'dry' },
    { siteId: '1-01', outcome: 'medium' },
  ],
}

test('plot details count only public discoveries and apply regional effects by number', () => {
  expect(plotFacts(room, 19)).toEqual({
    region: 1,
    producing: 1,
    remaining: 9,
    sites: 12,
    pipes: 2,
    plant: true,
    blocked: true,
    closed: false,
  })
  expect(plotFacts(room, 1)).toMatchObject({ blocked: false, producing: 1, region: 0 })
  expect(matches(room, 54, 'vacant')).toBe(false)
  expect(matches(room, 54, 'closed')).toBe(true)
  expect(matches(room, 19, 'a')).toBe(true)
  const projected = { ...room, surveys: [{ plot: 19, message: 'private' }], maxBid: 4000 }
  expect(plotFacts(projected, 19)).toEqual(plotFacts(room, 19))
})

test('new decisions close the overview while unrelated moves keep it open', () => {
  const live = { ...room, active: 'a', phase: 'end', code: 'ROOM', turn: 7 } as Snapshot
  const waiting = decisionKey(live, 'b')
  live.active = 'c'
  expect(decisionKey(live, 'b')).toBe(waiting)
  live.active = 'b'
  expect(decisionKey(live, 'b')).not.toBe(waiting)
  live.active = null
  live.auction = {
    bidder: 'b',
    index: 0,
    lots: [1],
    bid: 0,
    leader: null,
    passed: [],
    deadline: 500,
    pausedAt: null,
  }
  expect(decisionKey(live, 'b')).not.toBe(waiting)
  live.auction = null
  live.offer = { by: 'a', seller: 'a', buyer: 'b', plot: 19, price: 10000 }
  expect(decisionKey(live, 'b')).not.toBe(waiting)
  live.offer = null
  live.phase = 'finished'
  expect(decisionKey(live, 'b')).not.toBe(waiting)
})
