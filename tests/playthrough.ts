// Deterministic test player policies. No production hooks, real surveyed slots,
// supplied simulator and private shuffled deck. Decisions inspect only visible data.
import { apply, openRoom, type Move, type Context } from '../packages/engine/src/index'
import {
  canPipe,
  capacity,
  wells,
  plots,
  openSites,
  fireLoss,
  owner,
  plotOfSite,
  supply,
} from '../packages/config/src/index'
import type { Outcome } from '../packages/protocol/src/index'
import * as discs from '../King-Oil-Discs.mjs'

export function playthrough(count: number, expand: boolean, seed: number, buildPipes = false) {
  const seats = ['Clara', 'Wyatt', 'Harper', 'Vernon'].slice(0, count)
  const settings = [seed % 12, (seed * 7) % 12, (seed + 5) % 12]
  const ctx: Context = {
    connected: new Set(seats),
    at: 1000,
    random(n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * n)
    },
    drill(site) {
      const outcome = discs.drill(site, settings) as Outcome
      return { outcome, cost: discs.costs[outcome] }
    },
  }
  let game = openRoom('SAMPLE', false).game
  const drills: { seatId: string; outcome: Outcome }[] = []
  const cash = new Map([['bank', supply]])
  function step(move: Move, id = game.active!) {
    ctx.at += 6000
    const result = apply(game, id, move, ctx)
    for (const e of result.entries) {
      const next = (cash.get(e.participant) ?? 0) + e.amount
      if (next !== e.balance) throw Error('Running total mismatch')
      cash.set(e.participant, next)
    }
    game = result.game
    if (move.type === 'drill') drills.push({ seatId: id, outcome: game.strikes.at(-1)!.outcome })
    if (
      game.bank !== cash.get('bank') ||
      game.seats.some((p) => p.cash !== cash.get(p.id)) ||
      game.bank + game.seats.reduce((n, p) => n + p.cash, 0) !== supply
    )
      throw Error('Ledger mismatch after ' + move.type)
  }
  seats.forEach((id, i) => {
    step({ type: 'join', name: id, colour: (['red', 'blue', 'yellow', 'white'] as const)[i] }, id)
    step({ type: 'ready', ready: true }, id)
  })
  step({ type: 'start' }, seats[0])
  while (!game.report && game.revision < 3000) {
    if (game.hold) {
      step({ type: 'continue' })
      continue
    }
    const active = game.active!
    const player = game.seats.find((p) => p.id === active)!
    const open = openSites(game, active)
    switch (game.phase) {
      case 'land':
        step({ type: 'buy', plot: [1, 18, 17, 4][seats.indexOf(active)] })
        break
      case 'draw': {
        const route =
          buildPipes &&
          player.cash >= 55000 &&
          player.plots.flatMap((from) =>
            plots.filter((p) => canPipe(game, from, p.id)).map((p) => ({ from, to: p.id })),
          )[0]
        if (route) step({ type: 'pipe', ...route })
        else step({ type: 'draw' })
        break
      }
      case 'removePipes': {
        const ids = player.plots.flatMap((id) =>
          game.pipes
            .filter((p) => p.from === id)
            .slice(capacity(wells(game, id)))
            .map((p) => p.id),
        )
        step({ type: 'removePipes', ids })
        break
      }
      case 'declare':
        step({ type: 'declare', count: expand ? 1 : Math.min(game.card!.max, open.length) })
        break
      case 'drill':
        step({ type: 'drill', siteId: open[0].id })
        break
      case 'purchase': {
        const option = plots.find(
          (p) => !game.closed.includes(p.id) && !owner(game, p.id) && player.cash >= p.price + 16000,
        )
        if (expand && open.length <= 4 && option) step({ type: 'buy', plot: option.id })
        else step({ type: 'end' })
        break
      }
      case 'end':
        step({ type: 'end' })
        break
      case 'fine':
        step({ type: 'payFine' })
        break
      case 'debt':
        step({ type: 'bankrupt' })
        break
      case 'auction': {
        const lot = game.auction!
        const bidder = game.seats.find(
          (p) =>
            (!lot.bidder || p.id === lot.bidder) &&
            !p.eliminated &&
            p.id !== lot.leader &&
            !lot.passed.includes(p.id),
        )!
        if (!lot.bid && expand && bidder.cash > 6000) step({ type: 'bid', amount: 500 }, bidder.id)
        else step({ type: 'pass' }, bidder.id)
        break
      }
      case 'fire': {
        const oil = game.strikes.filter(
          (s) => player.plots.includes(plotOfSite(s.siteId)) && !s.capped && s.outcome !== 'dry',
        )
        step({ type: 'fire', sites: oil.slice(0, fireLoss(oil.length)).map((s) => s.siteId) })
        break
      }
      default:
        throw Error('Unexpected state ' + game.phase)
    }
  }
  if (!game.report) throw Error('Game did not terminate.')
  const recorded = game.report.history.flatMap((f) => f.drills ?? [])
  if (
    recorded.length !== drills.length ||
    recorded.some((r, i) => r.seatId !== drills[i].seatId || r.outcome !== drills[i].outcome)
  )
    throw Error('Postgame drill history mismatch')
  return game
}
