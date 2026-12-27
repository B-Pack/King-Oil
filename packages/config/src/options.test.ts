import { expect, it } from 'vitest'
import {
  inventory,
  boardFor,
  presetConfig,
  gamePlan,
  validateSetup,
  cardRegistry,
  originalPurchase,
  eventRegistry,
} from './index'
import { playerColours } from '@king/protocol'
it('matches the printed schedule and the unchanged Classic game for all original sizes', () => {
  const classic = presetConfig('classic')
  expect(originalPurchase).toBe(21.875)
  expect(cardRegistry.reduce((n, c) => n + c.quantity, 0)).toBe(32)
  expect(
    [1, 2, 3, 4, 0].map((max) =>
      [true, false].map((land) => inventory.filter((c) => c.max === max && c.purchase === land).length),
    ),
  ).toEqual([
    [2, 7],
    [2, 6],
    [2, 5],
    [1, 5],
    [0, 2],
  ])
  for (const n of [2, 3, 4])
    expect(gamePlan(classic, n)).toMatchObject({
      plotCount: 18,
      cards: inventory,
      supply: 692000,
      reserve: 692000 - n * 80000,
      errors: [],
    })
})
it('scales every supported roster deterministically without changing unrelated card properties', () => {
  expect(new Set(playerColours).size).toBe(12)
  const c = presetConfig('expanded')
  for (let n = 2; n <= 12; n++) {
    const plan = gamePlan(c, n)
    expect(plan.cards).toHaveLength(8 * n)
    expect(plan.cards.filter((x) => x.purchase)).toHaveLength(Math.round((7 * n) / 4))
    expect(plan.supply).toBe(173000 * n)
    expect(plan.plotCount).toBe(Math.round(4.5 * n))
    if (n === 12) expect(boardFor(plan).sites).toHaveLength(507)
    for (const purchasePercent of [0, 21.875, 30, 40, 50]) {
      const { cards } = gamePlan({ ...c, purchasePercent }, n)
      const rest = ({ kind, max, rate }: (typeof cards)[number]) => [kind, max, rate]
      expect(cards.map(rest)).toEqual(plan.cards.map(rest))
      expect(cards.filter((x) => x.purchase)).toHaveLength(Math.round((8 * n * purchasePercent) / 100))
      expect(cards.every((x) => !x.purchase || x.kind === 'royalty')).toBe(true)
    }
  }
  expect(gamePlan({ ...c, purchasePercent: 100 }, 12).warnings.join(' ')).toContain('eligible')
})
it('rejects invalid schemas, incompatible cards and funding shortfalls before room creation', () => {
  const c = presetConfig('sandbox')
  expect(validateSetup(JSON.parse(JSON.stringify({ config: c })))).toEqual({ config: c })
  for (const change of [
    { version: 2 },
    { supply: 900000 },
    { properties: 11 },
    { maxPlayers: 13 },
    { seed: 1 },
    { deck: 'custom', quantities: { bad: 3 } },
    { preset: 'classic' },
    { events: { boom: { enabled: true, quantity: 1, value: 25 } }, expansion: true },
  ]) {
    expect(() => validateSetup({ config: { ...c, ...change } })).toThrow()
  }
  const config = { ...c, expansion: true, market: true, surveys: true }
  for (const e of eventRegistry) config.events[e.id]!.enabled = true
  expect(gamePlan(validateSetup({ config }).config, 12).cards.filter((c) => c.kind === 'event')).toHaveLength(
    10,
  )
  expect(gamePlan({ ...config, expansion: false }, 12).cards).toEqual(gamePlan(c, 12).cards)
})

it('accepts the map shape choice and defaults saved setups without it to auto', () => {
  for (const mapShape of ['auto', 'rectangular', 'odd'] as const) {
    const c = presetConfig('expanded')
    expect(validateSetup({ config: { ...c, mapShape } }).config.mapShape).toBe(mapShape)
  }
  for (const preset of ['classic', 'expanded', 'tycoon', 'sandbox'] as const)
    expect(presetConfig(preset).mapShape).toBe('auto')
  const old = presetConfig('expanded')
  delete (old as Partial<typeof old>).mapShape
  expect(validateSetup({ config: old }).config.mapShape).toBe('auto')
  expect(() =>
    validateSetup({ config: { ...presetConfig('expanded'), mapShape: 'square' } }),
  ).toThrow()
})

it('starts Tycoon with one of each Wildcat event and leaves Classic and Expanded untouched', () => {
  const plan = gamePlan(presetConfig('tycoon'), 12)
  expect(plan.errors).toEqual([])
  expect(plan.cards).toHaveLength(106)
  expect(plan.cards.filter((c) => c.kind === 'event').map((c) => c.event)).toEqual(
    eventRegistry.map((e) => e.id),
  )
  for (const preset of ['classic', 'expanded', 'sandbox'] as const)
    expect(gamePlan(presetConfig(preset), 4).cards.some((c) => c.kind === 'event')).toBe(false)
})

it('limits whole portfolios to explicit experimental setups and preserves older imports', () => {
  for (const preset of ['classic', 'expanded', 'tycoon', 'sandbox'] as const) {
    const config = presetConfig(preset)
    expect(config.portfolios).toBeFalsy()
    delete config.portfolios
    expect(validateSetup({ config }).config.portfolios).toBeFalsy()
    config.portfolios = true
    if (preset === 'tycoon' || preset === 'sandbox') {
      expect(validateSetup({ config }).config.portfolios).toBe(true)
    } else expect(() => validateSetup({ config })).toThrow(/Tycoon/)
  }
})

it.each(['agreements', 'refineries'] as const)('requires a specific experimental opt-in for %s', (flag) => {
  for (const preset of ['classic', 'expanded', 'sandbox', 'tycoon'] as const) {
    const config = presetConfig(preset)
    expect(validateSetup({ config }).config[flag]).toBeFalsy()
    config[flag] = true
    if (preset === 'tycoon' || preset === 'sandbox') expect(validateSetup({ config }).config[flag]).toBe(true)
    else expect(() => validateSetup({ config })).toThrow(/Tycoon/)
  }
})
