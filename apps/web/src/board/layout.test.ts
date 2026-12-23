import { expect, test } from 'vitest'
import { colours, contains, plots } from '@king/config'
import type { Seat, Strike } from '@king/protocol'
import { layout } from './layout'

function seat(colour: Seat['colour'], plots: number[]): Seat {
  return {
    colour,
    id: colour,
    name: colour,
    cash: null,
    ready: true,
    connected: true,
    plots,
    eliminated: false,
    unpaid: 0,
  }
}
function strike(siteId: string): Strike {
  return { seatId: 'red', siteId, at: 1, cost: 6000, outcome: 'deep' }
}
const developed = {
  seats: [seat('red', [1, 2]), seat('blue', [9, 10])],
  pipes: [
    { id: 'a', from: 1, to: 9 },
    { id: 'b', from: 1, to: 9 },
  ],
  strikes: [
    ...['1-01', '1-02', '1-03', '1-04', '1-05'].map(strike),
    { ...strike('1-06'), capped: true },
    { ...strike('9-01'), outcome: 'dry' as const },
  ],
}

test('each untouched plot keeps its shed and only the revealing drill is hidden', () => {
  const { sheds, pieces } = layout(developed, '9-01')
  expect(sheds.map((s) => s.plot)).toEqual([2, 10])
  expect(pieces).toHaveLength(6)
  expect(pieces.filter((p) => p.capped).map((p) => p.id)).toEqual(['1-06'])
  expect(
    layout(developed)
      .pieces.filter((p) => p.capped)
      .map((p) => p.id),
  ).toEqual(['1-06', '9-01'])
})

test('an ownership transfer recolours all pieces and leaves idle bars in place', () => {
  const before = layout(developed)
  const transferred = { ...developed, seats: [seat('red', [2]), seat('blue', [9, 10, 1])] }
  const after = layout(transferred)
  expect(after.pieces.every((p) => p.colour === colours.blue)).toBe(true)
  expect(before.bars).toHaveLength(2)
  expect(before.bars[0].a).not.toEqual(before.bars[1].a)
  before.bars.forEach((bar, i) => {
    expect(bar.idle).toBe(false)
    expect(contains(plots[0].polygon, bar.a)).toBe(true)
    expect(contains(plots[8].polygon, bar.b)).toBe(true)
    expect(after.bars[i]).toEqual({ ...bar, idle: true, colour: colours.blue })
  })
})
