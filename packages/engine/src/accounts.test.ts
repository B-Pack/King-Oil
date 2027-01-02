import { expect, it } from 'vitest'
import { propertyFlows } from '@king/config'
import type { Frame, LedgerRow, Standing } from '@king/protocol'
import { auctionProduction, companyFinance, financialAwards } from './accounts'
import { recordProduction } from './events'
import { openRoom } from './state'

function posting(
  category: LedgerRow['category'],
  amount: number,
  plot: number | null,
  fromPlot?: number,
): LedgerRow {
  return {
    turn: 1,
    revision: 1,
    sequence: 1,
    balance: 5000,
    counterparty: 'bank',
    category,
    amount,
    plot,
    fromPlot,
  }
}

it('attributes construction, both sides of each route and per-plot royalties without duplicating the receipt', () => {
  const postings = [
    posting('land', -10000, 1),
    posting('drill', -4000, 1),
    posting('auction', -500, 2),
    posting('refinery', -15000, 1),
    posting('pipeline', -25000, 2, 1),
    posting('contract', 2000, 2, 1),
    posting('payment', 1000, 2, 1),
    posting('payment', -1000, 4, 3),
    posting('contract', -2000, 4, 3),
    posting('trade', 15000, 4),
    posting('trade', -9000, null),
    posting('royalty', 4000, null),
    posting('survey', -1000, 1),
  ]
  const flows = propertyFlows(postings, [
    { turn: 1, plot: 1, amount: 3000 },
    { turn: 1, plot: 2, amount: 1000 },
  ])
  expect(flows.map(({ plot, amount }) => [plot, amount])).toEqual([
    [1, -10000],
    [1, -4000],
    [2, -500],
    [1, -15000],
    [1, -25000],
    [1, 2000],
    [1, 1000],
    [4, -1000],
    [4, -2000],
    [4, 15000],
    [1, 3000],
    [2, 1000],
  ])
})

it('allocates shortfalls deterministically, keeps the private split apart from the public lot total, and marks old saves', () => {
  const { game } = openRoom('FUNDS1', false)
  game.productionBook = { rows: [] }
  game.auction = { lots: [1, 2], index: 0, bid: 0, leader: null, passed: [], deadline: 1, pausedAt: null }
  const prior = game.productionBook
  const shares = [
    { plot: 2, weight: 100000 },
    { plot: 1, weight: 100000 },
  ]
  recordProduction(game, 'a', 3, shares)
  recordProduction(game, 'b', 100, [{ plot: 1, weight: 10000 }])
  expect(prior.rows).toEqual([])
  expect(companyFinance(game, 'a').production).toEqual([
    { turn: 0, revision: 1, plot: 1, amount: 2 },
    { turn: 0, revision: 1, plot: 2, amount: 1 },
  ])
  expect(auctionProduction(game)).toBe(102)
  game.auction.index++
  expect(auctionProduction(game)).toBe(1)
  delete game.productionBook
  expect(auctionProduction(game)).toBeUndefined()
  recordProduction(game, 'b', 100, shares)
  expect(companyFinance(game, 'b').incomplete).toBe(true)
  expect(auctionProduction(game)).toBeUndefined()
})

function standing(seatId: string, cash: number): Standing {
  return {
    seatId,
    cash,
    assets: 5000,
    unpaid: 1000,
    pipes: 0,
    netPipes: 0,
    land: 0,
    plots: 0,
    wells: 2,
    eliminated: false,
  }
}
function point(turn: number, revision: number, a: number, b: number): Frame {
  return { turn, revision, players: [standing('a', a), standing('b', b)], bank: 100, event: 'settled' }
}

it('awards all eight distinctions, credits a sold well to its owner at fire time and preserves ties and scoring', () => {
  const { game } = openRoom('FUNDS2', false)
  const first = point(0, 1, 20000, 20000)
  first.board = {
    owners: [
      [1, 'a'],
      [2, 'b'],
    ],
  }
  const sale = point(1, 2, 18000, 5000)
  sale.board = { owners: [[1, 'b']] }
  sale.drills = [{ seatId: 'a', outcome: 'dry' }]
  const last = point(1, 3, 21000, 12000)
  last.board = { strikes: [{ siteId: '1-01', outcome: 'medium', capped: true }] }
  game.history = [first, sale, last]
  game.productionBook = { rows: [{ plot: 1, seatId: 'a', amount: 9000, turn: 1, revision: 2 }] }
  game.report = { history: game.history, reason: 'bank', winners: ['a'] }
  expect(companyFinance(game, 'a').worth).toEqual([
    { turn: 0, value: 26000 },
    { turn: 1, value: 27000 },
  ])
  const ledger = (id: string) =>
    id === 'a'
      ? [posting('land', -10000, 1), posting('payment', 3000, 2, 1), posting('royalty', 9000, null)]
      : [posting('trade', -15000, null)]
  expect(financialAwards(game, ledger)).toEqual([
    { id: 'oil', seatIds: ['a', 'b'], value: 2 },
    { id: 'cash', seatIds: ['a'], value: 21000 },
    { id: 'pipeline', seatIds: ['a'], value: 3000 },
    { id: 'roi', seatIds: ['a'], value: 20 },
    { id: 'dry', seatIds: ['a'], value: 1 },
    { id: 'fire', seatIds: ['b'], value: 1 },
    { id: 'comeback', seatIds: ['b'], value: 7000 },
    { id: 'land', seatIds: ['b'], value: 2 },
  ])
  expect(game.report.winners).toEqual(['a'])
  expect(
    financialAwards(game, () => [posting('trade', -500, null), posting('land', -200, 1)]).map((a) => a.id),
  ).not.toContain('roi')
  delete game.productionBook
  expect(financialAwards(game, ledger).map((a) => a.id)).not.toContain('roi')
})
