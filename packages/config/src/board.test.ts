import { test, expect } from 'vitest'
import { boardFor } from './board'
import { plots, sites, edges, rim, contains } from './map'
import { canPipe, openSites, pipeSegment } from './rules'

test('the default and 18-property layouts retain the measured objects, including across concurrent tables', () => {
  for (const room of [{}, { plotCount: 18 }]) {
    const map = boardFor(room)
    expect(map.plots).toBe(plots)
    expect(map.sites).toBe(sites)
    expect(map.rim).toBe(rim)
    expect(map.edges).toBe(edges)
  }
  const expanded = boardFor({ plotCount: 54 })
  expect(expanded.sites).toHaveLength(507)
  expect(boardFor({ plotCount: 81 }).sites.length).toBeGreaterThan(750)
  expect(boardFor({ plotCount: 54 })).toBe(expanded)
  for (const size of [0, 6, 13.5, 82, Infinity]) expect(() => boardFor({ plotCount: size })).toThrow()
})

test('every generated board has connected, drillable land and three valid straight crossings per border', () => {
  for (let plotCount = 7; plotCount <= 81; plotCount++) {
    const room = { plotCount }
    const map = boardFor(room)
    if (!map.expanded) continue
    const { plots, sites, edges } = map
    expect(plots).toHaveLength(plotCount)
    expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length)
    expect(new Set(sites.map((s) => [s.region, s.ring, s.slot].join('/'))).size).toBe(sites.length)
    const graph = plots.map(() => new Set<number>())
    for (const { a, b, from, to, anchors } of edges) {
      graph[a - 1].add(b)
      graph[b - 1].add(a)
      if (anchors.length !== 3) throw new Error('Missing pipe anchors')
      for (let i = 0; i < 3; i++) {
        const [x, y] = pipeSegment(a, b, i, room)!
        const [q, p] = pipeSegment(b, a, i, room)!
        const dot = (y[0] - x[0]) * (to[0] - from[0]) + (y[1] - x[1]) * (to[1] - from[1])
        if (
          p !== x ||
          q !== y ||
          Math.abs(dot) > 1e-6 ||
          !contains(plots[a - 1].polygon, x) ||
          !contains(plots[b - 1].polygon, y)
        )
          throw new Error('Invalid crossing')
        const [u, v] = anchors[i]
        if (sites.some((s) => (s.x - u) ** 2 + (s.y - v) ** 2 < 400)) throw new Error('Obstructed pipe')
      }
    }
    expect(graph.every((adj) => adj.size >= 2)).toBe(true)
    const reached = new Set([1])
    reached.forEach((id) => graph[id - 1].forEach((neighbor) => reached.add(neighbor)))
    expect(reached.size).toBe(plotCount)
    for (const p of plots) {
      const holes = sites.filter((site) => site.plot === p.id)
      if (holes.length < 8 || holes.length > 12 || holes.length * 1000 !== p.price)
        throw new Error('Inconsistent pricing')
      if (!contains(p.polygon, p.label)) throw new Error('Missing property label')
      for (const s of holes) {
        if (!contains(p.polygon, [s.x, s.y]) || s.region !== Math.floor((p.id - 1) / 18))
          throw new Error('Misplaced site')
        if (holes.some((other) => other !== s && Math.hypot(other.x - s.x, other.y - s.y) < 31))
          throw new Error('Colliding sites')
      }
    }
  }
}, 15000)

test('private state is unnecessary to find open sockets, restrictions and valid pipe neighbors across regions', () => {
  const map = boardFor({ plotCount: 54 })
  const origin = map.edges.find((e) => e.a <= 18 && e.b > 18)!
  const room = {
    plotCount: 54,
    seats: [
      { id: 'x', plots: [origin.a] },
      { id: 'y', plots: [origin.b] },
    ],
    pipes: [],
    strikes: map.sites
      .filter((s) => s.plot === origin.a)
      .slice(0, 4)
      .map((s) => ({ siteId: s.id, cost: 2000, outcome: 'shallow' as const, seatId: 'x', at: 1 })),
  }
  expect(canPipe(room, origin.a, origin.b)).toBe(true)
  const restricted = { ...room, modifiers: [{ id: 'moratorium' as const, through: 4, region: 1, value: 1 }] }
  expect(openSites(restricted, 'x')).toEqual(openSites(room, 'x'))
  expect(openSites(restricted, 'y')).toHaveLength(0)
  expect(openSites(room, 'y').length).toBeGreaterThan(0)
})
