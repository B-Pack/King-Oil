import type { Card, Seat, Snapshot } from '@king/protocol'
import type { Point } from './index'
import { contains } from './map'
import { boardFor, type BoardMap, type BoardShape } from './board'

export const pipePrice = 25000
export const wellValue = 4000
export const noSiteFee = 10000
export const bidStep = 500
export const bankruptcyMinimum = 15_000
export const recoveryRollNeeded = 11
export const baseInterestPercent = 10
export const interestTier = 10_000
export const interestStepPercent = 1
export const maxInterestPercent = 25
// Price the combined bank balance so splitting a request cannot avoid a tier.
export function bankTerms(principal: number) {
  const tiers = Math.max(0, Math.ceil(principal / interestTier) - 1)
  const percent = Math.min(maxInterestPercent, baseInterestPercent + tiers * interestStepPercent)
  return { percent, due: Math.round((principal * percent) / 100) }
}
export const auctionMs = 15000
export const inactivityMs = 300000
export const inactivityFee = 10000
export const extensionMs = 5000
export const drillPrice = { shallow: 2000, medium: 4000, deep: 6000, dry: 6000 }
export const fireLoss = (n: number) => Math.min(3, Math.ceil(n / 5))
export const capacity = (n: number) => Math.min(3, Math.max(0, n - 3))
export const pipeRates = [0, 1000, 3000, 5000]
export const billCounts = [
  { value: 500, supply: 46, each: 4 },
  { value: 1000, supply: 39, each: 8 },
  { value: 5000, supply: 34, each: 4 },
  { value: 10000, supply: 46, each: 5 },
]
const royalty = (rate: number, no: number[], yes: number[]): Card[] =>
  [no, yes].flatMap((maxima, i) =>
    maxima.map((max) => ({ kind: 'royalty' as const, rate, max, purchase: i === 1 })),
  )
// The inventory is public. Ordering and disc settings live only in the server.
export const inventory: Card[] = [
  ...royalty(500, [2, 2, 2, 3, 4], [2, 3, 4]),
  ...royalty(1000, [], [1, 2, 3]),
  ...royalty(2000, [2, 3, 3, 4, 4], [1]),
  ...royalty(3000, [1, 2, 3, 4], []),
  ...royalty(4000, [1, 2, 3, 4], []),
  ...Array.from({ length: 5 }, (): Card => ({ kind: 'depletion', rate: 500, max: 1, purchase: false })),
  ...Array.from({ length: 2 }, (): Card => ({ kind: 'fire', rate: 0, max: 0, purchase: false })),
]

type Holdings = Pick<Seat, 'id' | 'plots'>
export const contractDiscount = 500
export const drillDuration = { normal: 5000, fast: 1800 }
export const refineryPrice = 15000
export const refiningBonus = 500
type Board = Pick<
  Snapshot,
  'config' | 'contracts' | 'plants' | 'strikes' | 'pipes' | 'plotCount' | 'modifiers'
> & { seats: Holdings[] }
export function owner<T extends Holdings>(room: { seats: T[] }, plot: number) {
  return room.seats.find((s) => s.plots.includes(plot))
}
export const plotOfSite = (id: string) => Number.parseInt(id, 10)
export const wells = (room: Pick<Board, 'strikes'>, plot: number) =>
  room.strikes.filter((s) => !s.capped && s.outcome !== 'dry' && plotOfSite(s.siteId) === plot).length
export function suspended(room: Pick<Snapshot, 'modifiers'>, region = 0) {
  return room.modifiers?.some((m) => m.id === 'moratorium' && m.region === region) ?? false
}

type Fields = Pick<Board, 'seats' | 'strikes' | 'plotCount' | 'modifiers'> & Pick<Snapshot, 'closed'>
export function landAvailable(room: Fields) {
  return boardFor(room).plots.some(({ id }) => !owner(room, id) && !room.closed.includes(id))
}

// Eligibility depends on public tests and ownership only. Sampling stays in the engine.
export function surveyFields(room: Fields, id: string, previous: Snapshot['surveys']) {
  const used = new Set(room.strikes.map((s) => s.siteId))
  const fields = new Map<number, BoardMap['sites'][number][]>()
  for (const site of boardFor(room).sites) {
    if (used.has(site.id) || suspended(room, site.region)) continue
    const field = fields.get(site.plot) ?? []
    field.push(site)
    fields.set(site.plot, field)
  }
  for (const [plot, sites] of fields) {
    const company = owner(room, plot)
    if (
      sites.length < 4 ||
      (company && company.id !== id) ||
      room.closed.includes(plot) ||
      previous?.some((s) => s.plot === plot)
    )
      fields.delete(plot)
  }
  return fields
}

export function openSites(
  room: Pick<Board, 'seats' | 'strikes' | 'plotCount' | 'modifiers'>,
  seatId: string,
) {
  const owned = room.seats.find((s) => s.id === seatId)?.plots ?? []
  const used = new Set(room.strikes.map((s) => s.siteId))
  return boardFor(room).sites.filter(
    (s) => owned.includes(s.plot) && !used.has(s.id) && !suspended(room, s.region),
  )
}

export const computerOfferSeconds = 45
export const offerLimits = { minSeconds: 15, maxSeconds: 120, maxInterval: 4, repeatInterval: 3 }
export function offerPacing(config: Snapshot['config']) {
  const interval = config?.offerInterval ?? 1
  return {
    seconds: config?.offerSeconds ?? computerOfferSeconds,
    interval,
    repeat: Math.max(interval, offerLimits.repeatInterval),
  }
}

export function routes(room: Board, transfer?: { plot: number; plots?: number[]; buyer: string }) {
  const who = (plot: number) =>
    transfer?.plot === plot || transfer?.plots?.includes(plot) ? transfer.buyer : owner(room, plot)?.id
  const production = new Map<number, number>()
  if (room.pipes.length)
    for (const s of room.strikes)
      if (!s.capped && s.outcome !== 'dry') {
        const plot = plotOfSite(s.siteId)
        production.set(plot, (production.get(plot) ?? 0) + 1)
      }
  const grouped = new Map<string, { from: number; to: number; count: number }>()
  for (const { from, to } of room.pipes) {
    const key = from + '-' + to
    const route = grouped.get(key) ?? { from, to, count: 0 }
    route.count++
    grouped.set(key, route)
  }
  return [...grouped.values()].flatMap(({ from, to, count }) => {
    const source = who(from),
      target = who(to)
    if (!source || !target) return []
    const idle = source === target,
      contracted =
        !!room.config?.agreements &&
        !idle &&
        source === owner(room, from)?.id &&
        target === owner(room, to)?.id &&
        !!room.contracts?.some((c) => c.from === from && c.to === to && c.count === count),
      rate = idle ? 0 : pipeRates[count] - (contracted ? contractDiscount : 0),
      n = production.get(to) ?? 0
    return [
      {
        from,
        to,
        count,
        ...(contracted ? { contracted: true } : {}),
        rate,
        wells: n,
        amount: n * rate,
        idle,
        source,
        target,
      },
    ]
  })
}

// A refinery serves its hub and directly linked neighbours in the same field.
export function refineryReach(room: Board, hub: number) {
  const reach = new Set<number>()
  for (const { from, to } of room.pipes) {
    if (from !== hub && to !== hub) continue
    if (Math.floor((from - 1) / 18) !== Math.floor((to - 1) / 18)) continue
    reach.add(from)
    reach.add(to)
  }
  return [...reach]
}
export function refinedPlots(room: Board) {
  return new Set(room.config?.refineries ? room.plants?.flatMap((id) => refineryReach(room, id)) : [])
}
export function refineryIncome(room: Board, plots: number[]) {
  const covered = refinedPlots(room)
  return plots.reduce((sum, id) => sum + (covered.has(id) ? wells(room, id) * refiningBonus : 0), 0)
}
type Segment = [Point, Point]
// Find one parallel group of three bars per border wherever possible. The old
// 20-unit centre clearance excluded short mountain-side borders. Check the
// entire bar against each socket and both ends against the actual polygons.
function crossing(a: number, b: number, { edges, sites, plots, expanded }: BoardMap): Segment[] {
  const border = edges.filter((e) => e.a === a && e.b === b)
  if (!border.length) return []
  if (expanded) {
    const { from, to, anchors } = border[0]
    const dx = to[0] - from[0],
      dy = to[1] - from[1]
    const len = Math.hypot(dx, dy)
    const x = (-10 * dy) / len,
      y = (10 * dx) / len
    // A narrow Voronoi edge can end near an acute corner. Retain a straight
    // crossing while reducing the reach until both tips are in their parcels.
    return anchors.map(([cx, cy]) => {
      for (let scale = 1; ; scale /= 2) {
        const start: Point = [cx + x * scale, cy + y * scale]
        const end: Point = [cx - x * scale, cy - y * scale]
        if (contains(plots[a - 1].polygon, start) && contains(plots[b - 1].polygon, end)) return [start, end]
        if (scale < 1e-10) throw new Error('Invalid generated pipeline border')
      }
    })
  }
  const candidates: { segment: Segment; clearance: number; edge: number; mid: Point }[] = []
  border.forEach(({ from: [x, y], to: [tx, ty] }, edge) => {
    const len = Math.hypot(tx - x, ty - y),
      ux = (tx - x) / len,
      uy = (ty - y) / len
    for (let d = 6; d <= len - 6; d += 2.25) {
      const cx = x + d * ux,
        cy = y + d * uy
      const p: Point = [cx - uy * 10, cy + ux * 10],
        q: Point = [cx + uy * 10, cy - ux * 10]
      if (!contains(plots[a - 1].polygon, p) || !contains(plots[b - 1].polygon, q)) continue
      let clearance = Math.min(25, d + 5, len - d + 5)
      for (const s of sites) {
        if (Math.abs(s.x - cx) > 36 || Math.abs(s.y - cy) > 36) continue
        const u = Math.min(10, Math.max(-10, (s.x - cx) * uy - (s.y - cy) * ux))
        clearance = Math.min(clearance, Math.hypot(cx + u * uy - s.x, cy - u * ux - s.y))
      }
      if (clearance >= 9.5) candidates.push({ segment: [p, q], mid: [cx, cy], edge, clearance })
    }
  })
  const dist = (x: (typeof candidates)[number], y: (typeof candidates)[number]) =>
    Math.hypot(x.mid[0] - y.mid[0], x.mid[1] - y.mid[1])
  let best: Segment[] = []
  let score = -Infinity
  for (const x of candidates)
    for (const y of candidates) {
      if (dist(x, y) < 9) continue
      for (const z of candidates) {
        if (dist(y, z) < 9 || dist(x, z) < 9) continue
        const v =
          Math.min(x.clearance, y.clearance, z.clearance) * 2 +
          y.clearance -
          (dist(x, y) + dist(z, y) - 18) * 0.44 +
          (x.edge === y.edge && y.edge === z.edge ? 25 : 0)
        if (v > score) {
          best = [y.segment, x.segment, z.segment]
          score = v
        }
      }
    }
  return best
}
const maps = new WeakMap<BoardMap, Map<string, Segment[]>>()
export function pipeSegment(from: number, to: number, index: number, room?: BoardShape): Segment | undefined {
  const map = boardFor(room)
  const a = Math.min(from, to),
    b = Math.max(from, to),
    k = map.plots.length + ':' + a + '-' + b
  let segments = maps.get(map)
  if (!segments) maps.set(map, (segments = new Map()))
  if (!segments.has(k)) segments.set(k, crossing(a, b, map))
  const segment = segments.get(k)![index]
  return segment && (from === a ? segment : [segment[1], segment[0]])
}
export function canPipe(room: Board, from: number, to: number) {
  const origin = owner(room, from),
    destination = owner(room, to)
  if (
    !origin ||
    !destination ||
    origin === destination ||
    room.pipes.some((p) => p.from === to && p.to === from)
  )
    return false
  const outgoing = room.pipes.filter((p) => p.from === from)
  return (
    outgoing.length < capacity(wells(room, from)) &&
    !!pipeSegment(from, to, outgoing.filter((p) => p.to === to).length, room)
  )
}
