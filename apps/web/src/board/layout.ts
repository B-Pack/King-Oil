import {
  colours,
  boardFor,
  type BoardMap,
  type Site,
  contains,
  owner,
  pipeSegment,
  plots,
  plotOfSite,
  routes,
  sites,
  type Plot,
  type Point,
} from '@king/config'
import type { Preview, Snapshot } from '@king/protocol'

// The little shed is a marker, never a selectable site. Fit it in a clear
// patch of paper independent of the order in which a player buys the land.
function shedSpot(plot: Plot): Point {
  const holes = sites.filter((site) => site.plot === plot.id)
  let best = -Infinity
  let spot = plot.label
  for (let x = 100; x < 930; x += 8)
    for (let y = 100; y < 930; y += 8) {
      if (Math.max(Math.abs(x - 500), Math.abs(y - 500)) < 125 || !contains(plot.polygon, [x, y])) continue
      if (![-19, 19].every((dx) => [-14, 14].every((dy) => contains(plot.polygon, [x + dx, y + dy]))))
        continue
      const gap = Math.min(
        Math.hypot(x - plot.label[0], y - plot.label[1] - 5) - 19,
        ...holes.map((site) => Math.hypot(x - site.x, y - site.y) - 6),
      )
      if (gap > best) {
        best = gap
        spot = [x, y]
      }
    }
  return spot
}
const spots = new Map<Plot, Point>()
function shedAt(plot: Plot) {
  let point = spots.get(plot)
  if (!point) {
    point = shedSpot(plot)
    spots.set(plot, point)
  }
  return point
}
const byMap = new WeakMap<BoardMap, Map<string, Site>>()
function socketsFor(map: BoardMap) {
  let lookup = byMap.get(map)
  if (!lookup) {
    lookup = new Map(map.sites.map((site) => [site.id, site]))
    byMap.set(map, lookup)
  }
  return lookup
}

// A strike permanently identifies its driller. Piece colour always follows
// the present owner, including after a trade, retirement or auction.
export function layout(room: Pick<Snapshot, 'seats' | 'strikes' | 'pipes' | 'plotCount'>, hidden?: string) {
  const map = boardFor(room)
  const sockets = socketsFor(map)
  const drilled = new Set(room.strikes.map((s) => plotOfSite(s.siteId)))
  const sheds = room.seats.flatMap((seat) =>
    seat.plots
      .filter((plot) => !drilled.has(plot))
      .map((plot) => {
        const [u, v] = map.plots[plot - 1].label
        const [x, y] = map.expanded ? [u + 96, v + 3] : shedAt(plots[plot - 1])
        return { plot, x, y, colour: colours[seat.colour] }
      }),
  )
  const pieces = room.strikes.flatMap((strike) => {
    const site = sockets.get(strike.siteId)
    if (!site || site.id === hidden) return []
    const seat = owner(room, site.plot)
    if (!seat) return []
    return [{ ...site, colour: colours[seat.colour], capped: strike.capped || strike.outcome === 'dry' }]
  })
  const bars = routes(room).flatMap(({ from, to, count, idle }) => {
    const seat = owner(room, from)!
    return Array.from({ length: count }, (_, i) => i).flatMap((i) => {
      const segment = pipeSegment(from, to, i, room)
      if (!segment) return []
      const [a, b] = segment
      return [{ key: [from, to, i].join('-'), from, to, idle, a, b, colour: colours[seat.colour] }]
    })
  })
  return { sheds, pieces, bars }
}
export type Bar = ReturnType<typeof layout>['bars'][number]

export function eventTarget(room: Snapshot | null): Preview {
  if (!room) return null
  const { hold, auction } = room
  if (hold?.kind === 'drill') {
    const id = room.strikes.at(-1)?.siteId
    if (id) return { plot: plotOfSite(id), siteId: id }
  }
  const plot = hold ? hold.plot : auction?.lots[auction.index]
  return plot && !room.closed.includes(plot) ? { plot } : null
}
