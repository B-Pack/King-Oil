import { bidDuration } from './circuit'
import type { Game } from './state'
import { check } from './state'

// The borrower of a shared device is chosen by the rules. An auction or a
// private counteroffer can require a handoff in the middle of someone’s turn.
export function handoff(game: Game, starting: boolean) {
  const shared = game.passPlay
  if (!shared || game.phase === 'finished') return
  const { offer, auction } = game
  const next = offer
    ? offer.by === offer.buyer
      ? offer.seller
      : offer.buyer
    : (auction?.bidder ?? game.active)
  check(next && game.seats.some((p) => p.id === next && !p.bot), 'Missing next player.')
  if (starting || shared.seat !== next) game.passPlay = { seat: next, locked: true }
}

export function takeSeat(game: Game, actor: string, at: number) {
  const shared = game.passPlay
  check(shared?.locked && actor === shared.seat, 'No handoff for this player.')
  shared.locked = false
  // The exclusive bid window begins when the bidder gets the device.
  if (game.auction?.bidder === actor) game.auction.deadline = at + bidDuration(game)
}
