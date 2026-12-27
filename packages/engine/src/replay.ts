import type { BoardChange } from '@king/protocol'
import type { Game } from './state'

// Only committed frame data, never room snapshots or the action request.
// The first frame's (possibly empty) board marks a replayable history.
// Keep older games on their original chart-only timeline.
export function boardChange(previous: Game, game: Game): BoardChange | undefined {
  const first = !previous.history.length
  if (!first && !previous.history[0].board) return
  const delta: BoardChange = {}
  for (const seat of game.seats) {
    const owned = first ? undefined : previous.seats.find((p) => p.id === seat.id)?.plots
    for (const plot of seat.plots) if (!owned?.includes(plot)) (delta.owners ??= []).push([plot, seat.id])
  }
  for (const plot of game.closed)
    if (first || !previous.closed.includes(plot)) (delta.owners ??= []).push([plot, null])

  const old = new Map(first ? [] : previous.strikes.map((s) => [s.siteId, s]))
  for (const { siteId, outcome, capped } of game.strikes) {
    const strike = old.get(siteId)
    if (!strike || strike.capped !== capped) (delta.strikes ??= []).push({ siteId, outcome, capped })
  }
  // Pipe endpoints are immutable. Fires and closed lots can remove several at once.
  if (first ? game.pipes.length : game.pipes.length !== previous.pipes.length)
    delta.pipes = game.pipes.map(({ id, from, to }) => ({ id, from, to }))
  if ((game.plants?.length ?? 0) !== (first ? 0 : (previous.plants?.length ?? 0)))
    delta.plants = [...(game.plants ?? [])]
  if (first || delta.plants || delta.owners || delta.strikes || delta.pipes) return delta
}
