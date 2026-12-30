import { expect, it } from 'vitest'
import { boardFor, pipeSegment } from '@king/config'
import type { Activity, Snapshot } from '@king/protocol'
import { actionFocus, buildFraction, construction, latestAction, transfers } from './scene'

function room() {
  return {
    active: 'a',
    seats: [
      { id: 'a', plots: [1], bot: 'medium' },
      { id: 'b', plots: [9] },
    ],
    hold: { kind: 'pipe', plot: 1, at: 345 },
    pipes: [
      { from: 1, to: 9, id: 'p1' },
      { from: 1, to: 9, id: 'p2' },
    ],
  } as Snapshot
}
it('follows only the new parallel line, from the correct end of the shared edge', () => {
  const game = room()
  const segment = pipeSegment(1, 9, 1)!
  expect(construction(game)).toEqual({ key: '1-9-1', at: 345, segment })
  const [[x, y], [u, v]] = segment
  expect(actionFocus(game)).toMatchObject({ x: (x + u) / 2, y: (y + v) / 2, at: 345 })
  expect(buildFraction(-10)).toBe(0)
  expect(buildFraction(730)).toBeCloseTo(0.5)
  expect(buildFraction(5000)).toBe(1)
  game.hold = null
  expect(construction(game)).toBeUndefined()
})
it('keeps the camera still for private decisions, human actions, pauses, fast turns and skipping', () => {
  const game = room()
  for (const changes of [
    { paused: true },
    { skipping: true },
    { botSpeed: 'fast' as const },
    { active: 'b' },
    { hold: null },
  ])
    expect(actionFocus({ ...game, ...changes })).toBeUndefined()
  game.hold!.kind = 'land'
  for (const size of [18, 54, 81]) {
    const options = size === 18 ? {} : { plotCount: size, terrain: 42 }
    const focus = actionFocus({ ...game, ...options })!
    const { polygon } = boardFor(options).plots[0]
    expect(
      polygon.every(
        ([x, y]) => Math.abs(x - focus.x) < focus.span / 2 && Math.abs(y - focus.y) < focus.span / 2,
      ),
    ).toBe(true)
  }
  delete game.seats[0].bot
  expect(actionFocus(game)).toBeUndefined()
})
it('respects server redaction and keeps the bankruptcy visible across a turn boundary', () => {
  const game = room()
  const failed: Activity = {
    kind: 'bankruptcy',
    revision: 5,
    seatId: 'a',
    at: 9000,
    turn: 8,
    text: 'Ada declared bankruptcy.',
    payments: [],
  }
  const next: Activity = { ...failed, kind: 'turn', seatId: 'b', turn: 9, text: 'Bo begins turn 9.' }
  game.activity = [failed, next]
  expect(latestAction(game)).toBe(failed)
  expect(transfers(failed)).toEqual([])
  next.revision++
  expect(latestAction(game)).toBe(next)
})
it('groups visible payments without netting, changing direction or touching the original feed', () => {
  const row = { from: 'a', to: 'b', category: 'payment' as const, amount: 3000 }
  const reverse = { ...row, from: 'b', to: 'a' }
  const second = { ...row, to: 'c' }
  const entry: Activity = {
    kind: 'payment',
    revision: 6,
    seatId: 'a',
    at: 9500,
    turn: 9,
    text: 'Settled.',
    payments: [row, row, reverse, second],
  }
  expect(transfers(entry)).toEqual([{ ...row, amount: 6000 }, reverse, second])
  expect(row.amount).toBe(3000)
})
