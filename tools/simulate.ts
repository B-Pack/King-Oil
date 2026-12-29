import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { apply, chooseBotAction, openRoom, type Context, type Move } from '../packages/engine/src/index'
import { frame } from '../packages/engine/src/state'
import {
  boardFor,
  gamePlan,
  originalPurchase,
  offerLimits,
  presetConfig,
  validateSetup,
  owner,
  openSites,
  plotOfSite,
} from '../packages/config/src/index'
import {
  playerColours,
  eventIds,
  type Action,
  type GameConfig,
  type Snapshot,
} from '../packages/protocol/src/index'
import { snapshot } from '../apps/server/src/wire'
import { drillFor, regionalSettings } from '../apps/server/src/regions'

export const strategies = ['random', 'conservative', 'land', 'drilling', 'pipeline', 'balanced'] as const
type Style = (typeof strategies)[number]
export type Scenario = {
  name: string
  players: number
  config: GameConfig
  styles?: Style[]
  seconds?: number
  limit?: number
}
function rng(seed: number) {
  return (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
}
function decide(room: Snapshot, id: string, style: Style, random: (n: number) => number): Action | null {
  const me = room.seats.find((s) => s.id === id)!
  me.bot = style === 'random' ? 'easy' : 'hard'
  me.personality =
    style === 'pipeline'
      ? 'strategic'
      : style === 'conservative'
        ? 'conservative'
        : style === 'land'
          ? 'aggressive'
          : 'classic'
  const action = chooseBotAction(room, id, random)
  if (room.hold || room.offer) return action
  if (style === 'random' && room.auction) {
    const amount = room.auction.bid + 500
    return random(2) && amount <= me.cash! ? { type: 'bid', amount } : { type: 'pass' }
  }
  if (style === 'drilling' && action?.type === 'declare')
    return { type: 'declare', count: Math.min(room.card!.max, openSites(room, id).length) }
  if ((style === 'random' || style === 'land') && room.phase === 'purchase') {
    const vacant = boardFor(room).plots.filter(
      (p) =>
        !owner(room, p.id) &&
        !room.closed.includes(p.id) &&
        p.price <= me.cash! - (style === 'land' ? 6000 : 0),
    )
    if (vacant.length && (style === 'land' || random(2)))
      return { type: 'buy', plot: vacant[random(vacant.length)].id }
    return { type: 'end' }
  }
  if (
    room.config?.surveys &&
    room.phase === 'draw' &&
    style === 'pipeline' &&
    me.cash! > room.config.surveyPrice + 25000
  ) {
    const open = openSites(room, id)
    const plot = me.plots.find(
      (p) => !room.surveys?.some((s) => s.plot === p) && open.filter((s) => s.plot === p).length >= 4,
    )
    if (plot) return { type: 'survey', plot }
  }
  return action
}
function concentration(values: number[]) {
  const total = values.reduce((a, b) => a + b, 0)
  return total ? values.reduce((sum, v) => sum + (v / total) ** 2, 0) : 0
}
function deckKey(cards: Snapshot['card'][]) {
  return cards
    .map((c) => [c?.kind, c?.event, c?.value, c?.max, c?.rate, c?.purchase].join('/'))
    .sort()
    .join('|')
}
export function simulate(
  { players: n, config, styles = [...strategies], name, seconds = 5, limit = 18000 }: Scenario,
  seed: number,
) {
  const timed = performance.now()
  const plan = gamePlan(config, n)
  if (
    !Number.isInteger(n) ||
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    plan.errors.length ||
    !styles.length ||
    styles.some((style) => !strategies.includes(style))
  )
    throw Error('Invalid scenario ' + name + ' ' + plan.errors.join(' '))
  const ids = playerColours.slice(0, n)
  const connected = new Set<string>(ids)
  const seats = ids.map((id, i) => ({
    id,
    style: styles[(seed + i) % styles.length],
    turns: 0,
    buys: 0,
    opportunities: 0,
    drills: 0,
    hits: 0,
    pipeIncome: 0,
    obligations: 0,
    eliminatedAt: 0,
  }))
  const rnd = rng(seed * 65537 + 101)
  const settings = regionalSettings(plan.plotCount, String(seed), 'King Oil deterministic laboratory v1')
  const ctx: Context = {
    headless: true,
    connected,
    at: 0,
    random: rng(seed * 9901 + 301),
    drill: drillFor(settings),
  }
  let game = openRoom('SAMPLE', false, config).game
  const openingSupply = game.bank
  const trend: { turn: number; bank: number; unowned: number; cash: number[] }[] = []
  const byCard: Record<string, { draws: number; net: number }> = {}
  const results = { shallow: 0, medium: 0, deep: 0, dry: 0 }
  const net = Array.from({ length: plan.plotCount }, () => 0)
  const counts = {
    actions: 0,
    rescueOffers: 0,
    landOffers: 0,
    rateOffers: 0,
    deals: 0,
    expiredOffers: 0,
    lots: 0,
    cashMisses: 0,
    opportunities: 0,
    buys: 0,
    drillCards: 0,
    allowedDrills: 0,
    pipelines: 0,
    refineries: 0,
    retired: 0,
    royalties: 0,
    failures: 0,
    rejected: 0,
    invalidBoard: 0,
    moneyErrors: 0,
    deckErrors: 0,
  }
  let map = boardFor(plan)
  const firsts: { loss?: number; purchase?: number; most?: number; first?: string } = {}
  const cycle = deckKey(plan.cards)
  const trailing = new Set<string>()
  let error = ''
  function step(id: string, move: Move) {
    const before = game
    const playing = before.phase !== 'lobby'
    const player = seats.find((p) => p.id === id)
    if (playing) {
      ctx.at += seconds * 1000
      const bidDeadline = before.hold ? undefined : before.auction?.deadline
      const limit = before.offer?.replyBy ?? bidDeadline ?? before.idleDeadline
      if (limit !== undefined && ctx.at >= limit) {
        ctx.at = limit
        move = bidDeadline !== undefined ? { type: 'expire' } : { type: 'timeout' }
        id = 'system'
      }
      counts.actions++
    }
    const update = apply(before, id, move, ctx)
    game = update.game
    if (
      game.seats.reduce((sum, s) => sum + s.cash, game.bank) !==
        (game.phase === 'lobby' ? openingSupply : plan.supply) ||
      game.bank < 0 ||
      game.seats.some((s) => s.cash < 0)
    )
      counts.moneyErrors++
    if (!playing) {
      if (move.type === 'start' && deckKey(game.deck) !== cycle) counts.deckErrors++
      return
    }
    if (!before.offer && game.offer?.replyBy) {
      if (game.offer.routeTo) counts.rateOffers++
      else if (before.phase === 'debt') counts.rescueOffers++
      else counts.landOffers++
    }
    if (before.offer?.replyBy && !game.offer) {
      if (move.type === 'timeout') counts.expiredOffers++
      if (move.type === 'accept' || move.type === 'acceptRate') counts.deals++
    }
    if (game.turn > before.turn) {
      firsts.first ??= game.active!
      seats.find((s) => s.id === game.active)!.turns++
      if (game.round !== before.round) {
        const cash = game.seats.map((s) => s.cash)
        const unowned = map.plots.length - game.seats.reduce((v, s) => v + s.plots.length, game.closed.length)
        trend.push({ turn: game.turn, bank: game.bank, unowned, cash })
        const solvent = game.seats.filter((s) => !s.eliminated)
        if ((game.round ?? 0) >= 5)
          for (const s of solvent)
            if (solvent.filter((p) => p.cash > s.cash).length >= solvent.length / 2) trailing.add(s.id)
      }
    }
    if (move.type === 'draw' && game.card) {
      const c = game.card
      if (before.cursor >= before.deck.length && deckKey(game.deck) !== cycle) counts.deckErrors++
      const row = (byCard[c.event ?? [c.kind, c.rate, c.max, c.purchase ? 'sale' : 'none'].join('-')] ??= {
        draws: 0,
        net: 0,
      })
      row.draws++
      row.net += update.entries.filter((e) => e.participant === id).reduce((t, e) => t + e.amount, 0)
      if (c.purchase) {
        counts.opportunities++
        player!.opportunities++
      }
      if (c.max) {
        counts.drillCards++
        counts.allowedDrills += c.max
      }
    }
    if (move.type === 'end' && before.phase === 'purchase') {
      const options = map.plots.filter((p) => !owner(before, p.id) && !before.closed.includes(p.id))
      if (options.length && options.every((p) => p.price > before.seats.find((s) => s.id === id)!.cash))
        counts.cashMisses++
    }
    if (move.type === 'buy') {
      net[move.plot - 1] -= map.plots[move.plot - 1].price
      if (before.turn > 0) {
        counts.buys++
        player!.buys++
        firsts.purchase ??= game.turn
      }
      const owned = game.seats.reduce((s, p) => s + p.plots.length, 0)
      if (owned * 2 > map.plots.length) firsts.most ??= game.turn
    }
    if (move.type === 'drill') {
      const strike = game.strikes.at(-1)!
      results[strike.outcome]++
      player!.drills++
      if (strike.outcome !== 'dry') player!.hits++
      net[plotOfSite(strike.siteId) - 1] -= strike.cost
    }
    if (move.type === 'pipe') counts.pipelines++
    if (move.type === 'refine') counts.refineries++
    counts.retired += Math.max(0, before.pipes.length - game.pipes.length)
    if (game.auction && (!before.auction || game.auction.index !== before.auction.index)) counts.lots++
    if (
      player &&
      !before.seats.find((s) => s.id === player.id)?.eliminated &&
      game.seats.find((s) => s.id === player.id)?.eliminated
    ) {
      counts.failures++
      firsts.loss ??= game.turn
      player!.eliminatedAt = game.turn
    }
    for (const e of update.entries) {
      if (e.amount < 0 && e.participant !== 'bank')
        seats.find((s) => s.id === e.participant)!.obligations -= e.amount
      if (e.category === 'payment' && e.amount > 0) {
        counts.royalties += e.amount
        seats.find((s) => s.id === e.participant)!.pipeIncome += e.amount
        if (e.fromPlot) net[e.fromPlot - 1] += e.amount
        if (e.plot) net[e.plot - 1] -= e.amount
      }
      if (e.category === 'royalty' && e.amount > 0) {
        const owned = game.seats.find((s) => s.id === e.participant)!.plots
        const live = game.strikes.filter(
          (s) => s.outcome !== 'dry' && !s.capped && owned.includes(plotOfSite(s.siteId)),
        )
        for (const s of live) net[plotOfSite(s.siteId) - 1] += e.amount / live.length
      }
      if (e.category === 'pipeline' && e.amount < 0 && e.fromPlot) net[e.fromPlot - 1] += e.amount
    }
  }
  try {
    for (const [i, id] of ids.entries()) {
      // Alternate real computer seats and scripted humans on mixed tables.
      // Both consume filtered projections and act through the ordinary engine.
      if (config.computerOffers && i % 2) {
        ctx.newSeatId = () => id
        step('host', { type: 'addBot', difficulty: seats[i].style === 'random' ? 'easy' : 'hard' })
        continue
      }
      step(id, {
        type: 'join',
        name: id,
        colour: config.computerOffers
          ? playerColours.find((c) => !game.seats.some((s) => s.colour === c))!
          : id,
      })
      step(id, { type: 'ready', ready: true })
    }
    step(ids[0], { type: 'start' })
    map = boardFor(game)
    if (map.plots.some((p) => !map.edges.some((e) => e.a === p.id || e.b === p.id))) counts.invalidBoard++
    while (!game.report && counts.actions < limit) {
      if (game.planUntil) {
        ctx.at = game.planUntil - seconds * 1000
        step('system', { type: 'timeout' })
        continue
      }
      const offer = game.offer
      const id = offer
        ? offer.by === offer.buyer
          ? offer.seller
          : offer.buyer
        : game.hold
          ? game.active!
          : (game.auction?.bidder ?? game.active!)
      // Discovery is a private decision before the usual acknowledgement.
      const choice =
        game.hold && !game.hold.freeSurvey
          ? { type: 'continue' as const }
          : decide(
              snapshot(game, { actor: id }, connected, [], 0, false),
              id,
              seats.find((s) => s.id === id)!.style,
              rnd,
            )
      if (!choice) {
        error = 'Stalled at ' + game.phase
        break
      }
      step(id, choice)
    }
  } catch (e) {
    counts.rejected++
    error = String(e)
  }
  const standings = frame(game, '').players
  const worth = standings.map((s) => s.cash + s.assets + s.unpaid)
  const winners = game.report?.winners ?? []
  const position = winners.map(
    (id) => ((ids.findIndex((x) => x === id) - ids.findIndex((x) => x === firsts.first) + n) % n) + 1,
  )
  const active = game.seats.reduce((k, s) => k + s.plots.length, 0)
  const drilled = seats.reduce((t, s) => t + s.drills, 0)
  return {
    name,
    seed,
    n,
    turns: game.turn,
    rounds: game.round ?? 0,
    reason: game.report?.reason ?? 'unfinished',
    error,
    stalled: Number(!game.report),
    ...counts,
    estimatedMinutes: ctx.at / 60000,
    cpuMs: performance.now() - timed,
    actionsPerTurn: counts.actions / (game.turn || 1),
    waitSeconds: ((ctx.at / 1000) * (n - 1)) / (game.turn || 1),
    closedPlots: game.closed.length,
    unowned: map.plots.length - active - game.closed.length,
    purchasedPct: (active * 100) / map.plots.length,
    firstPurchase: firsts.purchase,
    majority: firsts.most,
    drilled,
    dryPct: (100 * results.dry) / (drilled || 1),
    wellsPerSeat: standings.reduce((t, p) => t + p.wells, 0) / n,
    productivePlots: net.filter((v) => v > 0).length,
    lossPlots: net.filter((v) => v < 0).length,
    pipesPerSeat: game.pipes.length / n,
    pipeHHI: concentration(seats.map((s) => s.pipeIncome)),
    wealthHHI: concentration(worth),
    bank: game.bank,
    insolvency: Number(game.report?.reason === 'bank'),
    firstLoss: firsts.loss,
    afterLoss: firsts.loss === undefined ? undefined : game.turn - firsts.loss,
    firstWon: Number(position.includes(1)),
    comeback: Number(winners.some((id) => trailing.has(id))),
    winningStyles: seats.filter((s) => winners.includes(s.id)).map((s) => s.style),
    position,
    seats: seats.map((s, i) => ({
      ...s,
      cash: game.seats[i]?.cash,
      worth: worth[i],
      producing: standings[i]?.wells,
    })),
    results,
    trend,
    byCard,
    net,
  }
}
const rates = [originalPurchase, 30, 40, 50]
function experiment(players: number, options: Partial<GameConfig> = {}, name = 'baseline'): Scenario {
  const config = { ...presetConfig('expanded'), maxPlayers: players, ...options }
  return { players, config, name }
}
export function scenarios(group: string): Scenario[] {
  if (group === 'comparison')
    return rates.map((purchasePercent, i) => experiment(12, { purchasePercent }, 'ABCD'[i]))
  if (group === 'spacious')
    return [experiment(12, { purchasePercent: Number(process.argv[5] ?? 30), density: 'spacious' }, 'E')]
  if (group === 'offer-pacing')
    return Array.from({ length: offerLimits.maxInterval }, (_, i) =>
      experiment(
        12,
        { ...presetConfig('sandbox'), computerOffers: true, agreements: true, offerInterval: i + 1 },
        'interval-' + (i + 1),
      ),
    )
  if (group === 'investment')
    return [6, 12].map((n) =>
      experiment(
        n,
        {
          ...presetConfig('sandbox'),
          maxPlayers: n,
          refineries: true,
          agreements: true,
          computerOffers: true,
          purchasePercent: 30,
        },
        'investment-' + n,
      ),
    )
  if (group === 'negotiators')
    return [2, 6, 12].map((n) =>
      experiment(
        n,
        { ...presetConfig('sandbox'), maxPlayers: n, computerOffers: true, agreements: true },
        'mixed-' + n,
      ),
    )
  if (group === 'events')
    return [...eventIds, 'surveyOnly', 'combined'].map((id) => {
      const config = presetConfig('tycoon')
      const all = id === 'combined'
      config.maxPlayers = 6
      config.expansion = id !== 'surveyOnly'
      config.market = all || ['boom', 'crash', 'shortage'].includes(id)
      config.surveys = all || id === 'discovery' || id === 'surveyOnly'
      for (const key of eventIds) config.events[key]!.enabled = all || key === id
      return experiment(6, config, id)
    })
  if (group === 'matrix' || group === 'sample') {
    const cases: Scenario[] = []
    for (const [i, n] of [2, 4, 6, 8, 10, 12].entries()) {
      for (const [j, density] of (['crowded', 'classic', 'spacious', 'frontier'] as const).entries()) {
        for (const [k, economy] of (['tight', 'classic', 'generous'] as const).entries()) {
          for (const [d, deck] of (['original', 'scaled'] as const).entries()) {
            for (const [q, purchasePercent] of rates.entries()) {
              if (group === 'sample' && ((i + j + k) % 2 !== d || (i + j + k) % 4 !== q)) continue
              cases.push(
                experiment(
                  n,
                  { density, economy, deck, purchasePercent },
                  [n, density, economy, deck, purchasePercent].join('_'),
                ),
              )
            }
          }
        }
      }
    }
    return cases
  }
  const input = JSON.parse(readFileSync(group, 'utf8'))
  if (Array.isArray(input))
    return input.map((s: Scenario) => ({ ...s, config: validateSetup({ config: s.config }).config }))
  const { config } = validateSetup(input)
  return [experiment(config.maxPlayers, config, 'custom')]
}
type Row = ReturnType<typeof simulate>
export function summary(rows: Row[]) {
  const r = rows[0]
  const numeric = Object.keys(r).filter(
    (k) => rows.some((row) => typeof row[k as keyof Row] === 'number') && k !== 'seed',
  )
  const result: Record<string, string | number> = { name: r.name, runs: rows.length }
  for (const key of numeric) {
    const values = rows.flatMap((row) => {
      const v = row[key as keyof Row]
      return typeof v === 'number' ? [v] : []
    })
    result[key] = Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(4))
  }
  for (const style of strategies) {
    const competitors = rows.flatMap((r) => r.seats.filter((s) => s.style === style)).length
    if (competitors)
      result['win_' + style] =
        rows.flatMap((r) => r.winningStyles.filter((s) => s === style)).length / competitors
  }
  for (let i = 1; i <= r.n; i++)
    result['win_' + i] = rows.filter((r) => r.position.includes(i)).length / rows.length
  return result
}
function csv(rows: object[]) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const field = (v: unknown) =>
    '"' + String(typeof v === 'object' ? JSON.stringify(v) : (v ?? '')).replaceAll('"', '""') + '"'
  return (
    [
      keys.join(','),
      ...rows.map((r) => keys.map((k) => field((r as Record<string, unknown>)[k])).join(',')),
    ].join('\n') + '\n'
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [group = 'sample', runs = '1', output = '.local/balance-' + group] = process.argv.slice(2)
  const count = Number(runs)
  if (!Number.isSafeInteger(count) || count < 1) throw Error('Seed count must be a positive integer.')
  const matrix = scenarios(group)
  const firstSeed = Number(process.env.KING_OIL_FIRST_SEED ?? 0)
  if (!Number.isSafeInteger(firstSeed) || firstSeed < 0 || firstSeed + count > 2 ** 32)
    throw Error('Invalid seed range')
  mkdirSync(output, { recursive: true })
  const report = []
  for (const [i, s] of matrix.entries()) {
    if (
      !/^[\w.-]+$/.test(s.name) ||
      !Number.isInteger(s.players) ||
      s.players < 2 ||
      s.players > s.config.maxPlayers
    )
      throw Error('Invalid matrix row')
    const rows = Array.from({ length: count }, (_, i) => simulate(s, firstSeed + i))
    const base = resolve(output, i + '-' + s.name)
    writeFileSync(base + '.json', JSON.stringify({ scenario: s, rows }))
    writeFileSync(base + '.csv', csv(rows))
    report.push(summary(rows))
    console.log(
      i + 1 + '/' + matrix.length,
      s.name,
      report.at(-1)?.turns,
      report.at(-1)?.stalled,
      rows.find((r) => r.error)?.error ?? '',
    )
    if (rows.some((row) => row.error || row.stalled || row.deckErrors || row.invalidBoard || row.moneyErrors))
      process.exitCode = 1
  }
  writeFileSync(resolve(output, 'summary.csv'), csv(report))
  writeFileSync(resolve(output, 'summary.json'), JSON.stringify(report, null, 2))
}
