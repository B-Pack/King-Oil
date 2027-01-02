import { expect, it } from 'vitest'
import type { Snapshot, Hold } from '@king/protocol'
import { plungerHeight, strikePoint } from './plunger'
import { cues, newTrade } from './cues'

const game = (kind: Hold['kind']) =>
  ({ phase: 'draw', hold: { kind }, strikes: [{ outcome: 'dry' }] }) as Snapshot
it('covers all the shared reveals, with no sound when paused or skipping', () => {
  for (const kind of [
    'drawOrder',
    'land',
    'card',
    'drill',
    'fire',
    'payment',
    'pipe',
    'sale',
    'lot',
    'retire',
    'fee',
  ] as const) {
    const state = game(kind)
    expect(cues(state, 5000, false).length).toBeGreaterThan(0)
    expect(cues({ ...state, paused: true }, 5000, false)).toEqual([])
    expect(cues({ ...state, skipping: true }, 5000, false)).toEqual([])
  }
})
it('aligns the effect with the drill midpoint and never sounds the dry air release for a strike', () => {
  const state = game('drill')
  expect(cues(state, 5000, false)[1]).toMatchObject({ clip: 'air', delay: 2.5 })
  expect(cues(state, 1800, false)[1]).toMatchObject({ clip: 'air', delay: 0.9 })
  expect(cues(state, 5000, true)).toEqual([{ clip: 'air', delay: 0, rate: 1 }])
  state.strikes[0].outcome = 'deep'
  expect(cues(state, 1800, false)[1]).toMatchObject({ clip: 'oil', delay: 0.9 })
  expect(cues(state, 5000, true).map((c) => c.clip)).toEqual(['oil'])
})

it('announces new offers and counters, without replaying the jingle on reconnect or presence updates', () => {
  const room = { ...game('land'), code: 'ROOM', hold: null }
  const offered = { ...room, tradeNotice: { from: 'a', to: 'b' } }
  const countered = { ...room, tradeNotice: { from: 'b', to: 'a' } }
  expect(newTrade(offered, room)).toBe(true)
  expect(newTrade(countered, offered)).toBe(true)
  expect(newTrade(countered, null)).toBe(false)
  expect(newTrade(countered, { ...countered, revision: 12 })).toBe(false)
  expect(newTrade(room, offered)).toBe(false)
  expect(cues(offered, 5000, true).map((s) => s.clip)).toEqual(['trade', 'bell'])
  expect(cues({ ...offered, paused: true }, 5000, true)).toEqual([])
})

it.each([
  ['shallow', 3],
  ['medium', 2],
  ['deep', 1],
  ['dry', 0],
] as const)('drops completely before revealing %s', (outcome, count) => {
  expect(plungerHeight(0.33, outcome)).toBe(3)
  expect(plungerHeight(0.395, outcome)).toBeCloseTo(1.5)
  expect(plungerHeight(0.46, outcome)).toBe(0)
  expect(plungerHeight(strikePoint, outcome)).toBe(0)
  expect(plungerHeight(strikePoint + 0.0475, outcome)).toBeCloseTo(count * 0.875)
  expect(plungerHeight(0.6, outcome)).toBe(count)
  expect(plungerHeight(0.75, outcome)).toBe(count)
})

it('distinguishes large personal credits and debits without using other companies’ balances', () => {
  const room = { ...game('payment'), revision: 14 }
  function cue(amount: number, revision = 14) {
    const row = {
      revision,
      amount,
      category: 'payment' as const,
      sequence: 1,
      turn: 4,
      counterparty: 'a',
      plot: 5,
      balance: 35000,
    }
    return cues({ ...room, ledger: [row, { ...row, amount: 80000, category: 'allocation' }] }, 5000, false)
  }
  expect(cue(10000).map((s) => s.clip)).toEqual(['cash', 'bell'])
  expect(cue(-10000).map((s) => s.clip)).toEqual(['cash', 'gavel'])
  expect(cue(9999)).toEqual(cues(room, 5000, false))
  expect(cue(-50000, 13)).toEqual(cues(room, 5000, false))
})
