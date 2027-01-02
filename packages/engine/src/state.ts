import { teamResults } from './extensions'
import { places } from './activity'
import {
  boardFor,
  gamePlan,
  fieldPlan,
  setupSchema,
  supply,
  wellValue,
  pipePrice,
  inventory,
  owner,
  plotOfSite,
} from '@king/config'
import type {
  Action,
  Card,
  Colour,
  CompanyFinance,
  Debt,
  Frame,
  GameConfig,
  OfferReceipt,
  Outcome,
  Report,
  Seat,
  Snapshot,
  Standing,
  Survey,
} from '@king/protocol'
import type { Site } from '@king/config'
export const host = 'host'
export const bank = 'bank'
export class RuleError extends Error {}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message)
}
export type Player = Omit<Seat, 'connected' | 'cash'> & { cash: number }
export type Game = Omit<
  Snapshot,
  | 'adminId'
  | 'canSkipTurn'
  | 'seats'
  | 'ledger'
  | 'surveys'
  | 'maxBid'
  | 'computerContacts'
  | 'offerInbox'
  | 'finance'
  | 'auctionProduction'
> & {
  mutedOffers?: string[]
  negotiationPrices?: OfferReceipt['prices']
  privateReceipts?: Record<string, OfferReceipt[]>
  approaches?: { turn: number; round: number; from: string; to: string }[]
  lobbyTerrain?: number
  seats: Player[]
  deck: Card[]
  cursor: number
  queue: Debt[]
  nextTurn: string | null
  openingSkipped?: string[]
  roundRemaining?: string[]
  matchPausedAt?: number
  timing?: { startedAt: number; lastAt: number; turnMs: Record<string, number> }
  drillDueAt?: number
  maxBids?: Record<string, number>
  privateSurveys?: Record<string, Survey[]>
  history: Frame[]
  netPipes: Record<string, number>
  // These are attribution records, never additional money postings.
  productionBook?: {
    incomplete?: true
    rows: (CompanyFinance['production'][number] & { seatId: string })[]
  }
}
export type Move =
  | Action
  | { type: 'join'; mark?: Seat['mark']; name: string; colour: Colour; company?: string }
  | { type: 'settleDrill' }
  | { type: 'expire' }
  | { type: 'timeout' }
export interface Context {
  /** Omit intermediate presentation frames for in-process balance runs. */
  headless?: boolean
  connected: ReadonlySet<string>
  at: number
  /** Server-supplied identity when restoring the original seating order in a rematch. */
  returningBot?: Pick<Player, 'name' | 'colour'>
  newSeatId?: () => string
  random: (upperExclusive: number) => number
  drill: (site: Site) => { outcome: Outcome; cost: number }
}
export type Posting = Omit<Debt, 'to'> & {
  participant: string
  counterparty: string | null
  balance: number
  // A forfeit can also start the next turn and charge its first invoice.
  turn?: number
}

export function openRoom(code: string, publicCash: boolean, config?: GameConfig) {
  // The transport also validates setup, but simulations and imports may
  // open rooms directly. Keep the same bounds on every entry path.
  if (config) {
    const setup = setupSchema.safeParse({ config })
    if (!setup.success) throw new RuleError(setup.error.issues.map((i) => i.message).join(' '))
  }
  const plan = config && gamePlan(config, config.maxPlayers)
  const game: Game = {
    code,
    publicCash,
    ...(config && { config: structuredClone(config), plotCount: plan?.plotCount }),
    bank: plan?.supply ?? supply,
    seats: [],
    active: null,
    revision: 0,
    phase: 'lobby',
    paused: false,
    turn: 0,
    strikes: [],
    events: [],
    hold: null,
    card: null,
    remaining: 0,
    closed: [],
    pipes: [],
    debt: null,
    auction: null,
    offer: null,
    report: null,
    deck: [],
    cursor: 0,
    queue: [],
    nextTurn: null,
    history: [],
    netPipes: {},
  }
  const opening: Posting = {
    category: 'opening',
    participant: bank,
    counterparty: null,
    plot: null,
    amount: game.bank,
    balance: game.bank,
  }
  return { game, entries: [opening] }
}

// Earlier practice sessions kept only their latest balance and one holding.
// Carry that baseline forward without inventing a Wildcat or retroactive fees.
export function upgrade(raw: Game): Game {
  if (Array.isArray(raw.deck)) {
    if (raw.report && !raw.report.places) raw.report.places = places(raw.report)
    return raw
  }
  const game = { ...openRoom(raw.code, raw.publicCash).game, ...raw }
  game.seats = raw.seats.map((s) => {
    const { plot, ...seat } = s as Player & { plot?: number }
    return { ...seat, plots: plot ? [plot] : [], eliminated: false, unpaid: 0 }
  })
  if (game.phase === 'drill' || game.phase === 'finished') {
    game.phase = 'draw'
    game.active ??= game.seats.find((s) => s.id !== game.strikes.at(-1)?.seatId)?.id ?? game.seats[0].id
    game.events.push('Practice save imported. Begin with a fresh Wildcat.')
  }
  if (game.phase !== 'lobby') game.history.push(frame(game, 'Practice save', game.strikes))
  return game
}

// Reprice only the provisional float. Keep the original ledger and every seat.
// Return overpayments before reducing supply, then fund any increases.
export function configureLobby(game: Game, entries: Posting[], move: Extract<Move, { type: 'configure' }>) {
  const parsed = setupSchema.safeParse(move.setup)
  check(parsed.success && typeof move.publicCash === 'boolean', 'Invalid lobby settings.')
  const { config } = parsed.data
  check(game.seats.length <= config.maxPlayers, 'Increase capacity to fit everyone already seated.')
  check(
    game.seats.some((s) => !s.bot) || game.seats.length < config.maxPlayers,
    'Leave a seat for a human player.',
  )
  const plan = gamePlan(config, config.maxPlayers)
  let total = game.bank
  for (const seat of game.seats) {
    total += seat.cash
    if (seat.cash > config.startingCash)
      post(game, entries, seat.id, {
        to: bank,
        amount: seat.cash - config.startingCash,
        category: 'return',
        plot: null,
      })
    seat.ready = !!seat.bot
  }
  const amount = plan.supply - total
  if (amount) {
    game.bank += amount
    entries.push({
      category: 'opening',
      participant: bank,
      counterparty: null,
      plot: null,
      amount,
      balance: game.bank,
    })
  }
  for (const seat of game.seats) {
    if (seat.cash < config.startingCash)
      post(game, entries, bank, {
        to: seat.id,
        amount: config.startingCash - seat.cash,
        category: 'allocation',
        plot: null,
      })
  }
  game.config = config
  game.plotCount = plan.plotCount
  game.publicCash = move.publicCash
  if (config.turnSeconds) game.inactivity = false
}

// Before the first turn only, retire any unused seat allotments in the
// provisional lobby float. The opening adjustment has no player counterparty.
// In play, bank and company postings are always paired.
export function prepareTable(game: Game, entries: Posting[], random: Context['random']) {
  game.productionBook = { rows: [] }
  const config = game.config
  if (!config) return shuffle(random)
  const plan = gamePlan(config, game.seats.length)
  check(!plan.errors.length, plan.errors.join(' '))
  check(plan.reserve >= 0 && plan.reserve <= game.bank, 'Invalid opening reserve.')
  game.plotCount = plan.plotCount
  // The same terrain is used in the lobby and during play. Old saves and
  // simulations that did not allocate it in advance can still start.
  if (fieldPlan(config, game.seats.length).terrain !== undefined)
    game.terrain = game.lobbyTerrain ?? random(0x40000000)
  delete game.lobbyTerrain
  if (game.bank !== plan.reserve) {
    entries.push({
      category: 'opening',
      participant: bank,
      counterparty: null,
      plot: null,
      amount: plan.reserve - game.bank,
      balance: plan.reserve,
    })
    game.bank = plan.reserve
  }
  return shuffle(random, plan.cards)
}

export function shuffle(random: Context['random'], source = inventory) {
  const cards = source.slice()
  for (let i = cards.length - 1; i > 0; i--) {
    const j = random(i + 1)
    const a = cards[i]
    cards[i] = cards[j]
    cards[j] = a
  }
  return cards
}
export function frame(game: Game, event: string, drills: Game['strikes'] = []): Frame {
  const { plots } = boardFor(game)
  const producing = new Uint16Array(plots.length + 1)
  for (const strike of game.strikes)
    if (!strike.capped && strike.outcome !== 'dry') producing[plotOfSite(strike.siteId)]++
  const players: Standing[] = game.seats.map((s) => {
    const land = s.plots.reduce((v, id) => v + plots[id - 1].price, 0)
    const n = s.plots.reduce((v, id) => v + producing[id], 0)
    const pipes = game.pipes.filter((p) => s.plots.includes(p.from)).length
    return {
      seatId: s.id,
      cash: s.cash,
      plots: s.plots.length,
      land,
      wells: n,
      pipes,
      netPipes: game.netPipes[s.id] ?? 0,
      unpaid: s.unpaid,
      // Outstanding principal offsets cash raised by borrowing. The lender
      // retains a receivable until repayment or the debtor's bankruptcy.
      assets:
        land +
        n * wellValue +
        pipes * pipePrice +
        (game.loans ?? []).reduce(
          (sum, l) => sum + (l.lender === s.id ? l.principal : l.borrower === s.id ? -l.principal : 0),
          0,
        ),
      eliminated: s.eliminated,
    }
  })
  const result: Frame = { turn: game.turn, revision: game.revision, event, bank: game.bank, players }
  if (drills.length) result.drills = drills.map(({ seatId, outcome }) => ({ seatId, outcome }))
  return result
}
export function finish(game: Game, reason: Report['reason']) {
  const players = frame(game, 'Final standings').players
  const teams = teamResults(game, players, reason === 'production')
  const final = players.filter((s) => !s.eliminated)
  const score = (s: Standing) => (reason === 'production' ? s.wells : s.cash + s.unpaid + s.assets)
  const best = Math.max(...final.map(score))
  const winners = teams.length
    ? teams.filter((t) => t.place === 1).flatMap((t) => t.members)
    : final.filter((s) => score(s) === best).map((s) => s.seatId)
  game.phase = 'finished'
  game.active = null
  game.remaining = 0
  game.nextTurn = null
  const message: Record<Report['reason'], string> = {
    bank: 'The bank is empty. Final scores are in.',
    solvent: 'Only one company remains.',
    rounds: 'The final round has settled. Compare net worth.',
    minutes: 'Time is up and the round has settled. Compare net worth.',
    worth: 'The net worth target was reached.',
    production: 'The production target was reached. Compare producing wells.',
  }
  game.events.push(teams.length && reason === 'solvent' ? 'Only one team remains.' : message[reason])
  game.report = { reason, winners, ...(teams.length && { teams }), history: game.history }
}

export function changeOwner(game: Game, plot: number, buyer?: Player) {
  if (game.contracts) game.contracts = game.contracts.filter((c) => c.from !== plot && c.to !== plot)
  const seller = owner(game, plot)
  check(seller, 'Property has no seller.')
  seller.plots = seller.plots.filter((n) => n !== plot)
  if (buyer) buyer.plots.push(plot)
  else {
    if (game.plants) game.plants = game.plants.filter((id) => id !== plot)
    game.closed.push(plot)
    game.strikes = game.strikes.filter((s) => plotOfSite(s.siteId) !== plot)
    game.pipes = game.pipes.filter((p) => p.from !== plot && p.to !== plot)
  }
}

// All movement is double-entry. In particular an entitlement in excess of the
// bank is not money. Only the amount physically paid appears in the cash books.
export function post(game: Game, entries: Posting[], from: string, charge: Debt, turn?: number) {
  const { amount, to, ...fields } = charge
  check(Number.isSafeInteger(amount) && amount >= 0 && from !== to, 'Invalid amount or participant.')
  for (const [id, other, delta] of [
    [from, to, -amount],
    [to, from, amount],
  ] as const) {
    const seat = game.seats.find((s) => s.id === id)
    check(seat || id === bank, 'Unknown participant.')
    const balance = (seat?.cash ?? game.bank) + delta
    check(balance >= 0, 'Insufficient cash.')
    if (seat) seat.cash = balance
    else game.bank = balance
    if (charge.category === 'payment') game.netPipes[id] = (game.netPipes[id] ?? 0) + delta
    entries.push({
      ...fields,
      participant: id,
      counterparty: other,
      amount: delta,
      balance,
      ...(turn === undefined ? {} : { turn }),
    })
  }
}
export const money = (amount: number) => '$' + amount.toLocaleString('en-US')
