import { plots, sites, startingCash, supply, type Site } from '@king/config'
import type { Action, Colour, Outcome, Preview, Seat, Snapshot } from '@king/protocol'

export const host = 'host'
const bank = 'bank'

type Player = Omit<Seat, 'connected' | 'cash'> & { cash: number }
export type Game = Omit<Snapshot, 'seats'> & { seats: Player[] }
export type Move = Action | { type: 'join'; name: string; colour: Colour }
export interface Context {
  connected: ReadonlySet<string>
  at: number
  tieBreak: 0 | 1
  drill: (site: Site) => { outcome: Outcome; cost: number }
}

export interface Posting {
  category: 'opening' | 'allocation' | 'return' | 'land' | 'drill'
  participant: string
  counterparty: string | null
  plot: number | null
  amount: number
  balance: number
}

export class RuleError extends Error {}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message)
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

// One check for both ephemeral previews and durable purchases/drills.
// This path does not inspect the underground settings or sample an outcome.
function activePlayer(game: Game, actor: string) {
  const player = game.seats.find((s) => s.id === actor)
  check(player && game.active === actor, 'Wait for your turn.')
  check(!game.paused, 'The host has paused play.')
  return player
}

function offer(game: Game, plot: number) {
  check(game.phase === 'land', 'Land sales are closed.')
  const property = plots.find((p) => p.id === plot)
  check(property, 'Unknown plot.')
  check(!game.seats.some((s) => s.plot === plot), 'That plot is already owned.')
  return property
}

function availableSite(game: Game, player: Player, siteId: string) {
  check(game.phase === 'drill', 'Drilling is not open.')
  const site = sites.find((s) => s.id === siteId)
  check(site && site.plot === player.plot, 'Choose a socket on your own plot.')
  check(!game.strikes.some((s) => s.siteId === site.id), 'That socket is already drilled.')
  return site
}

export function validatePreview(game: Game, actor: string, target: NonNullable<Preview>) {
  const player = activePlayer(game, actor)
  if (target.siteId === undefined) {
    if (game.phase === 'drill') check(player.plot === target.plot, 'Choose your own plot.')
    else offer(game, target.plot)
  } else {
    check(availableSite(game, player, target.siteId).plot === target.plot, 'Wrong plot.')
  }
}

// Random choices and time come from the adapter. The input state is never mutated.
export function apply(previous: Game, actor: string, move: Move, context: Context) {
  const game = structuredClone(previous)
  const entries: Posting[] = []
  function transfer(
    player: Player,
    amount: number,
    category: Posting['category'],
    plot: number | null = null,
  ) {
    check(
      Number.isSafeInteger(amount) && player.cash + amount >= 0 && game.bank >= amount,
      'Insufficient cash.',
    )
    player.cash += amount
    game.bank -= amount
    entries.push(
      { category, participant: player.id, counterparty: bank, plot, amount, balance: player.cash },
      { category, participant: bank, counterparty: player.id, plot, amount: -amount, balance: game.bank },
    )
  }

  const players = game.seats
  const lobby = game.phase === 'lobby'
  switch (move.type) {
    case 'join': {
      check(lobby && players.length < 2, 'This room is full or has started.')
      check(!players.some((s) => s.colour === move.colour), 'That colour is taken. Pick another.')
      check(!players.some((s) => s.name.toLowerCase() === move.name.toLowerCase()), 'That name is taken.')
      const player = { id: actor, colour: move.colour, name: move.name, ready: false, cash: 0, plot: null }
      transfer(player, startingCash, 'allocation')
      players.push(player)
      break
    }
    case 'remove': {
      const player = players.find((s) => s.id === move.seatId)
      check(actor === host && lobby && player, 'Only the host can remove a player in the lobby.')
      transfer(player, -player.cash, 'return')
      game.seats = players.filter((s) => s !== player)
      break
    }
    case 'ready': {
      const player = players.find((s) => s.id === actor)
      check(player && lobby, 'Only players in the lobby can ready up.')
      player.ready = move.ready
      break
    }
    case 'start':
      check(actor === host && lobby, 'Only the host can start from the lobby.')
      check(
        players.length === 2 && players.every((s) => s.ready && context.connected.has(s.id)),
        'Both players must be connected and ready.',
      )
      game.phase = 'land'
      game.active = players[0].id
      game.events.push('Land sales opened.')
      break
    case 'pause':
      check(
        actor === host && !lobby && game.phase !== 'finished',
        'Only the host can pause or resume a live game.',
      )
      game.paused = move.paused
      break
    case 'buy': {
      const player = activePlayer(game, actor)
      const property = offer(game, move.plot)
      check(player.plot === null, 'You already own a plot.')
      transfer(player, -property.price, 'land', move.plot)
      player.plot = move.plot
      game.events.push(
        `${player.name} bought plot ${move.plot} for $${property.price.toLocaleString('en-US')}.`,
      )
      const next = players.find((s) => s.plot === null)
      if (next) {
        game.active = next.id
      } else {
        const prices = players.map((s) => plots.find((p) => p.id === s.plot)!.price)
        const first = prices[0] === prices[1] ? context.tieBreak : prices.indexOf(Math.max(...prices))
        game.active = players[first].id
        game.turn = 1
        game.phase = 'drill'
        game.events.push(`${players[first].name} drills first.`)
      }
      break
    }
    case 'drill': {
      const player = activePlayer(game, actor)
      const site = availableSite(game, player, move.siteId)
      const { cost, outcome } = context.drill(site)
      transfer(player, -cost, 'drill', site.plot)
      game.strikes.push({ siteId: site.id, seatId: actor, cost, outcome, at: context.at })
      const result = outcome === 'dry' ? 'a dry hole' : `${outcome} oil`
      game.events.push(
        `${player.name} found ${result} on plot ${site.plot} · $${cost.toLocaleString('en-US')}.`,
      )
      const next = players[(players.indexOf(player) + 1) % players.length]
      const hasSite = sites.some(
        (s) => s.plot === next.plot && !game.strikes.some((hit) => hit.siteId === s.id),
      )
      // Review slice only. No further charges, bankruptcy or scoring until the full rules.
      if (!hasSite || next.cash < 6000) {
        game.active = null
        game.phase = 'finished'
        game.events.push('Practice complete.')
      } else {
        game.active = next.id
        game.turn++
      }
      break
    }
  }

  game.revision++
  return { game, entries }
}
