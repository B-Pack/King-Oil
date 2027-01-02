import { expect, it } from 'vitest'
import { presetConfig } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { lineForecast, pipelineTotals, refineryForecast } from './forecast'
import { effectLabels } from '../board/Regions'

const config = presetConfig('sandbox')
function room(): Snapshot {
  return {
    code: 'ABCDEF',
    config,
    publicCash: false,
    turn: 2,
    phase: 'draw',
    active: 'a',
    revision: 1,
    closed: [],
    ledger: [],
    strikes: [],
    events: [],
    card: null,
    remaining: 0,
    bank: 186000,
    paused: false,
    debt: null,
    hold: null,
    offer: null,
    pipes: [],
    auction: null,
    report: null,
    plotCount: 9,
    seats: ['a', 'b'].map((id, i) => ({
      id,
      name: 'Seat ' + id,
      ready: true,
      connected: true,
      colour: i ? 'red' : 'sky',
      plots: [i + 1],
      cash: i ? null : 80000,
      eliminated: false,
      unpaid: 0,
    })),
  }
}

it('compares additional line payments after a discount expires without changing the game', () => {
  const r = room()
  r.config = { ...config, agreements: true }
  r.pipes.push({ id: 'first', from: 1, to: 2 })
  r.contracts = [{ from: 1, to: 2, count: 1 }]
  r.strikes.push({ siteId: '2-01', seatId: 'b', outcome: 'deep', at: 1, cost: 6000 })
  const original = structuredClone(r)
  expect(lineForecast(r, 'a', 1, 2, 0)).toMatchObject({
    income: 3000,
    bills: 0,
    projected: 2500,
    old: { contracted: true },
  })
  expect(lineForecast(r, 'a', 1, 2, 1)?.projected).toBe(5000)
  expect(r).toEqual(original)
})

it('keeps incoming bills separate from speculative production', () => {
  const r = room()
  r.seats[1].plots.push(3)
  r.pipes.push({ id: 'bill', from: 3, to: 1 })
  r.strikes.push({ siteId: '1-01', seatId: 'a', outcome: 'deep', at: 1, cost: 6000 })
  expect(lineForecast(r, 'a', 1, 2, 0)).toMatchObject({ income: 0, bills: 1000, projected: 0 })
  expect(lineForecast(r, 'a', 1, 2, 1)?.projected).toBe(1000)
})

it('counts the current turn and hides expired or non-timed events', () => {
  const r = room()
  r.modifiers = [
    { id: 'shortage', value: 25, region: 1, through: 3 },
    { id: 'crash', value: 20, through: 2 },
    { id: 'technology', value: 500, through: Number.MAX_SAFE_INTEGER },
  ]
  expect(effectLabels(r)).toEqual(['R2 +25% · 2 turns left', 'Global −20% · Final turn'])
  expect(effectLabels({ ...r, turn: 4 })).toEqual([])
})

it('previews auction income, charges and idle lines from the bidder’s perspective', () => {
  const r = room()
  r.seats.push({ ...r.seats[1], id: 'c', plots: [3], eliminated: true })
  for (const [from, to] of [
    [1, 3],
    [2, 3],
    [3, 2],
    [3, 2],
  ])
    r.pipes.push({ id: String(r.pipes.length), from, to })
  for (const n of [2, 3])
    r.strikes.push({ siteId: n + '-01', seatId: n === 2 ? 'b' : 'c', outcome: 'deep', at: 1, cost: 6000 })
  const before = structuredClone(r)
  expect(pipelineTotals(r, 'a')).toMatchObject({ income: 1000, expenses: 0 })
  expect(pipelineTotals(r, 'a', { plot: 3, buyer: 'a' })).toMatchObject({ income: 3000, expenses: 1000 })
  expect(r).toEqual(before)
})

it('counts newly served wells once and separates refinery payback from rival income', () => {
  const r = room()
  r.config = { ...presetConfig('tycoon'), refineries: true }
  r.seats[0].plots.push(3)
  for (const [from, to] of [
    [1, 3],
    [1, 3],
    [2, 1],
    [3, 4],
  ])
    r.pipes.push({ id: String(r.pipes.length), from, to })
  for (const n of [1, 2, 3])
    for (let i = 1; i <= 5; i++)
      r.strikes.push({
        siteId: n + '-0' + i,
        seatId: n === 2 ? 'b' : 'a',
        outcome: 'shallow',
        at: 1,
        cost: 2000,
      })
  expect(refineryForecast(r, 'a', 1)).toMatchObject({ bonus: 5000, draws: 3, others: [{ bonus: 2500 }] })
  r.plants = [2]
  expect(refineryForecast(r, 'a', 1)).toMatchObject({ bonus: 2500, draws: 6, others: [] })
})

it('previews new coverage, existing competitors and parallel lines without changing the field', () => {
  const r = room()
  r.config = { ...config, refineries: true }
  r.seats.push({ ...r.seats[1], id: 'c', plots: [3] })
  r.pipes = [{ id: 'competing', from: 3, to: 2 }]
  r.plants = [1]
  r.strikes = [{ siteId: '2-01', seatId: 'b', outcome: 'shallow', at: 1, cost: 2000 }]
  const before = structuredClone(r)
  const preview = lineForecast(r, 'a', 1, 2, 0)!
  expect(preview.competition).toMatchObject([{ source: 'c', amount: 1000 }])
  expect(preview.refinery).toMatchObject([
    { plot: 1, served: true, delta: 0 },
    { plot: 2, served: true, delta: 500 },
  ])
  expect(r).toEqual(before)
  r.pipes.push({ id: 'existing', from: 1, to: 2 })
  expect(lineForecast(r, 'a', 1, 2, 0)!.refinery.every((row) => row.delta === 0)).toBe(true)
})
