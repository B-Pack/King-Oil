import type { Game } from '@king/engine'

// Only one computer may act per revision. The game rules still validate every
// action. No player is substituted when a person temporarily loses connection.
export function nextComputer(game: Game) {
  if (game.paused || game.phase === 'lobby' || game.phase === 'finished') return
  const { seats, offer, auction } = game
  const computer = (id: string | null) => seats.find((s) => s.id === id && s.bot && !s.eliminated)?.id
  if (game.hold) return computer(game.active)
  if (offer) return computer(offer.by === offer.buyer ? offer.seller : offer.buyer)
  if (!auction) return computer(game.active)
  if (auction.bidder) return computer(auction.bidder)
  // Give each opponent a chance to bid, including those on either side of
  // the highest bidder. Passed seats stay out for this lot.
  const start = seats.findIndex((s) => s.id === auction.leader) + 1
  const order = [...seats.slice(start), ...seats.slice(0, start)]
  return order.find(
    (s) => s.bot && !s.eliminated && s.id !== auction.leader && !auction.passed.includes(s.id),
  )?.id
}

export function computerDelay(game: Game, now: number) {
  if (game.skipping && !game.auction && !game.offer) return 35
  const fast = game.botSpeed === 'fast'
  if (!game.hold) {
    if (game.auction) return fast ? 500 : 1000
    return fast ? 270 : 750
  }
  // Give the click, card or plunger time to finish on every display. This
  // delay applies only to the computer's own acknowledgements.
  const { kind, at } = game.hold
  let duration = fast ? 700 : 1550
  if (kind === 'drawOrder') duration = 3500
  if (kind === 'drill') duration = fast ? 2300 : 5800
  if (kind === 'card') duration = fast ? 1050 : 2300
  return Math.max(400, at + duration - now)
}
