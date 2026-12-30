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
        if (holes.some((other) => other !== s && Math.hypot(other.x - s.x, other.y - s.y) < 38))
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

test.each([0, 47, 83052227, 1073741823])(
  'basins preserve each drilling template and usable straight routes for terrain %i',
  (terrain) => {
    expect(boardFor({ plotCount: 18, terrain: 47 })).toBe(boardFor({ plotCount: 18 }))
    for (let plotCount = 7; plotCount <= 81; plotCount++) {
      if (plotCount === 18) continue

      const room = { plotCount, terrain },
        map = boardFor(room)
      const graph = map.plots.map(() => new Set<number>())
      // Audit against the polygons themselves. Omitting a small border
      // must fail even when the rest of the field is still connected.
      const vertex = ([x, y]: number[]) => [Math.round(x * 1e6), Math.round(y * 1e6)].join(',')
      const mirrored = new Map<string, number>()
      const pairs = new Set<string>()
      for (const { id, polygon } of map.plots) {
        polygon.forEach((point, i) => {
          const u = vertex(point)
          const v = vertex(polygon[(i + 1) % polygon.length])
          if (u === v) return
          const other = mirrored.get(v + '/' + u)
          if (other) pairs.add(other + '-' + id)
          mirrored.set(u + '/' + v, id)
        })
      }
      expect(map.edges.map(({ a, b }) => a + '-' + b).sort()).toEqual([...pairs].sort())
      for (const { a, b, anchors } of map.edges) {
        if (anchors.length !== 3) throw Error('Missing parallel crossing')
        graph[a - 1].add(b)
        graph[b - 1].add(a)
        for (let i = 0; i < anchors.length; i++) {
          const [start, end] = pipeSegment(a, b, i, room)!
          if (!contains(map.plots[a - 1].polygon, start) || !contains(map.plots[b - 1].polygon, end))
            throw Error('bad route ' + [plotCount, terrain, a, b])
        }
      }
      const connected = new Set([1])
      connected.forEach((n) => graph[n - 1].forEach((x) => connected.add(x)))
      expect(connected.size).toBe(plotCount)
      expect(graph.every((g) => g.size >= 2)).toBe(true)
      expect(map.plots.every((p) => p.polygon.length >= 4)).toBe(true)
      for (const { label, polygon } of map.plots) {
        for (const [dx, dy] of [
          [-36, -18],
          [37, -18],
          [-36, 24],
          [37, 24],
          [96, 3],
        ]) {
          if (!contains(polygon, [label[0] + dx, label[1] + dy])) throw Error('clipped marker')
        }
      }
      const baseline = boardFor({ plotCount })
      const wells = map.plots.map(() => [] as typeof map.sites)
      for (const [i, site] of map.sites.entries()) {
        const ref = baseline.sites[i]
        const { polygon, label } = map.plots[site.plot - 1]
        for (const [index, [x, y]] of polygon.entries()) {
          const [u, v] = polygon[(index + 1) % polygon.length]
          const cross = (u - x) * (site.y - y) - (v - y) * (site.x - x)
          if (cross < 22 * Math.hypot(u - x, v - y) - 1e-7) throw Error('well too close to border')
        }
        if (
          site.id !== ref.id ||
          site.region !== ref.region ||
          site.plot !== ref.plot ||
          (Math.abs(site.x - label[0]) < 50 && Math.abs(site.y - label[1]) < 36) ||
          Math.hypot(site.x - label[0] - 96, site.y - label[1] - 3) < 31 ||
          Math.hypot(site.x - label[0] - 58, site.y - label[1] - 3) < 30 ||
          Math.hypot(site.x - label[0], site.y - label[1] + 42) < 30 ||
          Math.hypot(site.x - label[0] - 51, site.y - label[1] + 44) < 38 ||
          site.ring !== ref.ring ||
          site.slot !== ref.slot ||
          !contains(polygon, [site.x, site.y])
        )
          throw Error('bad site')
        if (wells[site.plot - 1].some((s) => Math.hypot(s.x - site.x, s.y - site.y) < 40))
          throw Error('colliding wells')
        wells[site.plot - 1].push(site)
      }
    }
  },
  20000,
)

test('scattered fields use the upper flanks and leave generous gaps on the standard twelve-player field', () => {
  for (const terrain of [0, 47, 83052227, 1073741823]) {
    const { plots, sites } = boardFor({ plotCount: 54, terrain })
    let flanks = 0
    let totalGap = 0
    for (const plot of plots) {
      const local = sites.filter((s) => s.plot === plot.id)
      if (local.some((site) => site.y < plot.label[1] + 36)) flanks++
      for (const site of local) {
        totalGap += Math.min(
          ...local.filter((s) => s !== site).map((s) => Math.hypot(s.x - site.x, s.y - site.y)),
        )
      }
    }
    expect(flanks / plots.length).toBeGreaterThan(0.9)
    expect(totalGap / sites.length).toBeGreaterThan(65)
  }
})

test('the eight-unit southern border of plot 9 takes three pipelines and excludes non-neighbours', () => {
  const shape = { plotCount: 54, terrain: 0 }
  const map = boardFor(shape)
  const edge = map.edges.find((e) => e.a === 9 && e.b === 18)!
  expect(Math.hypot(edge.from[0] - edge.to[0], edge.from[1] - edge.to[1])).toBeLessThan(9)
  const field = {
    ...shape,
    seats: [
      { id: 'origin', plots: [9] },
      { id: 'other', plots: [18, 54] },
    ],
    strikes: map.sites
      .filter((s) => s.plot === 9)
      .slice(0, 6)
      .map((s) => ({
        siteId: s.id,
        seatId: 'origin',
        outcome: 'shallow' as const,
        cost: 2000,
        at: 1,
      })),
  }
  const pipes = Array.from({ length: 3 }, (_, i) => ({ id: 'line' + i, from: 9, to: 18 }))
  expect(canPipe({ ...field, pipes: [] }, 9, 54)).toBe(false)
  for (let n = 0; n <= 3; n++) expect(canPipe({ ...field, pipes: pipes.slice(0, n) }, 9, 18)).toBe(n < 3)
})
