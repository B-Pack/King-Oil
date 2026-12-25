import { places } from './activity'
import { plots, supply, wells, wellValue, pipePrice, inventory, owner, plotOfSite } from '@king/config'
import type { Action, Card, Colour, Debt, Frame, Outcome, Seat, Snapshot, Standing } from '@king/protocol'
import type { Site } from '@king/config'
export const host = 'host'
export const bank = 'bank'
export class RuleError extends Error {}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message)
}
export type Player = Omit<Seat, 'connected' | 'cash'> & { cash: number }
export type Game = Omit<Snapshot, 'seats' | 'ledger'> & {
  seats: Player[]
  deck: Card[]
  cursor: number
  queue: Debt[]
  nextTurn: string | null
  openingSkipped?: string[]
  history: Frame[]
  netPipes: Record<string, number>
}
export type Move =
  | Action
  | { type: 'join'; mark?: Seat['mark']; name: string; colour: Colour; company?: string }
  | { type: 'expire' }
  | { type: 'timeout' }
export interface Context {
  connected: ReadonlySet<string>
  at: number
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

export function openRoom(code: string, publicCash: boolean) {
  const game: Game = {
    code,
    publicCash,
    bank: supply,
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
    amount: supply,
    balance: supply,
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

export function shuffle(random: Context['random']) {
  const cards = inventory.slice()
  for (let i = cards.length - 1; i > 0; i--) {
    const j = random(i + 1)
    const a = cards[i]
    cards[i] = cards[j]
    cards[j] = a
  }
  return cards
}
export function frame(game: Game, event: string, drills: Game['strikes'] = []): Frame {
  const players: Standing[] = game.seats.map((s) => {
    const land = s.plots.reduce((v, id) => v + plots[id - 1].price, 0)
    const n = s.plots.reduce((v, id) => v + wells(game, id), 0)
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
      assets: land + n * wellValue + pipes * pipePrice,
      eliminated: s.eliminated,
    }
  })
  const result: Frame = { turn: game.turn, revision: game.revision, event, bank: game.bank, players }
  if (drills.length) result.drills = drills.map(({ seatId, outcome }) => ({ seatId, outcome }))
  return result
}
export function finish(game: Game, reason: 'bank' | 'solvent') {
  const final = frame(game, 'Final standings').players.filter((s) => !s.eliminated)
  const score = (s: Standing) => s.cash + s.unpaid + s.assets
  const best = Math.max(...final.map(score))
  const winners = final.filter((s) => score(s) === best).map((s) => s.seatId)
  game.phase = 'finished'
  game.active = null
  game.events.push(
    reason === 'bank' ? 'The bank is empty. Final scores are in.' : 'Only one company remains.',
  )
  game.report = { reason, winners, history: game.history }
}

export function changeOwner(game: Game, plot: number, buyer?: Player) {
  const seller = owner(game, plot)
  check(seller, 'Property has no seller.')
  seller.plots = seller.plots.filter((n) => n !== plot)
  if (buyer) buyer.plots.push(plot)
  else {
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
