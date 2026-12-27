import type { Game } from '@king/engine'

// Only one computer may act per revision. The game rules still validate every
// action. No player is substituted when a person temporarily loses connection.
export function nextComputer(game: Game) {
  if (game.planUntil || game.paused || game.phase === 'lobby' || game.phase === 'finished') return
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

const normalStep = 3000

export function computerDelay(game: Game, now: number) {
  if (game.skipping && !game.auction && !game.offer) return 35
  const fast = game.botSpeed === 'fast'
  if (!game.hold) {
    if (!fast) return normalStep
    return game.auction ? 500 : 270
  }

  // A computer confirms only its own result. Preserve longer animations
  // without shortening a normal step after a pause, reconnect or speed change.
  const { kind, at } = game.hold
  let duration = fast ? 700 : normalStep
  if (kind === 'drawOrder') duration = 3500
  if (kind === 'drill') duration = fast ? 2300 : 5800
  if (fast && kind === 'card') duration = 1050
  return Math.max(fast ? 400 : normalStep, at + duration - now)
}
