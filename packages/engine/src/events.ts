import { drawsAgain, eventRegistry, openSites, regionOf, regionalText, wells } from '@king/config'
import type { Card, Debt, Modifier } from '@king/protocol'
import { bank, check, money, type Context, type Game, type Player } from './state'

const market = ['boom', 'crash', 'shortage']

// Apply percentages by field so that regional and global events can coexist.
// Combine changes additively and round only the final whole-dollar award.
export function productionAward(game: Game, p: Player, rate: number, wellCount: number) {
  const modifiers = game.modifiers?.filter((m) => market.includes(m.id))
  if (!game.config?.market || !modifiers?.length) return wellCount * rate
  let total = 0
  for (const plot of p.plots) {
    let percent = 100
    for (const effect of modifiers) {
      if (effect.region !== undefined && effect.region !== regionOf(plot)) continue
      percent += effect.id === 'crash' ? -effect.value : effect.value
    }
    total += wells(game, plot) * rate * Math.max(0, percent)
  }
  return Math.round(total / 100)
}

export function drillingCost(game: Game, p: Player, cost: number) {
  const index = game.modifiers?.findIndex((m) => m.id === 'technology' && m.seatId === p.id)
  if (index === undefined || index < 0) return cost
  const [technology] = game.modifiers!.splice(index, 1)
  return Math.max(0, cost - technology.value)
}

// Only a noisy, aggregated signal leaves the engine. At least four untested
// sites, one report per company per plot. Never retain samples or counts.
export function survey(game: Game, p: Player, ctx: Context, plot?: number) {
  check(game.config?.surveys, 'Geological surveys are disabled.')
  const previous = game.privateSurveys?.[p.id] ?? []
  const open = openSites(game, p.id)
  const target = p.plots.find(
    (id) =>
      (plot === undefined || id === plot) &&
      !previous.some((s) => s.plot === id) &&
      open.filter((s) => s.plot === id).length >= 4,
  )
  if (!target) return
  const sites = open.filter((s) => s.plot === target)
  const hits = sites.filter((s) => ctx.drill(s).outcome !== 'dry').length
  // Even an entirely dry or productive plot can return either reading.
  const strong = ctx.random(sites.length + 2) < hits + 1
  const message =
    (strong ? 'Stronger' : 'Weaker') +
    ' signal across the property. The survey is uncertain and cannot predict a specific well.'
  ;(game.privateSurveys ??= {})[p.id] = [...previous, { plot: target, message }]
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
  if (id === 'discovery') {
    const target = survey(game, p, ctx)
    return label + (target ? p.name + ' received a private survey.' : 'No eligible property to survey.')
  }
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
