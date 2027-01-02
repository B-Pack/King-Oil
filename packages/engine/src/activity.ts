import { plotOfSite } from '@king/config'
import type { Report, Standing } from '@king/protocol'
import type { Game, Move, Posting } from './state'

// Solvent companies rank by final net worth. Bankrupt players follow in
// reverse elimination order, even if their unsold land was valuable.
export function places(report: Report): Record<string, number> {
  if (report.teams)
    return Object.fromEntries(report.teams.flatMap((t) => t.members.map((id) => [id, t.place])))
  const final = report.history.at(-1)?.players ?? []
  const exits = new Map<string, number>()
  for (const frame of report.history)
    for (const p of frame.players) {
      if (!p.eliminated) exits.delete(p.seatId)
      else if (!exits.has(p.seatId)) exits.set(p.seatId, frame.revision)
    }
  function higher(q: Standing, p: Standing) {
    if (p.eliminated !== q.eliminated) return p.eliminated
    if (p.eliminated) return exits.get(q.seatId)! > exits.get(p.seatId)!
    if (report.reason === 'production') return q.wells > p.wells
    return q.cash + q.unpaid + q.assets > p.cash + p.unpaid + p.assets
  }
  return Object.fromEntries(final.map((p) => [p.seatId, 1 + final.filter((q) => higher(q, p)).length]))
}

// Only committed, public events go into this feed. Copy payment direction and
// amount once, never balances, private offer messages or the ledger itself.
export function recordActivity(
  input: Game,
  game: Game,
  actor: string,
  move: Move,
  entries: Posting[],
  at: number,
) {
  if (game.report) game.report.places = places(game.report)
  if (game.phase === 'lobby') return
  // Include the active computer's turn so a skip halfway through a reveal
  // keeps its cause and payment together. Repeated requests share one range.
  if (move.type === 'skipBots' && !input.skipping) {
    const prior = input.lastSkip?.through ?? -1
    const first = input.activity?.find(
      (row) => row.turn === input.turn && row.seatId === input.active && row.revision > prior,
    )
    game.lastSkip = {
      from: first?.revision ?? game.revision,
      through: game.revision,
      firstTurn: input.turn,
      stoppedTurn: game.turn,
    }
  } else if (input.skipping && game.lastSkip) {
    game.lastSkip.through = game.revision
    game.lastSkip.stoppedTurn = game.turn
  }
  const oldest = game.turn - Math.max(5, game.seats.length)
  if (game.lastSkip && game.lastSkip.firstTurn < oldest) delete game.lastSkip
  const messages = game.events.slice(input.events.length)
  const newHold =
    game.hold && game.hold.at === at && game.hold.message !== input.hold?.message ? game.hold : null
  const bankrupt = game.seats.find((s, i) => s.eliminated && !input.seats[i]?.eliminated)
  const acting = game.seats.find((s) => s.id === actor)
  if (move.type === 'end' && acting) messages.unshift(acting.name + ' ended the turn.')
  if (!messages.length && !entries.length) return
  const incoming = game.turn !== input.turn && game.seats.find((seat) => seat.id === game.active)
  const boundary = incoming ? messages.indexOf(incoming.name + ' begins turn ' + game.turn + '.') : -1
  // Retain the player's previous turn as a boundary, all intervening turns and
  // the current one. Never shrink history when a company goes bankrupt.
  const activity = (input.activity ?? []).filter((row) => row.turn >= oldest)
  function append(turn: number, seatId: string, kind: string, lines: string[], plot?: number) {
    const payments = entries
      .filter((p) => p.counterparty !== null && p.amount < 0 && (p.turn ?? game.turn) === turn)
      .map((p) => ({
        from: p.participant,
        to: p.counterparty!,
        amount: -p.amount,
        category: p.category,
        ...(p.category === 'payment' && p.fromPlot && p.plot
          ? { fromPlot: p.fromPlot, plot: p.plot, count: p.count, rate: p.rate, wells: p.wells }
          : {}),
      }))
    if (!lines.length && !payments.length) return
    // Only settled, public actions may contribute map links. Never project
    // the target of a private proposal, queued action or survey.
    const related = new Set<number>()
    if (turn === game.turn) {
      if (newHold?.kind === 'pipe' && move.type === 'pipe') related.add(move.to)
      if (newHold?.kind === 'sale') input.offer?.plots?.forEach((id) => related.add(id))
      if (newHold?.kind === 'agreement' && input.offer) related.add(input.offer.plot)
      if (newHold?.kind === 'payment' && newHold.fromPlot)
        for (const bill of game.pipelineBills ?? []) {
          if (bill.fromPlot) related.add(bill.fromPlot)
          if (bill.plot) related.add(bill.plot)
        }
      if (newHold?.kind === 'fire') {
        newHold.sites?.forEach((site) => related.add(plotOfSite(site)))
        for (const pipe of input.pipes)
          if (!game.pipes.some((p) => p.id === pipe.id)) {
            related.add(pipe.from)
            related.add(pipe.to)
          }
      }
    }
    if (plot) related.delete(plot)
    activity.push({
      ...(related.size && { relatedPlots: [...related] }),
      beginsTurn: turn > input.turn ? true : undefined,
      discovery: move.type === 'drill' ? game.strikes.at(-1)?.outcome : undefined,
      revision: game.revision,
      at,
      turn,
      seatId,
      kind,
      plot,
      siteId: move.type === 'drill' ? move.siteId : undefined,
      text: lines.join(' ') || 'Payment settled.',
      payments,
    })
  }
  const plot = newHold?.plot ?? input.auction?.lots[input.auction.index]
  if (boundary >= 0) {
    append(
      input.turn,
      input.active ?? actor,
      bankrupt ? 'bankruptcy' : move.type,
      messages.slice(0, boundary),
    )
    append(game.turn, game.active!, newHold?.kind ?? 'turn', messages.slice(boundary), plot)
  } else {
    const id =
      bankrupt?.id ??
      (move.type === 'skipTurn' ? move.seatId : undefined) ??
      (newHold ? game.active : undefined) ??
      acting?.id ??
      input.auction?.bidder ??
      input.active ??
      game.active
    if (id) append(game.turn, id, bankrupt ? 'bankruptcy' : (newHold?.kind ?? move.type), messages, plot)
  }
  game.activity = activity
}
