import { it, expect } from 'vitest'
import { presetConfig } from '../packages/config/src/index'
import { scenarios, simulate, summary } from '../tools/simulate'
it('reproduces roster, money, deck and play outcomes on a shorter-than-capacity table', () => {
  const config = { ...presetConfig('expanded'), victory: 'rounds' as const, target: 2 }
  const play = () => simulate({ name: 'sample', players: 7, config }, 31)
  const a = play(),
    b = play()
  expect({ ...a, cpuMs: 0 }).toEqual({ ...b, cpuMs: 0 })
  expect(a).toMatchObject({
    turns: 14,
    rounds: 2,
    reason: 'rounds',
    stalled: 0,
    moneyErrors: 0,
    deckErrors: 0,
    invalidBoard: 0,
    rejected: 0,
  })
  expect(a.seats.every((s) => s.turns === 2)).toBe(true)
  expect(a.bank + a.seats.reduce((total, s) => total + s.cash, 0)).toBe(1211000)
  expect(summary([a, b])).toMatchObject({ runs: 2, rounds: 2, turns: 14 })
})
it('builds the complete baseline and the paired land sale comparisons', () => {
  expect(scenarios('matrix')).toHaveLength(576)
  expect(scenarios('comparison').map((s) => s.config.purchasePercent)).toEqual([21.875, 30, 40, 50])
  expect(scenarios('events').at(-1)?.config.expansion).toBe(true)
})
it('applies the configured timeouts rather than sending decisions after the deadline', () => {
  const row = simulate(
    {
      name: 'limited',
      players: 4,
      config: { ...presetConfig('expanded'), turnSeconds: 10, victory: 'rounds', target: 1 },
      seconds: 10,
    },
    5,
  )
  expect(row).toMatchObject({ stalled: 0, rejected: 0, reason: 'rounds', turns: 4 })
})

it('runs mixed tables through real negotiations and declines offers when a reply arrives too late', () => {
  const mixed = scenarios('negotiators')
  expect(mixed.map((s) => s.players)).toEqual([2, 6, 12])
  const pacing = scenarios('offer-pacing')
  expect(pacing.map((s) => s.config.offerInterval)).toEqual([1, 2, 3, 4])
  expect(pacing[0].config).toEqual({ ...mixed[2].config, offerInterval: 1 })
  const active = simulate(mixed[0], 2)
  expect(active.deals).toBeGreaterThan(0)
  const late = simulate({ ...mixed[0], seconds: 50 }, 2)
  expect(late.expiredOffers).toBeGreaterThan(0)
  expect(late.deals).toBe(0)
  for (const result of [active, late])
    expect(result).toMatchObject({ stalled: 0, rejected: 0, moneyErrors: 0, deckErrors: 0 })
})
