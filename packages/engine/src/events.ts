import {
  refinedPlots,
  refiningBonus,
  drawsAgain,
  eventRegistry,
  surveyFields,
  regionOf,
  regionalText,
  wells,
} from '@king/config'
import type { Card, Debt, Modifier } from '@king/protocol'
import { bank, check, money, type Context, type Game, type Player } from './state'

const market = ['boom', 'crash', 'shortage']

// Apply percentages by field so that regional and global events can coexist.
// Combine changes additively and round only the final whole-dollar award.
export function productionAward(game: Game, p: Player, rate: number) {
  const modifiers = game.config?.market ? game.modifiers?.filter((m) => market.includes(m.id)) : []
  const covered = refinedPlots(game)
  const shares: { plot: number; weight: number }[] = []
  let total = 0,
    bonus = 0
  for (const plot of p.plots) {
    const n = wells(game, plot)
    if (!n) continue
    let percent = 100
    for (const effect of modifiers ?? []) {
      if (effect.region !== undefined && effect.region !== regionOf(plot)) continue
      percent += effect.id === 'crash' ? -effect.value : effect.value
    }
    const extra = covered.has(plot) ? n * refiningBonus : 0
    const base = n * rate * Math.max(0, percent)
    total += base
    bonus += extra
    shares.push({ plot, weight: base + 100 * extra })
  }
  return { due: Math.round(total / 100) + bonus, bonus, shares }
}

// Use largest remainders to allocate the actual single royalty receipt, even
// if the bank ran short. Tied fractional dollars go to lower plot numbers.
export function recordProduction(
  game: Game,
  seatId: string,
  paid: number,
  shares: { plot: number; weight: number }[],
) {
  if (!paid) return
  const total = shares.reduce((n, s) => n + s.weight, 0)
  let remaining = paid
  const split = shares
    .map(({ plot, weight }) => {
      const amount = Math.floor((paid * weight) / total)
      remaining -= amount
      return { plot, amount, remainder: (paid * weight) % total }
    })
    .sort((a, b) => b.remainder - a.remainder || a.plot - b.plot)
  const prior = game.productionBook ?? { incomplete: true, rows: [] }
  const rows = prior.rows.slice()
  for (const [index, item] of split.entries()) {
    const amount = item.amount + Number(index < remaining)
    if (amount) rows.push({ seatId, turn: game.turn, revision: game.revision + 1, plot: item.plot, amount })
  }
  game.productionBook = { ...prior, rows }
}

export function drillingCost(game: Game, p: Player, cost: number) {
  const index = game.modifiers?.findIndex((m) => m.id === 'technology' && m.seatId === p.id)
  if (index === undefined || index < 0) return cost
  const [technology] = game.modifiers!.splice(index, 1)
  return Math.max(0, cost - technology.value)
}

// Only a noisy, aggregated signal leaves the engine. At least four untested
// sites, one report per company per plot. Never retain samples or counts.
export function survey(game: Game, p: Player, ctx: Context, target: number, discoveryAt?: number) {
  check(game.config?.surveys, 'Geological surveys are disabled.')
  const previous = game.privateSurveys?.[p.id] ?? []
  const fields = surveyFields(game, p.id, previous)
  if (!target || !fields.has(target)) return
  const sites = fields.get(target)!
  const hits = sites.filter((s) => ctx.drill(s).outcome !== 'dry').length
  // Even an entirely dry or productive plot can return either reading.
  const strong = ctx.random(sites.length + 2) < hits + 1
  const message = strong
    ? 'Stronger signal across the property. Oil looks promising, but any site could still be dry.'
    : 'Weaker signal across the property. Oil is still possible at any open site.'
  const source = discoveryAt !== undefined ? { discoveryAt } : { price: game.config.surveyPrice }
  ;(game.privateSurveys ??= {})[p.id] = [...previous, { plot: target, message, ...source }]
  return target
}

export function resolveEvent(
  game: Game,
  p: Player,
  card: Card,
  ctx: Context,
  charge: (player: Player, debt: Debt) => boolean,
  award: (due: number, category: 'event') => string,
) {
  const { event: id, value } = card
  const entry = eventRegistry.find((e) => e.id === id)
  const config = game.config
  check(
    entry &&
      id &&
      config?.expansion &&
      config.events[id]?.enabled &&
      (!entry.dependency || config[entry.dependency]) &&
      value !== undefined &&
      value === config.events[id]?.value,
    'That event is unavailable.',
  )
  const label = entry.name + '. '
  if (id === 'grant' || id === 'rebate') return label + award(value, 'event')
  if (id === 'discovery') return label + p.name + ' may choose a free private survey.'
  if (id === 'failure' || id === 'inspection') {
    const count = id === 'failure' ? 1 : game.pipes.filter((line) => p.plots.includes(line.from)).length
    const amount = value * count
    if (!amount) return label + 'No pipelines to inspect.'
    const paid = charge(p, { amount, to: bank, plot: null, category: 'event' })
    return label + p.name + (paid ? ' paid ' : ' owes ') + money(amount) + '.'
  }
  const duration = game.seats.filter((s) => !s.eliminated).length
  const effect: Modifier = { id, value, through: game.turn + duration - (drawsAgain(id) ? 1 : 0) }
  if (id === 'technology') {
    effect.seatId = p.id
    effect.through = Number.MAX_SAFE_INTEGER
  } else if (entry.target === 'region') {
    effect.region = regionOf(p.plots[0] ?? 1)
  }
  // A repeat refreshes duration, without compounding a duplicate effect.
  game.modifiers = (game.modifiers ?? []).filter(
    (m) => m.id !== id || m.region !== effect.region || m.seatId !== effect.seatId,
  )
  game.modifiers.push(effect)
  if (id === 'technology') return label + p.name + ' saves up to ' + money(value) + ' on the next drill.'
  const notice = regionalText(effect, game.plotCount, p)
  if (notice)
    return [notice.headline + '.', notice.range + '.', notice.why, notice.scope, notice.duration].join(' ')
  const region = 'All regions'
  const change =
    id === 'moratorium'
      ? 'drilling suspended'
      : (id === 'crash' ? '−' : '+') + value + '% production royalties'
  return label + region + ' · ' + change + ' through turn ' + effect.through + '.'
}
