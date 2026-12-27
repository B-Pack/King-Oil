import { teamResults } from './extensions'
import { auctionMs, inactivityMs } from '@king/config'
import { check, finish, frame, type Game, type Move } from './state'

export function bidDuration(game: Game) {
  return game.config ? game.config.auctionSeconds * 1000 : auctionMs
}

// A round records who still has an opportunity, not turn % seatCount.
// Bankruptcy can remove a company and involve a long auction. Settle every
// lot before comparing totals, and never charge the next round's invoices.
export function openTurn(game: Game, seatId: string, at: number) {
  const rule = game.config
  if (rule) {
    const solvent = game.seats.filter((s) => !s.eliminated).map((s) => s.id)
    const pending = game.roundRemaining?.filter((id) => solvent.includes(id))
    if (!pending?.length) {
      if (rule.victory === 'rounds' && (game.round ?? 0) >= rule.target) {
        finish(game, 'rounds')
        return false
      }
      if (rule.victory === 'minutes') {
        game.endsAt ??= at + rule.target * 60_000
        if (at >= game.endsAt) {
          finish(game, 'minutes')
          return false
        }
      }
      game.round = (game.round ?? 0) + 1
      game.roundRemaining = solvent
    } else game.roundRemaining = pending
    check(game.roundRemaining.includes(seatId), 'This company has already played this round.')
    game.roundRemaining = game.roundRemaining.filter((id) => id !== seatId)
  }
  game.turn++
  if (game.modifiers) game.modifiers = game.modifiers.filter((m) => m.through >= game.turn)
  return true
}

// A visible award, drill, sale or production change is final only once
// acknowledged and any resulting outstanding obligations are resolved.
export function checkTarget(game: Game) {
  const rule = game.config
  if (
    !rule ||
    (rule.victory !== 'worth' && rule.victory !== 'production') ||
    !game.turn ||
    game.hold ||
    game.offer ||
    game.auction ||
    game.queue.length ||
    game.debt ||
    game.report ||
    game.phase === 'fire' ||
    game.phase === 'removePipes' ||
    game.phase === 'fine'
  )
    return
  const standings = frame(game, '').players
  if (rule.teamSize) {
    if (
      teamResults(game, standings, rule.victory === 'production').some(
        (t) => (rule.victory === 'production' ? t.producing : t.worth) >= rule.target,
      )
    )
      finish(game, rule.victory)
    return
  }
  if (
    standings.some(
      (s) =>
        !s.eliminated && (rule.victory === 'worth' ? s.cash + s.assets + s.unpaid : s.wells) >= rule.target,
    )
  )
    finish(game, rule.victory)
}

// The original opt-in inactivity limit restarts on activity. An expanded
// turn budget runs from entry to exit, including offers, holds and reading
// help. No player input can reset it. Auction bids have their own clock.
export function updateClocks(game: Game, input: Game, actor: string, move: Move, at: number) {
  const active = game.seats.find((s) => s.id === game.active)
  if (!active?.bot || game.auction || game.offer) delete game.skipping
  if (move.type === 'pause' && game.endsAt !== undefined) {
    if (move.paused) game.matchPausedAt = at
    else {
      game.endsAt += at - (game.matchPausedAt ?? at)
      delete game.matchPausedAt
    }
  }
  const seconds = game.config?.turnSeconds
  const changed =
    input.active !== game.active || input.turn !== game.turn || !!input.auction !== !!game.auction
  if (
    game.planUntil ||
    (!game.inactivity && !seconds) ||
    !active ||
    active.bot ||
    active.eliminated ||
    (seconds && game.hold?.kind === 'drawOrder') ||
    (game.passPlay?.locked && changed)
  ) {
    delete game.idleDeadline
    delete game.idlePausedAt
  } else if (move.type === 'pause') {
    if (move.paused) game.idlePausedAt = at
    else {
      if (game.idleDeadline !== undefined) game.idleDeadline += at - (game.idlePausedAt ?? at)
      delete game.idlePausedAt
    }
  } else if (
    game.idleDeadline === undefined ||
    changed ||
    move.type === 'timeout' ||
    (!seconds && actor === game.active)
  )
    game.idleDeadline = at + (seconds ? seconds * 1000 : inactivityMs)
}
