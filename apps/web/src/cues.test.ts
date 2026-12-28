import { expect, it } from 'vitest'
import type { Snapshot, Hold } from '@king/protocol'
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
it('aligns the effect with the drill midpoint and never sounds a dry cap for a strike', () => {
  const state = game('drill')
  expect(cues(state, 5000, false)[1]).toMatchObject({ clip: 'cap', delay: 2.5 })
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
