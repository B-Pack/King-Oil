import { plotOfSite } from '@king/config'
import type { BoardChange, Pipe, Replay } from '@king/protocol'

type Well = NonNullable<BoardChange['strikes']>[number]

// Always seek from the empty table, including when scrubbing backwards after
// a fire, trade or retirement. No animation clock or live session is involved.
export function replayAt({ seats, history, plotCount, terrain }: Replay, step: number) {
  const owners = new Map<number, string | null>()
  const wells = new Map<string, Well>()
  let plants: number[] | undefined
  let pipes: Pipe[] = []
  for (let i = 0; i <= step; i++) {
    const change = history[i].board
    if (!change) continue
    for (const [plot, holder] of change.owners ?? []) {
      owners.set(plot, holder)
      if (holder === null) for (const site of wells.keys()) if (plotOfSite(site) === plot) wells.delete(site)
    }
    for (const strike of change.strikes ?? []) wells.set(strike.siteId, strike)
    if (change.plants) plants = change.plants
    if (change.pipes) pipes = change.pipes
  }
  const plots = (owner: string | null) => [...owners].flatMap(([plot, id]) => (owner === id ? [plot] : []))
  return {
    ...(plants && { plants }),
    plotCount,
    terrain,
    seats: seats.map(({ id, name, colour }) => ({ id, name, colour, plots: plots(id) })),
    closed: plots(null),
    strikes: [...wells.values()],
    pipes,
  }
}
