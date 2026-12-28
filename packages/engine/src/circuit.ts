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
  const solvent = game.seats.filter((s) => !s.eliminated).map((s) => s.id)
  // Old Classic games did not persist a round. Reconstruct the current
  // circuit once from the surviving seats and the next clockwise player.
  if (game.turn && !game.round && !game.roundRemaining) {
    game.round = Math.ceil(game.turn / solvent.length)
    const index = solvent.indexOf(seatId)
    const order = [...solvent.slice(index), ...solvent.slice(0, index)]
    game.roundRemaining = order.slice(0, game.round * solvent.length - game.turn)
  }
  const pending = game.roundRemaining?.filter((id) => solvent.includes(id))
  if (!pending?.length) {
    if (rule?.victory === 'rounds' && (game.round ?? 0) >= rule.target) {
      finish(game, 'rounds')
      return false
    }
    if (rule?.victory === 'minutes') {
      game.endsAt ??= at + rule.target * 60_000
      if (at >= game.endsAt) {
        finish(game, 'minutes')
        return false
      }
    }
    game.round = (game.round ?? 0) + 1
    game.roundRemaining = solvent
    game.turnInRound = 1
  } else {
    game.roundRemaining = pending
    game.turnInRound = (game.turnInRound ?? solvent.length - pending.length) + 1
  }
  check(game.roundRemaining.includes(seatId), 'This company has already played this round.')
  game.roundRemaining = game.roundRemaining.filter((id) => id !== seatId)
  game.roundSize = game.turnInRound + game.roundRemaining.length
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

// Attribute each interval to the state in effect before the command.
// Wall time includes breaks. Only regular turns belong to players, so
// setup, planning, auctions and full pauses remain shared time.
function recordTime(game: Game, input: Game, move: Move, at: number) {
  if (move.type === 'start') game.timing = { startedAt: at, lastAt: at, turnMs: {} }
  const timing = game.timing
  if (!timing) return // Do not invent times for games started before tracking.
  const elapsed = Math.max(0, at - timing.lastAt)
  timing.lastAt += elapsed
  if (input.turn && input.active && !input.paused && !input.auction && !input.planUntil) {
    const id = input.active
    timing.turnMs[id] = (timing.turnMs[id] ?? 0) + elapsed
  }
  if (game.report) {
    game.report.timing = { gameMs: timing.lastAt - timing.startedAt, turnMs: timing.turnMs }
    delete game.timing
  }
}

// The opt-in inactivity limit restarts on activity. Fixed turn budgets
// never renew on input. Only emergency sales suspend negotiations' clock.
export function updateClocks(game: Game, input: Game, actor: string, move: Move, at: number) {
  recordTime(game, input, move, at)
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
  if (changed) delete game.timerPausedBy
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
    delete game.timerPausedBy
    delete game.salePending
    return
  }

  if (game.phase === 'debt' && game.offer?.seller === active.id) game.salePending = true
  else delete game.salePending
  if (changed || game.idleDeadline === undefined) {
    game.idleDeadline = at + (seconds ? seconds * 1000 : inactivityMs)
    delete game.idlePausedAt
  }
  // Overlapping pauses share a single suspension boundary. Resuming one
  // reason cannot restart the clock or credit the same interval twice.
  if (game.paused || game.timerPausedBy || game.salePending) {
    game.idlePausedAt ??= at
  } else if (game.idlePausedAt !== undefined) {
    game.idleDeadline += Math.max(0, at - game.idlePausedAt)
    delete game.idlePausedAt
  } else if (!seconds && actor === game.active) {
    game.idleDeadline = at + inactivityMs
  }
}
