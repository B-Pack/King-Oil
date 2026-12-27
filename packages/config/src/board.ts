import { basin } from './basin'
import type { Plot, Point, Edge, Site } from './index'
import { plots, sites, edges, rim } from './map'

export type BoardShape = { plotCount?: number; terrain?: number }
const classic = { plots, sites, edges, rim, expanded: false, width: 1000, height: 1000 }
export type BoardMap = typeof classic & { highlands?: boolean }
const maps = new Map<number, BoardMap>([[plots.length, classic]])
const templates = plots.map((plot) => sites.filter((site) => site.plot === plot.id).sort((a, b) => a.y - b.y))

// A region samples one copy of the physical inventory without replacement.
// Sort sockets north to south and then west to east within each new row to
// keep local geology correlated. Never resample a ring or slot to fit a grid.
const pitch = 184
function field(count: number): BoardMap {
  const columns = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / columns)
  const width = columns * pitch
  const height = rows * pitch
  const left = 500 - width / 2
  const top = 500 - height / 2
  const plots: Plot[] = []
  const sites: Site[] = []
  const edges: Edge[] = []
  const cells = new Map<number, Plot>()
  // Leave short rows on opposite sides. This avoids a one-border peninsula
  // even on the smallest boards. Unused margins are printed scenery.
  const vacant = rows * columns - count
  const corners = Array.from({ length: rows + 1 }, (_, y) =>
    Array.from({ length: columns + 1 }, (_, x): Point => [
      left + x * pitch + (x && x < columns ? Math.round(7 * Math.sin(y * 7 + x * 13)) : 0),
      top + y * pitch + (y && y < rows ? Math.round(7 * Math.cos(y * 11 + x * 6)) : 0),
    ]),
  )
  function border(other: Plot | undefined, plot: Plot, i: number) {
    if (!other) return
    // Directed clockwise about the lower-numbered plot. All three anchors
    // have over 20 units of clearance on both sides by construction.
    const from = other.polygon[i]
    const to = other.polygon[i + 1]
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const length = Math.hypot(dx, dy)
    const anchors = [0, -18, 18].map((delta): Point => [
      from[0] + dx * (0.5 + delta / length),
      from[1] + dy * (0.5 + delta / length),
    ])
    edges.push({ a: other.id, b: plot.id, from, to, anchors })
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      if (col === 0 && row < Math.floor(vacant / 2)) continue
      if (col === columns - 1 && row >= rows - Math.ceil(vacant / 2)) continue
      const n = plots.length
      const id = n + 1
      const region = Math.floor(n / templates.length)
      const source = templates[n % templates.length]
      const x = left + col * pitch,
        y = top + row * pitch
      const plot: Plot = {
        id,
        price: source.length * 1000,
        label: [x + 50, y + 29],
        polygon: [corners[row][col], corners[row][col + 1], corners[row + 1][col + 1], corners[row + 1][col]],
      }
      const cell = row * columns + col
      if (col) border(cells.get(cell - 1), plot, 1)
      border(cells.get(cell - columns), plot, 2)
      cells.set(cell, plot)
      plots.push(plot)
      for (let r = 0; r < 3; r++) {
        const a = Math.round((r * source.length) / 3)
        const b = Math.round(((r + 1) * source.length) / 3)
        const line = source.slice(a, b).sort((u, v) => u.x - v.x)
        line.forEach(({ ring, slot }, j) => {
          const site = a + j + 1
          sites.push({
            id: id + '-' + String(site).padStart(2, '0'),
            plot: id,
            region,
            ring,
            slot,
            x: x + pitch / 2 + 38 * (j - (line.length - 1) / 2) + Math.round(3 * Math.sin(site * 9 + id)),
            y: y + 69 + 39 * r + Math.round(3 * Math.cos(site * 7 + id * 9)),
          })
        })
      }
    }
  }
  const rim: Point[] = [
    [left, top],
    [left + width, top],
    [left + width, top + height],
    [left, top + height],
  ]
  return { plots, sites, edges, rim, expanded: true, width, height }
}

// Geometry variants never depend on hidden rotations or deck order.
const basins = new Map<string, BoardMap>()
export function boardFor(room?: BoardShape | null): BoardMap {
  const n = room?.plotCount ?? plots.length
  if (!Number.isInteger(n) || n < 7 || n > 81) throw new RangeError('Board size must be 7–81 properties.')
  let map = maps.get(n)
  if (!map) {
    map = field(n)
    maps.set(n, map)
  }
  if (room?.terrain === undefined || !map.expanded) return map
  const key = n + '/' + room.terrain
  let result = basins.get(key)
  if (!result) {
    result = basin(map, room.terrain)
    if (basins.size >= 64) basins.delete(basins.keys().next().value!)
    basins.set(key, result)
  }
  return result
}
