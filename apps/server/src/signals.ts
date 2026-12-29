import { z } from 'zod'
import { boardFor, teamNumber } from '@king/config'
import { RuleError, type Game } from '@king/engine'
import { signalKinds } from '@king/protocol'

const intent = z
  .strictObject({ kind: z.enum(signalKinds), plot: z.number().int().positive().optional() })
  .nullable()

export function signalTeam(game: Game, actor: string) {
  if (
    !game.config?.teamSize ||
    game.solo ||
    game.passPlay ||
    game.phase === 'lobby' ||
    game.phase === 'finished'
  )
    return 0
  const member = game.seats.find((s) => s.id === actor)
  return member && !member.bot && !member.eliminated ? teamNumber(game, actor) : 0
}

// Only eligible human teammates get the feature, including an empty list
// when their team has not signalled yet.
export function teamSignals(game: Game, actor: string) {
  const team = signalTeam(game, actor)
  if (!team || !game.seats.some((s) => s.id !== actor && signalTeam(game, s.id) === team)) return
  return (game.teamSignals ?? []).filter(
    (s) => s.round === (game.round ?? 0) && signalTeam(game, s.from) === team,
  )
}

export function setSignal(game: Game, actor: string, round: unknown, input: unknown) {
  if (!teamSignals(game, actor) || game.paused || round !== (game.round ?? 0))
    throw new RuleError('Team signals are unavailable for this round.')
  const parsed = intent.safeParse(input)
  if (!parsed.success) throw new RuleError('Choose a team signal.')
  const request = parsed.data
  if (
    request &&
    (request.kind === 'Saving cash'
      ? request.plot !== undefined
      : !request.plot || !boardFor(game).plots.some((p) => p.id === request.plot))
  )
    throw new RuleError('Check the signal and plot.')
  game.teamSignals = (game.teamSignals ?? []).filter((s) => s.round === round && s.from !== actor)
  if (request) game.teamSignals.push({ ...request, from: actor, round: game.round ?? 0 })
}
