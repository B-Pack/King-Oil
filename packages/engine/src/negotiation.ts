import { offerPacing, teamNumber } from '@king/config'
import type { Offer, OfferReceipt } from '@king/protocol'
import { check, type Context, type Game, type Move } from './state'

// The policy sees only its available partners. Keep contact history server-side,
// including when an offer is declined, expires or the table reloads.
export function computerContacts(game: Game, actor: string, connected: ReadonlySet<string>) {
  if (
    !game.config?.computerOffers ||
    game.active !== actor ||
    game.skipping ||
    game.passPlay ||
    !game.seats.some((s) => s.id === actor && s.bot && !s.eliminated)
  )
    return
  const round = game.round ?? 1
  const team = teamNumber(game, actor)
  const { interval, repeat } = offerPacing(game.config)
  const recent = game.approaches ?? []
  if (recent.some((a) => a.turn === game.turn)) return []
  return game.seats
    .filter(
      (s) =>
        !s.bot &&
        !s.eliminated &&
        connected.has(s.id) &&
        !game.mutedOffers?.includes(s.id) &&
        (!team || teamNumber(game, s.id) !== team) &&
        !recent.some((a) => a.to === s.id && round - a.round < (a.from === actor ? repeat : interval)),
    )
    .map((s) => s.id)
}

export function startNegotiation(game: Game, actor: string, offer: Offer, ctx: Context) {
  const to = actor === offer.seller ? offer.buyer : offer.seller
  check(computerContacts(game, actor, ctx.connected)?.includes(to), 'This company is unavailable.')
  const round = game.round ?? 1
  const { seconds, repeat } = offerPacing(game.config)
  game.approaches = (game.approaches ?? []).filter((a) => round - a.round < repeat)
  game.negotiationPrices = [{ step: 'opening', amount: offer.price }]
  game.approaches.push({ turn: game.turn, round, from: actor, to })
  offer.replyBy = ctx.at + seconds * 1000
}

// A private communication preference never cancels a live negotiation, commits a
// move or advances the shared revision. Recheck it when authorizing each pitch.
export function setOfferMute(game: Game, actor: string, muted: boolean) {
  check(
    game.config?.computerOffers &&
      !game.passPlay &&
      game.phase !== 'finished' &&
      game.phase !== 'lobby' &&
      game.seats.some((s) => s.id === actor && !s.bot),
    'Only players in a live game with computer offers can change this setting.',
  )
  const ids = new Set(game.mutedOffers)
  if (muted) ids.add(actor)
  else ids.delete(actor)
  game.mutedOffers = [...ids]
}

// Keep unresolved terms out of shared frames, ledgers and account replays.
// A negotiation restored from v0.7.0 may have only its latest price available.
export function recordNegotiation(game: Game, prior: Offer, actor: string, move: Move) {
  if (prior.replyBy === undefined) return
  const humanCounter = game.seats.some((s) => s.id === prior.by && !s.bot)
  const prices: OfferReceipt['prices'] = game.negotiationPrices ?? [
    { step: prior.final ? 'final' : humanCounter ? 'counter' : 'opening', amount: prior.price },
  ]
  if (game.offer) {
    if (move.type === 'counter' || move.type === 'counterRate')
      game.negotiationPrices = [
        ...prices,
        { step: game.offer.final ? 'final' : 'counter', amount: game.offer.price },
      ]
    return
  }
  delete game.negotiationPrices
  const buying = game.seats.some((s) => s.id === prior.buyer && !s.bot)
  const human = buying ? prior.buyer : prior.seller
  const receipt: OfferReceipt = {
    turn: game.turn,
    round: game.round ?? 1,
    plot: prior.plot,
    routeTo: prior.routeTo,
    kind: prior.routeTo ? 'discount' : buying ? 'buy' : 'sell',
    computer: buying ? prior.seller : prior.buyer,
    prices,
    result:
      move.type === 'timeout' || move.type === 'skipTurn'
        ? 'expired'
        : move.type !== 'cancelOffer'
          ? 'agreed'
          : actor !== human
            ? 'refused'
            : prior.by === actor
              ? 'withdrawn'
              : 'declined',
  }
  const history = (game.privateReceipts ??= {})
  history[human] = [receipt, ...(history[human] ?? [])].slice(0, 8)
}
