import { computerOfferSeconds, teamNumber } from '@king/config'
import type { Offer } from '@king/protocol'
import { check, type Context, type Game } from './state'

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
  const recent = game.approaches ?? []
  if (recent.some((a) => a.turn === game.turn)) return []
  return game.seats
    .filter(
      (s) =>
        !s.bot &&
        !s.eliminated &&
        connected.has(s.id) &&
        (!team || teamNumber(game, s.id) !== team) &&
        !recent.some(
          (a) => a.to === s.id && (a.round === round || (a.from === actor && round - a.round < 3)),
        ),
    )
    .map((s) => s.id)
}

export function startNegotiation(game: Game, actor: string, offer: Offer, ctx: Context) {
  const to = actor === offer.seller ? offer.buyer : offer.seller
  check(computerContacts(game, actor, ctx.connected)?.includes(to), 'This company is unavailable.')
  const round = game.round ?? 1
  game.approaches = (game.approaches ?? []).filter((a) => round - a.round < 3)
  game.approaches.push({ turn: game.turn, round, from: actor, to })
  offer.replyBy = ctx.at + computerOfferSeconds * 1000
}
