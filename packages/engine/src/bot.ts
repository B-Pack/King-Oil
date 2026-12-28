import {
  teamNumber,
  surveyFields,
  bidStep,
  contractDiscount,
  refineryPrice,
  refineryReach,
  refiningBonus,
  refinedPlots,
  canPipe,
  capacity,
  drillPrice,
  boardFor,
  fireLoss,
  inventory,
  noSiteFee,
  openSites,
  owner,
  pipePrice,
  pipeRates,
  pipeSegment,
  plotOfSite,
  routes,
  wells,
  wellValue,
} from '@king/config'
import type { Action, Snapshot } from '@king/protocol'

type Random = (upperExclusive: number) => number

// Randomize ties without sorting or changing any arrays on the projected board.
function best<T>(options: T[], score: (option: T) => number, random: Random) {
  const values = options.map(score)
  const high = Math.max(...values)
  const tied = options.filter((_, i) => values[i] === high)
  return tied[random(tied.length)]
}

const maxBill = Math.max(...Object.values(drillPrice))
// Expected royalty per well per draw, rounded to a legal price increment.
const royalties = inventory.reduce((sum, card) => sum + (card.kind === 'royalty' ? card.rate : 0), 0)
const typicalRoyalty = Math.round(royalties / inventory.length / bidStep) * bidStep
// Public geometry is identical across all tables using this board size.
const adjacency = new WeakMap<ReturnType<typeof boardFor>, number[][]>()
function bordersOf(board: ReturnType<typeof boardFor>) {
  const cached = adjacency.get(board)
  if (cached) return cached
  const { plots, edges } = board
  const neighbors = plots.map(({ id }) =>
    [...new Set(edges.filter((e) => e.a === id || e.b === id).map((e) => (e.a === id ? e.b : e.a)))].sort(
      (a, b) => a - b,
    ),
  )
  adjacency.set(board, neighbors)
  return neighbors
}

// This policy only receives the same view a phone in this seat would receive.
// Timing, auction expiry, drill results and command validation live elsewhere.
export function chooseBotAction(room: Snapshot, seatId: string, random: Random): Action | null {
  const { active, phase, hold, auction, offer, pipes, strikes } = room
  const me = room.seats.find((s) => s.id === seatId)
  if (
    !me?.bot ||
    me.eliminated ||
    me.cash === null ||
    room.planUntil ||
    room.paused ||
    phase === 'lobby' ||
    phase === 'finished'
  )
    return null
  if (hold) {
    if (active !== seatId) return null
    if (hold.freeSurvey) {
      const eligible = surveyFields(room, seatId, room.surveys)
      const plot = me.plots.find((id) => eligible.has(id)) ?? eligible.keys().next().value
      if (plot) return { type: 'freeSurvey', plot }
    }
    return { type: 'continue' }
  }
  if (!offer && !auction && active !== seatId) return null

  const board = boardFor(room)
  const { plots } = board
  const neighbors = bordersOf(board)
  const { cash, plots: owned } = me
  const team = teamNumber(room, seatId)
  const teammate = (id?: string | null) => !!team && !!id && id !== seatId && teamNumber(room, id) === team
  const easy = me.bot === 'easy'
  const hard = me.bot === 'hard'
  const aggressive = me.personality === 'aggressive'
  const conservative = me.personality === 'conservative'
  const strategic = me.personality === 'strategic'
  const lines = routes(room)
  const bills = (rs: typeof lines) => rs.reduce((n, r) => n + (r.target === seatId ? r.amount : 0), 0)
  const income = (rs: typeof lines) => rs.reduce((n, r) => n + (r.source === seatId ? r.amount : 0), 0)
  // Never budget future receipts against the next mandatory settlement.
  const buffer = aggressive ? 1 : (easy ? 1 : 2) + (conservative ? 2 : 0)
  const reserve = (rs = lines) => maxBill * buffer + (hard ? bills(rs) : 0)

  // A strategic driller prefers fields that can support a line to an
  // established producer. Only count visible wells and shared borders.
  const targetWells = (plot: number) =>
    neighbors[plot - 1].reduce((best, n) => {
      if (owned.includes(n) || !owner(room, n) || pipes.some((p) => p.from === n && p.to === plot))
        return best
      const count = pipes.filter((p) => p.from === plot && p.to === n).length
      return pipeSegment(plot, n, count, room) ? Math.max(best, wells(room, n)) : best
    }, 0)

  function valuation(plot: number, buyer: string) {
    const production = wells(room, plot)
    const assets =
      plots[plot - 1].price + production * wellValue + pipes.filter((p) => p.from === plot).length * pipePrice
    const after = routes(room, { plot, buyer })
    const buying = buyer === seatId
    // Hard also prices several rounds of changes to royalties and both pipe
    // endpoints, including profitable lines that would become idle.
    const change = income(after) - income(lines) - bills(after) + bills(lines)
    // Estimate how long royalties and changed pipe flows can actually pay
    // off. Project gross bank awards, ignoring private hands and deck order.
    const fieldProduction = room.strikes.filter((s) => !s.capped && s.outcome !== 'dry').length
    const rounds = Math.min(
      hard ? 3 : 1,
      room.bank / Math.max(typicalRoyalty, fieldProduction * typicalRoyalty),
    )
    const revenue = production * typicalRoyalty + (buying ? change : -change)
    const remaining =
      plots[plot - 1].price / 1000 - strikes.filter((s) => plotOfSite(s.siteId) === plot).length
    const alternatives = openSites(room, seatId).filter((s) => s.plot !== plot).length
    const scarce = remaining > 0 && alternatives < 2 ? noSiteFee * Math.min(2, remaining) : 0
    // Give an undeveloped field less speculative value than a proven one.
    // Value the chance of crossing a pipeline threshold, and subtract the
    // cost of existing neighbours able to build a line into this field.
    const potential =
      capacity(production + Math.floor((remaining * (room.odds ?? 45.5)) / 100)) - capacity(production)
    const adjacent = neighbors[plot - 1].filter((n) => owner(room, n) && !owned.includes(n))
    const exposure = adjacent.filter(
      (n) => capacity(wells(room, n)) > pipes.filter((p) => p.from === n).length,
    ).length
    const opportunities = adjacent.reduce((best, n) => Math.max(best, wells(room, n)), 0)
    const risk = hard ? Math.min(3, exposure) * production * 500 : 0
    const option =
      hard && cash > pipePrice + reserve(after) ? Math.min(2, potential) * opportunities * 500 : 0
    const future = easy ? 0 : rounds * revenue + option - risk
    // Risk tolerance applies to the bid for land, not existing pipes or
    // guaranteed revenue. Never spend the cash set aside for the next turn.
    const riskBudget = aggressive ? 0.2 : conservative ? -0.2 : 0
    const premium = buying ? riskBudget * (plots[plot - 1].price + production * wellValue) : 0
    const price = assets + premium + future + (buying ? Math.min(scarce, noSiteFee) : scarce)
    const rounded = Math.round(price / bidStep) * bidStep
    if (buying) return Math.min(Math.floor((cash - reserve(after)) / bidStep) * bidStep, rounded)
    return Math.max(bidStep, rounded)
  }

  // Never promise future receipts to cover a current debt. Include the full
  // unpaid tail of a pipeline statement, even when a sale would idle a line.
  function cashNeeded() {
    const due = room.debt
    if (!due) return 0
    const bills = room.pipelineBills ?? []
    const index = bills.findIndex((b) => b.fromPlot === due.fromPlot && b.plot === due.plot)
    const amount = index < 0 ? due.amount : bills.slice(index).reduce((sum, b) => sum + b.amount, 0)
    return Math.ceil(Math.max(0, amount - cash) / bidStep) * bidStep
  }
  const contacts =
    room.config?.computerOffers && !room.skipping
      ? room.seats.filter(
          (s) => room.computerContacts?.includes(s.id) && s.connected && !s.eliminated && !s.bot,
        )
      : []
  const book = (plot: number) =>
    plots[plot - 1].price +
    wells(room, plot) * wellValue +
    pipes.filter((p) => p.from === plot).length * pipePrice
  const rounded = (amount: number) => Math.round(amount / bidStep) * bidStep
  const rescueFloor = (plot: number) => Math.max(cashNeeded(), rounded(book(plot) * 0.7))

  if (offer) {
    const { buyer, seller, price, plot, by } = offer
    if (by === seatId || (buyer !== seatId && seller !== seatId)) return null
    if (offer.routeTo) {
      const payment = wells(room, offer.routeTo) * contractDiscount
      const paying = buyer === seatId
      const target = paying
        ? Math.min(payment * 3, Math.floor((cash - reserve()) / bidStep) * bidStep)
        : Math.max(bidStep, payment * 4)
      if (paying ? price <= target : price >= target) return { type: 'acceptRate' }
      if (!offer.final && target >= bidStep && Math.abs(price - target) <= target)
        return { type: 'counterRate', price: target }
      return { type: 'cancelOffer' }
    }
    if (offer.replyBy && phase === 'debt' && seller === seatId) {
      const floor = rescueFloor(plot)
      if (price >= floor) return { type: 'accept' }
      return !easy && price >= floor * 0.7 ? { type: 'counter', price: floor } : { type: 'cancelOffer' }
    }
    let value = valuation(plot, buyer)
    if (offer.plots) {
      // Count each asset once and price the net pipeline change on the whole transfer.
      const after = routes(room, offer)
      const change = income(after) - income(lines) - bills(after) + bills(lines)
      const assets = offer.plots.reduce(
        (sum, id) =>
          sum +
          plots[id - 1].price +
          wells(room, id) * wellValue +
          pipes.filter((p) => p.from === id).length * pipePrice,
        0,
      )
      const buying = buyer === seatId
      const adjustment = easy ? 0 : (buying ? change : -change) * (hard ? 3 : 1)
      const limit = buying
        ? Math.min(assets + adjustment, cash - reserve(after))
        : Math.max(bidStep, assets + adjustment + noSiteFee)
      value = Math.floor(limit / bidStep) * bidStep
    }
    if (buyer === seatId ? price <= value : price >= value)
      return { type: offer.plots ? 'acceptPortfolio' : 'accept' }
    // Walk away from lowball offers. On close calls, counter at the
    // reservation price and leave a margin on larger disagreements.
    const gap = Math.abs(price - value)
    if (!offer.final && !easy && value >= bidStep && gap <= value * (hard ? 0.4 : 0.5)) {
      const margin = hard ? Math.floor(gap / (bidStep * 4)) * bidStep : 0
      return {
        type: 'counter',
        ...(offer.plots && { portfolio: true as const }),
        price: buyer === seatId ? value - margin : value + margin,
      }
    }
    return { type: 'cancelOffer' }
  }
  if (auction) {
    if (auction.bidder && auction.bidder !== seatId) return null
    if (auction.pausedAt !== null || auction.leader === seatId || auction.passed.includes(seatId)) return null
    if (teammate(auction.leader)) return { type: 'pass' }
    const amount = auction.bid + bidStep
    const limit = valuation(auction.lots[auction.index], seatId)
    return amount <= (easy ? limit / 2 : limit) ? { type: 'bid', amount } : { type: 'pass' }
  }

  if (phase === 'fine') return { type: 'payFine' }
  if (phase === 'debt' && room.debt) {
    if (cash >= room.debt.amount) return { type: 'pay' }
    if (!contacts.length) return { type: 'bankrupt' }
    // Prefer selling a less valuable asset. Only consider a plausible price
    // that can actually avert bankruptcy. Private balances remain unknown.
    for (const plot of [...owned].sort((a, b) => book(a) - book(b))) {
      const price = Math.max(rescueFloor(plot), rounded(book(plot) * 0.85))
      if (price > book(plot)) continue
      const buyers = contacts.filter((s) => s.cash === null || s.cash >= price)
      if (buyers.length) {
        const buyer = best(
          buyers,
          (s) => s.plots.filter((id) => neighbors[plot - 1].includes(id)).length,
          random,
        )
        return { type: 'offer', seller: seatId, buyer: buyer.id, price, plot }
      }
    }
    return { type: 'bankrupt' }
  }
  if (phase === 'draw') {
    // Only react to visible shortfalls. Preserve two worst-case drills and all known bills.
    if (team && room.config?.teamGifts && room.publicCash && room.giftTurn !== room.turn) {
      const spare = cash - Math.max(reserve(), 2 * maxBill + bills(lines))
      let need = 0
      let recipient = ''
      for (const seat of room.seats) {
        if (!teammate(seat.id) || seat.eliminated || seat.cash === null) continue
        const due = lines.reduce((sum, r) => sum + (r.target === seat.id ? r.amount : 0), 0)
        const shortfall = due + maxBill - seat.cash
        if (shortfall > need) {
          need = shortfall
          recipient = seat.id
        }
      }
      const amount = Math.min(
        maxBill,
        Math.ceil(need / bidStep) * bidStep,
        Math.floor(spare / bidStep) * bidStep,
      )
      if (recipient && amount > 0) return { type: 'gift', recipient, amount }
    }
    return { type: 'draw' }
  }

  const perWell = (plot: number) => lines.reduce((n, r) => n + (r.to === plot ? r.rate : 0), 0)
  if (phase === 'fire') {
    const live = strikes.filter(
      (s) => !s.capped && s.outcome !== 'dry' && owned.includes(plotOfSite(s.siteId)),
    )
    const count = fireLoss(live.length)
    const selected: string[] = []
    while (selected.length < count) {
      // Re-evaluate support after each victim, before picking the next one.
      const victim = best(
        live,
        (s) => {
          if (easy) return 0
          const plot = plotOfSite(s.siteId)
          const n = live.filter((well) => plotOfSite(well.siteId) === plot).length
          const outgoing = pipes.filter((p) => p.from === plot).length
          const lostLine = capacity(n - 1) < Math.min(capacity(n), outgoing)
          return (hard ? perWell(plot) : 0) - (lostLine ? pipePrice : 0)
        },
        random,
      )
      selected.push(victim.siteId)
      live.splice(live.indexOf(victim), 1)
    }
    return { type: 'fire', sites: selected }
  }

  if (phase === 'removePipes') {
    const ids: string[] = []
    for (const plot of owned) {
      const outgoing = pipes.filter((p) => p.from === plot)
      const supported = capacity(wells(room, plot))
      while (outgoing.length > supported) {
        const remove = best(
          outgoing,
          ({ to }) => {
            if (easy || owned.includes(to)) return 0
            const n = outgoing.filter((p) => p.to === to).length
            return -wells(room, to) * (pipeRates[n] - pipeRates[n - 1])
          },
          random,
        )
        ids.push(remove.id)
        outgoing.splice(outgoing.indexOf(remove), 1)
      }
    }
    return { type: 'removePipes', ids }
  }

  const open = openSites(room, seatId)
  if (phase === 'declare' && room.card && open.length) {
    const max = Math.min(room.card.max, open.length)
    if (conservative) return { type: 'declare', count: 1 }
    if (easy && !aggressive) return { type: 'declare', count: 1 + random(max) }
    const budget = cash - (hard ? bills(lines) + maxBill : 0)
    // Hard eases off after the first few wells so royalties can fund
    // additional drilling and sites last between buying opportunities.
    const production = owned.reduce((n, plot) => n + wells(room, plot), 0)
    const base = hard && (production >= 2 || budget < 8 * maxBill) ? 1 : 2
    const pace = aggressive ? base + 1 : base
    const count = Math.max(1, Math.min(max, pace, Math.floor(budget / maxBill)))
    return { type: 'declare', count }
  }
  if (phase === 'drill' && room.remaining && open.length) {
    const scores = new Map<number, number>()
    for (const plot of owned) {
      const n = wells(room, plot)
      const targets = strategic && n < 6 ? targetWells(plot) : 0
      // Strategic players pursue support thresholds, especially the fourth
      // well. Hard players also weigh the added cost of incoming pipelines.
      const opportunity = targets * (capacity(n + 1) > capacity(n) ? 2000 : 500)
      const priority = hard ? (n < 6 ? n * 500 : 0) - 3 * perWell(plot) : easy ? 0 : n * 500
      scores.set(plot, priority + opportunity)
    }
    const chosen = best(open, (site) => scores.get(site.plot)!, random)
    return { type: 'drill', siteId: chosen.id }
  }

  const expandAt = aggressive ? 6 : conservative ? 1 : easy ? 2 : 4
  if (phase === 'land' || (phase === 'purchase' && open.length <= expandAt)) {
    const available = plots.filter(
      ({ id, price }) =>
        !room.closed.includes(id) && !owner(room, id) && price <= cash - (phase === 'land' ? 0 : reserve()),
    )
    if (available.length) {
      const chosen = best(
        available,
        ({ id, price }) => {
          const borders = neighbors[id - 1].filter((n) => !owned.includes(n) && !room.closed.includes(n))
          const potential = strategic ? (borders.length + 2 * targetWells(id)) * bidStep : 0
          const landValue = conservative || (hard && cash < 35000) ? -price : easy && !aggressive ? 0 : price
          if (!hard) return landValue + potential
          // Prefer the highest unique opening price. Avoid expanding next to
          // established producers who could immediately charge us per well.
          const tied =
            phase === 'land' && room.seats.some((s) => s.plots.some((p) => plots[p - 1].price === price))
          const threat = borders.filter((p) => wells(room, p) >= 3).length
          return landValue + potential - threat * maxBill - (tied ? 1500 : 0)
        },
        random,
      )
      return { type: 'buy', plot: chosen.id }
    }
  }

  if (phase === 'end' || phase === 'purchase') {
    if (room.config?.refineries && cash >= refineryPrice + reserve()) {
      const served = refinedPlots(room)
      const best = owned
        .filter((id) => !room.plants?.includes(id))
        .map((plot) => ({
          plot,
          gain: refineryReach(room, plot)
            .filter((id) => !served.has(id) && owned.includes(id))
            .reduce((n, id) => n + wells(room, id) * refiningBonus, 0),
        }))
        .sort((a, b) => b.gain - a.gain)[0]
      if (best && best.gain * 6 >= refineryPrice) return { type: 'refine', plot: best.plot }
    }
    // Spend only after completing binding drills. A pipe hold returns to the
    // same phase so a second line is reconsidered against the new balance.
    if (cash >= pipePrice + reserve() + (hard ? maxBill * 2 : 0)) {
      const options = owned.flatMap((from) =>
        neighbors[from - 1]
          .filter((to) => canPipe(room, from, to) && wells(room, to) > 0 && !teammate(owner(room, to)?.id))
          .map((to) => ({ from, to })),
      )
      if (options.length) {
        const chosen = best(
          options,
          ({ from, to }) => {
            if (easy && !strategic) return 0
            const count = pipes.filter((p) => p.from === from && p.to === to).length
            return (
              wells(room, to) * (hard || strategic ? pipeRates[count + 1] - pipeRates[count] : pipeRates[1])
            )
          },
          random,
        )
        return { type: 'pipe', ...chosen }
      }
    }
    if (contacts.length) {
      // A discount pays back in two bills at current production. Prefer
      // the largest real saving and keep a reserve for the undiscounted bill.
      if (room.config?.agreements && !easy) {
        const line = lines
          .filter(
            (r) =>
              r.target === seatId &&
              !r.idle &&
              !r.contracted &&
              r.wells > 0 &&
              contacts.some((s) => s.id === r.source) &&
              cash >= reserve() + r.wells * contractDiscount * 2,
          )
          .sort((a, b) => b.wells - a.wells)[0]
        if (line)
          return {
            type: 'proposeRate',
            from: line.from,
            to: line.to,
            price: line.wells * contractDiscount * 2,
          }
      }
      // Seek drilling room only when running low. Leave each seller a plot.
      if (open.length <= (aggressive ? 4 : conservative ? 0 : 2)) {
        const available = contacts.flatMap((s) => {
          if (s.plots.length < 2) return []
          const sites = openSites(room, s.id)
          return s.plots.flatMap((plot) => {
            const count = sites.filter((site) => site.plot === plot).length
            if (count < 3) return []
            const limit = valuation(plot, seatId)
            const price = Math.min(limit, rounded(book(plot) * (aggressive ? 1.2 : 1.1)))
            if (price < book(plot)) return []
            return [{ plot, price, seller: s.id, score: limit - price + count * bidStep }]
          })
        })
        if (available.length) {
          const { plot, price, seller } = best(available, (c) => c.score, random)
          return { type: 'offer', buyer: seatId, seller, plot, price }
        }
      }
    }
    return { type: 'end' }
  }
  return null
}
