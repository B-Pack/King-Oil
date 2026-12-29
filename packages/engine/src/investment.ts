import {
  canPipe,
  drawsAgain,
  gamePlan,
  inventory,
  owner,
  pipePrice,
  pipeRates,
  refinedPlots,
  refineryPrice,
  refineryReach,
  refiningBonus,
  routes,
  teamNumber,
  wells,
} from '@king/config'
import type { Action, Seat, Snapshot } from '@king/protocol'

// A planning estimate from the published inventory. Never inspect the live
// deck, remaining order, private bids or the contents of another seat's hand.
export function outlook(room: Snapshot) {
  const cards = room.config ? gamePlan(room.config, room.seats.length).cards : inventory
  const opportunities = cards.filter((c) => !drawsAgain(c.event))
  const royalties = opportunities.filter((c) => c.kind === 'royalty')
  const frequency = royalties.length / Math.max(1, opportunities.length)
  const income = royalties.reduce((sum, c) => sum + c.rate, 0) / Math.max(1, opportunities.length)
  const covered = refinedPlots(room)
  let awards = 0
  for (const s of room.seats)
    if (!s.eliminated)
      for (const plot of s.plots)
        awards += wells(room, plot) * (income + (covered.has(plot) ? frequency * refiningBonus : 0))
  // Conservative gross outflows. Future purchases and drilling receipts
  // may replenish the bank, but cannot be relied on to pay today's bills.
  const rounds =
    room.config?.victory === 'rounds' ? Math.max(0, room.config.target - (room.round ?? 1)) : Infinity
  const horizon = (limit: number, bankDeposit = 0, extraAwards = 0) =>
    Math.min(limit, rounds, (room.bank + bankDeposit) / Math.max(1, awards + extraAwards))
  return { income, frequency, covered, horizon }
}

type Build = Extract<Action, { type: 'pipe' | 'refine' }>
type Investment = { move: Build; score: number }

// Compare mutually exclusive uses of the same cash. A line retains its
// scoring value. A refinery must earn back its entire price in production.
export function investments(
  room: Snapshot,
  me: Seat,
  neighbors: number[][],
  spare: number,
  lines: ReturnType<typeof routes>,
  forecast: ReturnType<typeof outlook>,
) {
  const result: Investment[] = []
  const { frequency, covered, horizon } = forecast
  const team = teamNumber(room, me.id)
  const ally = (id: string) => !!team && teamNumber(room, id) === team
  const cautious = me.personality === 'conservative'
  const strategic = me.personality === 'strategic'
  const bold = me.personality === 'aggressive'
  const limit = cautious ? 5 : bold ? 10 : strategic ? 9 : 8
  if (room.config?.refineries && spare >= refineryPrice && frequency > 0) {
    for (const plot of me.plots) {
      if (room.plants?.includes(plot)) continue
      let own = 0,
        shared = 0,
        rival = 0
      for (const id of refineryReach(room, plot)) {
        if (covered.has(id)) continue
        const company = owner(room, id)
        if (!company || company.eliminated) continue
        const production = wells(room, id)
        if (company.id === me.id) own += production
        else if (ally(company.id)) shared += production
        else rival += production
      }
      const bonus = frequency * refiningBonus
      const window = horizon(limit, refineryPrice, (own + shared + rival) * bonus)
      const benefit = (own + shared) * bonus * window
      const profit = benefit - refineryPrice
      if (profit < 0 || (cautious && own * bonus * window < refineryPrice)) continue
      // Shared bonuses cost bank cash and may help a competitor win.
      const score = profit - rival * bonus * window * (strategic ? 0.5 : 0.25)
      if (score >= 0) result.push({ move: { type: 'refine', plot }, score })
    }
  }
  if (spare < pipePrice) return result
  const window = horizon(limit, pipePrice)
  if (window < 1) return result
  for (const from of me.plots)
    for (const to of neighbors[from - 1]) {
      const destination = owner(room, to)
      if (!destination || destination.eliminated || ally(destination.id) || !canPipe(room, from, to)) continue
      const existing = lines.find((r) => r.from === from && r.to === to)
      // Adding a parallel line ends any discount on the previous count.
      const rate = pipeRates[(existing?.count ?? 0) + 1] - (existing?.rate ?? 0)
      const gain = rate * wells(room, to)
      if (!gain) continue
      const receipts = gain * window
      if (cautious && receipts < pipePrice) continue
      // Allow for the risk of fire or an acquisition idling the line.
      const score = receipts - pipePrice * (bold ? 0.1 : strategic ? 0.15 : 0.25)
      if (score > 0) result.push({ move: { type: 'pipe', from, to }, score })
    }
  return result
}
