import { z } from 'zod'
import {
  eventIds,
  type Card,
  type GameConfig,
  type GameSetup,
  type EventId,
  type Preset,
} from '@king/protocol'
import { inventory, offerLimits } from './rules'
import { startingCash, supply } from './index'

export const originalPurchase = (100 * inventory.filter((c) => c.purchase).length) / inventory.length
const dollars = (v: number) => '$' + v.toLocaleString('en-US')
function describe(c: Card) {
  if (c.kind === 'fire')
    return 'Cap one well per five producing wells or fraction, up to three. No drilling or land purchase.'
  const receipt =
    c.kind === 'royalty' ? dollars(c.rate) + ' per producing well' : '$500 total, even with no wells'
  return (
    receipt +
    '. Drill ' +
    (c.max === 1 ? 'one well' : '1–' + c.max + ' wells') +
    '. ' +
    (c.purchase ? 'One optional purchase.' : 'No purchase.')
  )
}
function classicCards() {
  const variants = new Map<string, Card[]>()
  for (const c of inventory) {
    const id = [c.kind, c.rate, c.max, c.purchase ? 'land' : 'none'].join('-')
    const copies = variants.get(id) ?? []
    copies.push(c)
    variants.set(id, copies)
  }
  return [...variants].map(([id, copies]) => {
    const effect = copies[0]
    return {
      id,
      name:
        effect.kind === 'fire'
          ? 'Fire'
          : effect.kind === 'depletion'
            ? 'Depletion'
            : dollars(effect.rate) + ' royalty · ' + effect.max + ' max' + (effect.purchase ? ' + land' : ''),
      description: describe(effect),
      category: effect.kind,
      effect,
      quantity: copies.length,
      expansion: false,
      enabled: true,
      duration: 'draw',
      target: 'self',
    }
  })
}
export const cardRegistry = classicCards()
function event(
  id: EventId,
  name: string,
  description: string,
  value: number,
  unit: string,
  target = 'self',
  duration = 'draw',
  dependency?: 'market' | 'surveys',
) {
  return {
    id,
    name,
    description,
    category: 'event',
    quantity: 1,
    value,
    unit,
    target,
    duration,
    dependency,
    enabled: false,
    expansion: true,
    effect: { kind: 'event', event: id } as const,
  }
}
export const eventRegistry = [
  event(
    'boom',
    'Oil boom',
    'Increase production royalties for all companies for one circuit.',
    20,
    '%',
    'global',
    'circuit',
    'market',
  ),
  event(
    'grant',
    'Government drilling grant',
    'Receive a one-time bank subsidy for drilling expenses.',
    2000,
    '$',
  ),
  event(
    'technology',
    'Improved drilling technology',
    'Discount the next drill, down to a minimum of zero.',
    1000,
    '$',
    'self',
    'next drill',
  ),
  event(
    'discovery',
    'Geological discovery',
    'Choose your own or vacant land for one free private survey. Requires four open sites.',
    0,
    '',
    'self',
    'draw',
    'surveys',
  ),
  event('rebate', 'Tax rebate', 'Receive a one-time rebate from the bank.', 1500, '$'),
  event(
    'shortage',
    'Regional oil shortage',
    'Raise production royalties on wells in the affected region for one circuit.',
    25,
    '%',
    'region',
    'circuit',
    'market',
  ),
  event(
    'crash',
    'Oil market crash',
    'Reduce production royalties for all companies for one circuit.',
    20,
    '%',
    'global',
    'circuit',
    'market',
  ),
  event('failure', 'Equipment failure', 'Pay the bank for repairs.', 2000, '$'),
  event('inspection', 'Pipeline inspection', 'Pay the bank per eligible pipeline.', 500, '$/line'),
  event(
    'moratorium',
    'Drilling moratorium',
    'Suspend drilling here for one circuit. If all unused sites are blocked, skip drilling without a fine.',
    0,
    '',
    'region',
    'circuit',
  ),
]
// Settle the event (including any repair bill) before drawing again.
export function drawsAgain(id?: EventId) {
  return id !== undefined && id !== 'inspection'
}

export function teamSizes(players: number) {
  if (!Number.isInteger(players) || players < 4 || players > 12) return []
  return Array.from({ length: Math.floor(players / 2) - 1 }, (_, i) => i + 2).filter(
    (size) => players % size === 0,
  )
}
export function rosterTeams(seats: readonly { id: string }[], size?: number) {
  if (!size || !teamSizes(seats.length).includes(size)) return []
  const n = seats.length / size
  return Array.from({ length: n }, (_, i) => seats.filter((_, j) => j % n === i).map((s) => s.id))
}
export function teamNumber(room: { seats: readonly { id: string }[]; config?: GameConfig }, id: string) {
  return rosterTeams(room.seats, room.config?.teamSize).findIndex((t) => t.includes(id)) + 1
}
export function presetConfig(preset: Preset): GameConfig {
  const classic = preset === 'classic'
  const tycoon = preset === 'tycoon'
  return {
    version: 1,
    preset,
    maxPlayers: classic ? 4 : 12,
    density: 'classic',
    properties: null,
    mapShape: 'auto',
    economy: 'classic',
    startingCash,
    supply: null,
    deck: classic ? 'original' : 'scaled',
    quantities: Object.fromEntries(cardRegistry.map((c) => [c.id, c.quantity])),
    purchasePercent: originalPurchase,
    reshuffle: 'empty',
    expansion: tycoon,
    events: Object.fromEntries(
      eventRegistry.map((e) => [e.id, { enabled: tycoon, quantity: e.quantity, value: e.value }]),
    ),
    market: tycoon,
    portfolios: false,
    surveys: tycoon,
    surveyPrice: 2500,
    turnSeconds: 0,
    auctionSeconds: 15,
    autoBid: false,
    planning: false,
    victory: 'classic',
    target: 12,
    assistance: 'standard',
    intro: true,
    hints: true,
    walkthroughs: true,
  }
}
const int = (min: number, max: number) => z.number().int().min(min).max(max)
const bool = z.boolean()
const schema = z.strictObject({
  version: z.literal(1),
  preset: z.enum(['classic', 'expanded', 'tycoon', 'sandbox']),
  maxPlayers: int(2, 12),
  density: z.enum(['crowded', 'classic', 'spacious', 'frontier']),
  properties: int(7, 81).nullable(),
  mapShape: z.enum(['auto', 'rectangular', 'odd']).default('auto'),
  economy: z.enum(['tight', 'classic', 'generous', 'abundant', 'custom']),
  startingCash: int(12000, 500000),
  supply: int(24000, 10000000).nullable(),
  deck: z.enum(['original', 'scaled', 'custom']),
  quantities: z.record(z.enum(cardRegistry.map((c) => c.id)), int(0, 100)),
  purchasePercent: z.number().min(0).max(100),
  reshuffle: z.enum(['empty', 'each']),
  expansion: bool,
  events: z.partialRecord(
    z.enum(eventIds),
    z.strictObject({ enabled: bool, quantity: int(1, 20), value: int(0, 100000) }),
  ),
  market: bool,
  computerOffers: bool.optional(),
  offerSeconds: int(offerLimits.minSeconds, offerLimits.maxSeconds).optional(),
  offerInterval: int(1, offerLimits.maxInterval).optional(),
  agreements: bool.optional(),
  refineries: bool.optional(),
  portfolios: bool.optional(),
  surveys: bool,
  surveyPrice: int(0, 100000),
  turnSeconds: z.union([z.literal(0), int(10, 3600)]),
  auctionSeconds: int(5, 120),
  finance: bool.optional(),
  autoBid: bool,
  teamSize: int(2, 6).optional(),
  teamGifts: bool.optional(),
  planSeconds: int(10, 90).optional(),
  planning: bool,
  victory: z.enum(['classic', 'solvent', 'minutes', 'rounds', 'worth', 'production']),
  target: int(1, 10000000),
  assistance: z.enum(['beginner', 'standard', 'experienced', 'custom']),
  intro: bool,
  hints: bool,
  walkthroughs: bool,
})
export const setupSchema = z
  .strictObject({ config: schema, seed: z.string().trim().max(96).optional() })
  .superRefine(({ config: c }, ctx) => {
    for (const error of gamePlan(c, c.maxPlayers).errors) ctx.addIssue({ code: 'custom', message: error })
  })
export function validateSetup(input: unknown): GameSetup {
  const parsed = setupSchema.safeParse(input)
  if (!parsed.success)
    throw Error(parsed.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(' · '))
  return parsed.data
}
// Hamilton allocation. Split by printed drilling allowance first, then
// apportion each group by printed multiplicity. Ties follow inventory order.
function allocate(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0)
  const counts = weights.map((w) => Math.floor((w * total) / sum))
  const order = weights.map((w, i) => ({ i, r: (w * total) % sum })).sort((a, b) => b.r - a.r || a.i - b.i)
  const left = total - counts.reduce((a, b) => a + b, 0)
  for (let i = 0; i < left; i++) counts[order[i].i]++
  return counts
}
function baseDeck(c: GameConfig, n: number): Card[] {
  if (c.preset === 'classic' || c.deck === 'original') return inventory.map((card) => ({ ...card }))
  if (c.deck === 'custom')
    return cardRegistry.flatMap(({ id, effect }) =>
      Array.from({ length: Math.max(0, Math.min(c.quantities[id] || 0, 100)) }, () => ({ ...effect })),
    )
  const groups = [1, 2, 3, 4, 0].map((max) => cardRegistry.filter((v) => v.effect.max === max))
  const totals = allocate(
    groups.map((g) => g.reduce((s, v) => s + v.quantity, 0)),
    Math.round((n * inventory.length) / 4),
  )
  return groups.flatMap((group, i) => {
    const counts = allocate(
      group.map((v) => v.quantity),
      totals[i],
    )
    return group.flatMap(({ effect }, k) => Array.from({ length: counts[k] }, () => ({ ...effect })))
  })
}
// Only royalty cards permit a modified land flag. Spread changes across
// rates and allowances without changing a single payment or drilling limit.
function purchaseFlags(cards: Card[], target: number) {
  const delta = target - cards.filter((c) => c.purchase).length
  const options = cards.filter((c) => c.kind === 'royalty' && c.purchase === delta < 0)
  const count = Math.min(Math.abs(delta), options.length)
  for (let i = 0; i < count; i++)
    options[Math.floor(((i + 0.5) * options.length) / count)].purchase = delta > 0
  return target - cards.filter((c) => c.purchase).length
}
export function fieldPlan(c: GameConfig, players: number, terrain = 0) {
  const classic = c.preset === 'classic'
  const density = { crowded: 0.75, classic: 1, spacious: 1.25, frontier: 1.5 }[c.density]
  const plotCount = classic ? 18 : (c.properties ?? Math.round(((18 * players) / 4) * density))
  const odd = c.mapShape === 'odd' || ((c.mapShape ?? 'auto') === 'auto' && players === 12)
  return { plotCount, terrain: odd && plotCount !== 18 ? terrain : undefined }
}

export function gamePlan(c: GameConfig, players: number) {
  const classic = c.preset === 'classic'
  const { plotCount } = fieldPlan(c, players)
  const factor = { tight: 0.75, classic: 1, generous: 1.25, abundant: 1.5, custom: 1 }[c.economy]
  const funds = classic ? supply : (c.supply ?? Math.round(((supply * players) / 4) * factor))
  const reserve = funds - players * c.startingCash
  const cards = baseDeck(c, players)
  const errors: string[] = [],
    warnings: string[] = []
  if (c.teamSize && !teamSizes(players).includes(c.teamSize))
    errors.push('Fill at least two equal teams of ' + c.teamSize + ' before starting.')
  if (c.teamGifts && !c.teamSize) errors.push('Transfers require teams.')
  if (!c.computerOffers && (c.offerSeconds !== undefined || c.offerInterval !== undefined))
    errors.push('Enable computer offers before changing their pace.')
  if (c.planSeconds && !c.planning) errors.push('Enable private planning first.')
  if (players < 2 || players > c.maxPlayers) errors.push('Choose a roster within the table capacity.')
  if (
    classic &&
    (c.maxPlayers > 4 ||
      c.properties !== null ||
      c.density !== 'classic' ||
      c.economy !== 'classic' ||
      c.supply !== null ||
      c.startingCash !== startingCash ||
      c.deck !== 'original' ||
      c.purchasePercent !== originalPurchase ||
      c.reshuffle !== 'empty' ||
      c.victory !== 'classic' ||
      c.turnSeconds ||
      c.auctionSeconds !== 15 ||
      c.computerOffers ||
      c.finance ||
      c.autoBid ||
      c.planning)
  )
    errors.push('These settings require an expanded table.')
  if (
    (classic || c.preset === 'expanded') &&
    (c.teamSize ||
      c.planSeconds ||
      c.agreements ||
      c.refineries ||
      c.portfolios ||
      c.market ||
      c.surveys ||
      c.expansion)
  )
    errors.push('Use Oil Tycoon or Sandbox for experimental cards and mechanics.')
  if (plotCount < players) errors.push('Each company needs at least one property.')
  else if (plotCount / players < 2) warnings.push('Less than two properties per player.')
  if (reserve < 0) errors.push('The money supply cannot fund the starting balances.')
  else if (reserve < players * 12000)
    warnings.push('Low opening reserve. Bank exhaustion may end play early.')
  if (c.expansion && (c.preset === 'tycoon' || c.preset === 'sandbox')) {
    for (const e of eventRegistry) {
      const cfg = c.events[e.id]
      if (!cfg?.enabled) continue
      if (e.dependency && !c[e.dependency]) {
        errors.push(e.name + ' requires ' + e.dependency + '.')
        continue
      }
      if (e.unit === '%' && (cfg.value < 1 || cfg.value > 90)) errors.push('Market changes must be 1–90%.')
      if (e.unit.startsWith('$') && !cfg.value) errors.push(e.name + ' requires a positive dollar value.')
      for (let i = 0; i < cfg.quantity; i++)
        cards.push({ kind: 'event', event: e.id, value: cfg.value, purchase: false, max: 0, rate: 0 })
    }
  }
  if (!cards.some((c) => c.max > 0) || cards.length > 500)
    errors.push('Include a drilling card and use at most 500 cards.')
  if (!classic && purchaseFlags(cards, Math.round((cards.length * c.purchasePercent) / 100)))
    warnings.push('Not enough eligible royalty cards to reach the requested purchase rate.')
  const buys = cards.filter((card) => card.purchase).length
  if (buys < 0.1 * cards.length)
    warnings.push('Few purchase opportunities. Expect long gaps between land sales.')
  if (Math.abs(100 * buys - c.purchasePercent * cards.length) > 0.00001)
    warnings.push('The nearest feasible purchase rate is ' + ((100 * buys) / cards.length).toFixed(2) + '%.')
  if (c.victory === 'production' && c.target > plotCount * 12)
    errors.push('Production target exceeds the entire board.')
  return { plotCount, supply: funds, reserve, cards, warnings, errors }
}
export function victoryLabel(c: GameConfig) {
  if (c.teamSize)
    return (
      'Teams of ' +
      c.teamSize +
      ' · ' +
      {
        classic: 'Last team standing or highest combined worth when the bank empties',
        solvent: 'Last team standing or highest combined worth when the bank empties',
        rounds: 'Highest combined worth after ' + c.target + ' rounds',
        minutes: 'Highest combined worth after the round at ' + c.target + ' minutes',
        worth: 'First team to ' + dollars(c.target) + ' combined worth',
        production: 'First team to ' + c.target + ' producing wells',
      }[c.victory]
    )
  return {
    classic: 'Last solvent company or highest score when the bank empties',
    solvent: 'Last solvent company (bank exhaustion still ends play)',
    rounds: 'Highest net worth after ' + c.target + (c.target === 1 ? ' round' : ' rounds'),
    minutes:
      'Highest net worth at the end of the round after ' +
      c.target +
      (c.target === 1 ? ' minute' : ' minutes'),
    worth: 'First to ' + dollars(c.target) + ' net worth',
    production: 'First to ' + c.target + (c.target === 1 ? ' producing well' : ' producing wells'),
  }[c.victory]
}
