import { boardFor, owner, plotOfSite, regionOf, suspended, type Plot } from '@king/config'
import type { BoardReview } from '../contract'
import type { BoardChange, Seat, Snapshot } from '@king/protocol'

// Replay and live views share this public subset. No action or preview callback.
export type Chart = Pick<Snapshot, 'plotCount' | 'terrain' | 'closed' | 'modifiers' | 'plants' | 'pipes'> & {
  strikes: NonNullable<BoardChange['strikes']>
  seats: (Pick<Seat, 'id' | 'plots' | 'colour'> & Partial<Pick<Seat, 'name' | 'company'>>)[]
}
export type Search = {
  filter: string
  route?: BoardReview['route']
  plot?: number
  siteId?: string
  move?: { decision: string }
}
export const overview: Search = { filter: 'all' }
export function matches(room: Chart, plot: number, filter: string) {
  if (filter === 'all') return true
  const player = owner(room, plot)
  if (filter === 'vacant') return !player && !room.closed.includes(plot)
  if (filter === 'held') return !!player
  return filter === 'closed' ? room.closed.includes(plot) : player?.id === filter
}

// Fit the whole parcel. The printed label is deliberately offset from the centre.
export function plotFrame(plot: Plot, adjacent?: Plot) {
  const polygon = adjacent ? [...plot.polygon, ...adjacent.polygon] : plot.polygon
  const xs = polygon.map(([x]) => x)
  const ys = polygon.map(([, y]) => y)
  const left = Math.min(...xs),
    right = Math.max(...xs)
  const top = Math.min(...ys),
    bottom = Math.max(...ys)
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    span: Math.max(right - left, bottom - top, 205) * 1.3,
  }
}

export function plotFacts(room: Chart, id: number) {
  const sites = boardFor(room).sites.filter((s) => s.plot === id).length
  const drilled = room.strikes.filter((s) => plotOfSite(s.siteId) === id)
  const region = regionOf(id)
  const closed = room.closed.includes(id)
  return {
    sites,
    remaining: sites - drilled.length,
    region,
    producing: drilled.filter((s) => !s.capped && s.outcome !== 'dry').length,
    pipes: room.pipes.filter((p) => p.from === id || p.to === id).length,
    plant: room.plants?.includes(id),
    closed,
    blocked: !closed && suspended(room, region),
  }
}

// Never cover a new timed decision or leave a handoff screen underneath the map.
export function decisionKey(room: Chart, seat: string | null) {
  if (!('phase' in room)) return 'replay'
  const live = room as Snapshot
  return JSON.stringify([
    live.code,
    seat,
    live.phase === 'finished',
    live.passPlay?.locked,
    seat && live.active === seat,
    seat && live.auction?.bidder === seat,
    seat && live.offer?.by && live.offer.by !== seat,
    live.planUntil,
  ])
}
