import type { BoardMap, Edge, Point } from './index'

// A ring of virtual neighbours cuts the outside parcels into the same
// irregular shapes as the interior. No geological inputs enter this function.
export function basin(base: BoardMap, seed: number): BoardMap {
  // Preserve the original seed retry rule so existing saves keep the same
  // polygons. Short borders are extra routes, never needed for connectivity.
  for (let attempt = 0; attempt < 8; attempt++) {
    const map = draw(base, seed + attempt, false)
    const graph = map.plots.map(() => new Set<number>())
    for (const { a, b, from, to } of map.edges) {
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 60) continue
      graph[a - 1].add(b)
      graph[b - 1].add(a)
    }
    const seen = new Set([1])
    seen.forEach((id) => graph[id - 1].forEach((other) => seen.add(other)))
    if (seen.size === map.plots.length && graph.every((row) => row.size >= 2)) return map
  }
  return draw(base, seed, true)
}

function draw(base: BoardMap, seed: number, regular: boolean): BoardMap {
  let state = seed
  function jitter(amount: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.round((state / 2147483648 - 1) * amount)
  }
  const count = base.plots.length
  const columns = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / columns)
  const cells: { x: number; y: number; id: number }[] = []
  const occupied: typeof cells = []
  for (let r = -1; r <= rows; r++) {
    // Share unused space between the top and bottom corners.
    const missing = columns * rows - count
    const short = r < Math.floor(missing / 2) || r >= rows - Math.ceil(missing / 2)
    const first = short && (r & 1) === 0 ? 1 : 0
    const end = columns - (short && first === 0 ? 1 : 0)
    for (let c = -1; c <= columns; c++) {
      const live = r >= 0 && r < rows && c >= first && c < end
      const cell = {
        x: 500 + (c - (columns - 1) / 2) * 265 + (r & 1 ? 38 : -38),
        y: 500 + (r - (rows - 1) / 2) * 246,
        id: live ? occupied.length + 1 : 0,
      }
      cells.push(cell)
      if (live) occupied.push(cell)
    }
  }
  // Start with safe spacing. Displace each centre independently while
  // retaining a clear area for its price, derrick and drilling sockets.
  if (!regular)
    for (const cell of cells) {
      for (let trial = 0; trial < 18; trial++) {
        const x = cell.x + jitter(89),
          y = cell.y + jitter(80)
        if (cells.some((p) => p !== cell && (p.x - x) ** 2 + (p.y - y) ** 2 < 216 ** 2)) continue
        cell.x = x
        cell.y = y
        break
      }
    }
  const edges: Edge[] = []
  const plots = occupied.map(({ x, y, id }) => {
    let polygon: Point[] = [
      [x - 380, y - 380],
      [x + 380, y - 380],
      [x + 380, y + 380],
      [x - 380, y + 380],
    ]
    const near = cells.filter((c) => c.id !== id && Math.hypot(c.x - x, c.y - y) < 760)
    for (const other of near) {
      // Clip to the half-plane on this parcel's side of the bisector.
      const dx = other.x - x,
        dy = other.y - y
      const distance = ([u, v]: Point) => (u - x - dx / 2) * dx + (v - y - dy / 2) * dy
      const next: Point[] = []
      polygon.forEach((a, i) => {
        const b = polygon[(i + 1) % polygon.length]
        const da = distance(a),
          db = distance(b)
        if (da <= 0) next.push(a)
        if (Math.sign(da) * Math.sign(db) < 0) {
          const t = da / (da - db)
          next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
        }
      })
      polygon = next
    }
    polygon.forEach((from, i) => {
      const to = polygon[(i + 1) % polygon.length]
      const dx = to[0] - from[0],
        dy = to[1] - from[1]
      const length = Math.hypot(dx, dy)
      if (length < 1e-7) return // Reject only numerical slivers at corner contacts.
      const mx = from[0] + dx / 2,
        my = from[1] + dy / 2
      const neighbor = near.find(
        (c) => c.id > id && Math.abs(Math.hypot(mx - c.x, my - c.y) - Math.hypot(mx - x, my - y)) < 1e-6,
      )
      if (!neighbor) return
      const step = Math.min(16, length / 4)
      const anchors = [0, -step, step].map((d): Point => [mx + (dx * d) / length, my + (dy * d) / length])
      edges.push({ a: id, b: neighbor.id, from, to, anchors })
    })
    return { ...base.plots[id - 1], polygon, label: [x - 39, y - 55] as Point }
  })
  const offsets = plots.map(() => [jitter(8), jitter(8), jitter(8)])
  const sites = base.sites.map((site) => {
    const center = occupied[site.plot - 1]
    const [u, v] = base.plots[site.plot - 1].label
    const row = Math.round((site.y - v - 40) / 39)
    return {
      ...site,
      x: center.x + site.x - u - 42 + offsets[site.plot - 1][row],
      y: center.y + site.y - v - 61,
    }
  })
  // Break up the printed rows without disturbing socket identities, tool
  // clearance, or the top strip reserved for the price and ownership pieces.
  for (const plot of plots) {
    const local = sites.filter((s) => s.plot === plot.id)
    const center = occupied[plot.id - 1]
    for (const site of local) {
      for (let trial = 0; trial < 10; trial++) {
        const x = site.x + jitter(15),
          y = site.y + jitter(15)
        if (y < center.y - 26 || Math.hypot(x - center.x, y - center.y) > 79) continue
        if (local.some((s) => s !== site && Math.hypot(s.x - x, s.y - y) < 32)) continue
        site.x = x
        site.y = y
        break
      }
    }
  }
  const vertices = plots.flatMap((p) => p.polygon)
  const h = Math.ceil(Math.max(...vertices.map((p) => Math.abs(p[1] - 500)))) + 84
  const w = Math.max(h, Math.ceil(Math.max(...vertices.map((p) => Math.abs(p[0] - 500)))) + 84)
  const rim: Point[] = [
    [500 - w, 500 - h],
    [500 + w, 500 - h],
    [500 + w, 500 + h],
    [500 - w, 500 + h],
  ]
  return { plots, sites, edges, rim, width: w * 2, height: h * 2, expanded: true, highlands: true }
}
