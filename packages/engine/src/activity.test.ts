import { expect, test } from 'vitest'
import type { Frame, Standing } from '@king/protocol'
import { places } from './activity'
import { openRoom, upgrade } from './state'

function standing(seatId: string, cash: number, eliminated = false): Standing {
  return {
    seatId,
    cash,
    eliminated,
    land: 0,
    plots: 0,
    wells: 0,
    pipes: 0,
    netPipes: 0,
    assets: 0,
    unpaid: 0,
  }
}

function frame(revision: number, ...players: Standing[]): Frame {
  return { turn: revision, revision, event: 'Result', bank: 0, players }
}

test('places include unpaid income and rank bankrupt companies by exit order', () => {
  const a = standing('a', 20000)
  const b = { ...standing('b', 5000), assets: 10000, unpaid: 6000 }
  const c = standing('c', 0, true)
  const d = { ...standing('d', 0, true), assets: 45000 }
  const history = [frame(12, a, b, standing('c', 5000), d), frame(18, a, b, c, d)]
  expect(places({ reason: 'bank', winners: ['b'], history })).toEqual({ a: 2, b: 1, c: 3, d: 4 })
})

test('a saved report without places recovers shared ranks without changing its winners', () => {
  const { game } = openRoom('ABC234', false)
  game.phase = 'finished'
  game.report = {
    reason: 'bank',
    winners: ['a', 'b'],
    history: [frame(7, standing('a', 20000), standing('b', 20000), standing('c', 10000))],
  }
  expect(upgrade(game).report).toMatchObject({ places: { a: 1, b: 1, c: 3 }, winners: ['a', 'b'] })
})
