import { expect, it } from 'vitest'
import type { LedgerRow, Seat } from '@king/protocol'
import { companyResults, plotResults, reserveRisk } from './economics'

const posting = (
  turn: number,
  category: LedgerRow['category'],
  amount: number,
  plot: number | null = null,
  fromPlot?: number,
): LedgerRow => ({
  turn,
  category,
  amount,
  plot,
  fromPlot,
  sequence: 1,
  revision: turn,
  counterparty: null,
  balance: 50000,
})
const company = {
  turn: 7,
  ledger: [
    posting(7, 'payment', 12000, 2, 1),
    posting(7, 'payment', -6000, 1, 2),
    posting(6, 'royalty', 36000),
    posting(5, 'drill', -14000, 1),
    posting(3, 'interest', -500),
    posting(3, 'loan', 5000),
    posting(3, 'gift', -1000),
    posting(2, 'survey', -1000, 1),
    posting(0, 'land', -8000, 1),
    posting(0, 'land', -12000, 2),
    posting(0, 'allocation', 80000),
  ],
  finance: { worth: [], production: [{ plot: 1, turn: 6, revision: 6, amount: 36000 }] },
}

it('counts one royalty split and groups each plot’s own signed payments in turn order', () => {
  const plot = plotResults(company, 1)
  expect(plot).toMatchObject({
    income: 48000,
    expenses: 28000,
    net: 20000,
    points: [0, -8000, -22000, 14000, 20000],
  })
  expect(plot.roi).toBeCloseTo(71.43)
  expect(plot.groups.get('Pipeline receipts')).toBe(12000)
  expect(plot.groups.get('Pipeline charges')).toBe(-6000)
  expect(plotResults(company, 2)).toMatchObject({ income: 0, expenses: 12000, roi: -100 })
})

it('separates recent activity, interest and company overhead from funding, setup and gifts', () => {
  const results = companyResults(company, [1, 2])
  expect(results.overall).toMatchObject({ income: 48000, expenses: 41500, net: 6500 })
  expect(results.recent.net).toBe(27500)
  expect(results.overall.roi).toBeCloseTo(15.66)
  expect(results.ranking).toEqual([
    { plot: 1, net: 20000 },
    { plot: 2, net: -12000 },
  ])
  expect(companyResults(company, [2]).ranking).toHaveLength(1)
  expect(companyResults({ ...company, ledger: [] }, []).overall.roi).toBeNull()
})

it('marks missing legacy production or indivisible portfolio prices without inventing ROI or rankings', () => {
  for (const save of [
    { ...company, finance: undefined },
    { ...company, finance: { ...company.finance, incomplete: true } },
    { ...company, ledger: [...company.ledger, posting(7, 'trade', -5000)] },
  ]) {
    expect(plotResults(save, 1)).toMatchObject({ partial: true, roi: null })
    expect(companyResults(save, [1, 2]).ranking).toEqual([])
  }
})

function seat(id: string, plot: number, cash: number | null): Seat {
  return {
    id,
    name: id,
    cash,
    plots: [plot],
    colour: 'red',
    ready: true,
    connected: true,
    eliminated: false,
    unpaid: 0,
  }
}
const me = seat('a', 1, 5000)
const table: Parameters<typeof reserveRisk>[0] = {
  active: 'a',
  turn: 2,
  phase: 'draw',
  hold: null,
  debt: null,
  seats: [me, seat('b', 2, null)],
  strikes: [1, 2].map((plot) => ({
    siteId: plot + '-01',
    seatId: plot === 1 ? 'a' : 'b',
    at: 1,
    outcome: 'shallow',
    cost: 2000,
  })),
  pipes: [],
}

it('distinguishes thin reserves, forecast risk, mandatory shortfalls and actual unpaid debt', () => {
  expect(reserveRisk(table, me)?.label).toBe('Low reserves')
  const bills = { ...table, pipes: [{ from: 2, to: 1, id: 'pay' }] }
  expect(reserveRisk(bills, me)).toMatchObject({ label: 'At risk', left: 4000 })
  expect(reserveRisk(bills, { ...me, cash: 7000 })).toBeUndefined()
  const loans = [{ borrower: 'a', lender: 'bank', principal: 40000 }]
  expect(reserveRisk({ ...bills, loans }, me)).toMatchObject({ label: 'Critical', short: 1200 })
  expect(reserveRisk({ ...table, phase: 'fine' }, me)).toMatchObject({ label: 'Critical', reason: 'fine' })
  const debt = { amount: 6000, category: 'drill' as const, plot: 1, to: 'bank' }
  expect(reserveRisk({ ...table, debt, phase: 'debt' }, me)).toMatchObject({
    label: 'Bankruptcy imminent',
    short: 1000,
  })
  expect(reserveRisk({ ...table, debt, active: 'b' }, me)?.label).toBe('Low reserves')
  expect(reserveRisk(table, { ...me, cash: null })).toBeUndefined()
  expect(reserveRisk({ ...table, phase: 'finished' }, me)).toBeUndefined()
})

it('budgets for one dry hole using only the company’s own technology discount', () => {
  const technology = { id: 'technology' as const, value: 2000, through: 1000, seatId: me.id }
  const discounted = { ...table, modifiers: [technology] }
  expect(reserveRisk(discounted, me)).toBeUndefined()
  expect(reserveRisk(discounted, { ...me, cash: 3000 })).toMatchObject({ reserve: 4000 })
  expect(reserveRisk({ ...table, modifiers: [{ ...technology, seatId: 'b' }] }, me)).toMatchObject({
    reserve: 6000,
  })
})
