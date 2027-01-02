import { plotOfSite, propertyFlows } from '@king/config'
import type { CompanyFinance, FinancialAward, LedgerRow } from '@king/protocol'
import type { Game } from './state'

// The last recorded value of each table turn, including the live turn.
// Use the scoring frames so that credit and unpaid awards stay consistent.
export function companyFinance(game: Game, seatId: string): CompanyFinance {
  const worth: CompanyFinance['worth'] = []
  for (let i = 0; i < game.history.length; i++) {
    const point = game.history[i]
    if (point.turn === game.history[i + 1]?.turn) continue
    const seat = point.players.find((p) => p.seatId === seatId)
    if (seat) worth.push({ turn: point.turn, value: seat.cash + seat.assets + seat.unpaid })
  }
  const production: CompanyFinance['production'] = []
  for (const row of game.productionBook?.rows ?? []) {
    if (row.seatId !== seatId) continue
    const { turn, revision, plot, amount } = row
    production.push({ turn, revision, plot, amount })
  }
  return {
    worth,
    production,
    ...((!game.productionBook || game.productionBook.incomplete) && { incomplete: true }),
  }
}

// This is a lot's public production across all owners, never its purchase
// price, their individual receipts, private costs or financial history.
export function auctionProduction(game: Game) {
  const plot = game.auction?.lots[game.auction.index]
  if (!plot || !game.productionBook || game.productionBook.incomplete) return
  return game.productionBook.rows.reduce((n, row) => (row.plot === plot ? n + row.amount : n), 0)
}

function bestReturn(ledger: LedgerRow[], finance: CompanyFinance) {
  if (finance.incomplete || ledger.some((row) => row.category === 'trade' && !row.plot)) return
  const plots = new Map<number, { net: number; costs: number }>()
  for (const { plot, amount } of propertyFlows(ledger, finance.production)) {
    const flow = plots.get(plot) ?? { net: 0, costs: 0 }
    flow.net += amount
    if (amount < 0) flow.costs -= amount
    plots.set(plot, flow)
  }
  let best: number | undefined
  for (const { net, costs } of plots.values()) {
    if (costs) best = Math.max(best ?? -Infinity, (100 * net) / costs)
  }
  return best
}

// Evaluate once at final settlement, inside the transaction that posted the
// final receipts. Persist only the winners and winning values in the report.
export function financialAwards(game: Game, ledgerFor: (id: string) => LedgerRow[]) {
  const awards: FinancialAward[] = []
  const final = game.history.at(-1)?.players
  if (!game.report || !final) return awards
  const scores = new Map(
    final.map((p) => [
      p.seatId,
      {
        oil: p.wells,
        cash: p.cash,
        pipeline: 0,
        roi: undefined as number | undefined,
        dry: 0,
        fire: 0,
        comeback: 0,
        land: 0,
      },
    ]),
  )
  const lows = new Map<string, number>()
  const owners = new Map<number, string>()
  for (const point of game.history) {
    for (const p of point.players) lows.set(p.seatId, Math.min(lows.get(p.seatId) ?? p.cash, p.cash))
    for (const drill of point.drills ?? []) {
      const score = scores.get(drill.seatId)
      if (score && drill.outcome === 'dry') score.dry++
    }
    // An acquisition can transfer several plots, including wells drilled
    // by a prior owner. Attribute fire losses to the holder at the time.
    for (const [plot, id] of point.board?.owners ?? []) {
      if (!id) owners.delete(plot)
      else {
        owners.set(plot, id)
        const score = scores.get(id)
        if (score) score.land++
      }
    }
    for (const well of point.board?.strikes ?? []) {
      if (!well.capped || well.outcome === 'dry') continue
      const id = owners.get(plotOfSite(well.siteId))
      const score = id && scores.get(id)
      if (score) score.fire++
    }
  }
  for (const p of final) {
    const score = scores.get(p.seatId)!
    const ledger = ledgerFor(p.seatId)
    for (const row of ledger) {
      if (row.category === 'payment' && row.amount > 0) score.pipeline += row.amount
    }
    const finance = companyFinance(game, p.seatId)
    score.roi = bestReturn(ledger, finance)
    score.comeback = p.cash - lows.get(p.seatId)!
  }
  for (const id of ['oil', 'cash', 'pipeline', 'roi', 'dry', 'fire', 'comeback', 'land'] as const) {
    const values = final.flatMap(({ seatId }) => {
      const value = scores.get(seatId)![id]
      return value === undefined ? [] : [{ seatId, value }]
    })
    if (!values.length) continue
    const value = Math.max(...values.map((v) => v.value))
    if (!value && id !== 'roi') continue
    const seatIds = values.filter((v) => v.value === value).map((v) => v.seatId)
    awards.push({ id, seatIds, value })
  }
  return awards
}
