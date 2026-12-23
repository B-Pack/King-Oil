import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, ShapeUtils, Vector2 } from 'three'
import { rim, sites, type Point } from '@king/config'

export const TAU = Math.PI * 2
export const floor = -86
export const half = 500
export const radius = 5.75

// Fixed points in the common map are projected onto the table's XZ plane.
export const table = (x: number, y: number, height = 0): [number, number, number] => [
  x - half,
  height,
  y - half,
]

function geometry(positions: number[], indices: number[], colors?: number[]) {
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
  if (colors) mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

export function insert() {
  // The lip covers the very edge of the plate. Continue the artwork behind
  // it, so even sockets tucked partly beneath the lip can be cut cleanly.
  const plate = Array.from({ length: 128 }, (_, i) => {
    const a = (i * TAU) / 128,
      x = Math.sin(a),
      z = -Math.cos(a),
      r = 465 * squareRadius(x, z, 10)
    return new Vector2(half + x * r, half + z * r)
  })
  const holes = sites.map(({ x, y }) =>
    Array.from({ length: 18 }, (_, i) => {
      const a = (TAU * i) / 18
      return new Vector2(x + Math.sin(a) * radius, y - Math.cos(a) * radius)
    }),
  )
  const faces = ShapeUtils.triangulateShape(plate, holes)
  const vertices = plate.concat(holes.flat())
  const mesh = geometry(
    vertices.flatMap(({ x, y }) => table(x, y)),
    faces.flat().reverse(),
  )
  mesh.setAttribute(
    'uv',
    new Float32BufferAttribute(
      vertices.flatMap(({ x, y }) => [x / 1000, 1 - y / 1000]),
      2,
    ),
  )
  return mesh
}

function strip(indices: number[], n: number, i: number, j: number) {
  const a = i + j * n
  const b = ((i + 1) % n) + j * n
  indices.push(a, b, a + n, a + n, b, b + n)
}

export function wellSocket() {
  const p: number[] = [],
    c: number[] = [],
    f: number[] = []
  const profile = [
    [0, -13, '#070a09'],
    [5, -12, '#0a0e09'],
    [5, -3, '#18231b'],
    [5.15, -1.2, '#293124'],
    [radius, 0.08, '#977d4c'],
    [6.6, 0.12, '#e5cd8a'],
  ] as const
  for (const [j, [r, h, colour]] of profile.entries()) {
    const tint = new Color(colour)
    for (let i = 0; i < 18; i++) {
      const a = (TAU * i) / 18
      p.push(r * Math.sin(a), h, -r * Math.cos(a))
      c.push(...tint.toArray())
      if (j) strip(f, 18, i, j - 1)
    }
  }
  return geometry(p, f, c)
}

// Intersect a ray from the spindle with the traced edge of the insert.
// Sampling every section at the same bearing avoids twisting near corners.
function distanceToLip(x: number, z: number) {
  let r = Infinity
  rim.forEach(([x0, y0], i) => {
    const [x1, y1] = rim[(i + 1) % rim.length]
    const dx = x1 - x0,
      dz = y1 - y0
    const det = x * dz - z * dx
    if (Math.abs(det) < 1e-6) return
    const t = ((x0 - half) * z - (y0 - half) * x) / det
    const along = ((x0 - half) * dz - (y0 - half) * dx) / det
    if (t >= -1e-6 && t <= 1.000001 && along > 0) r = Math.min(r, along)
  })
  return r
}

function squareRadius(x: number, z: number, n: number) {
  return 1 / Math.pow(Math.abs(x) ** n + Math.abs(z) ** n, 1 / n)
}

const waves = (a: number) =>
  0.49 * Math.sin(27 * a + 1) +
  0.31 * Math.sin(43 * a + 2) +
  0.26 * Math.cos(56 * a + 1.1) +
  0.19 * Math.sin(68 * a + 0.5)

export function shell() {
  const p: number[] = [],
    f: number[] = [],
    c: number[] = []
  // Lip, retaining groove, raised hills, rounded edge, drafted skirt and foot.
  // Each row is radial fraction, nominal height, hill amplitude, occlusion.
  const profile = [
    [0, -4, 0, 0.24],
    [0.002, 3, 0, 0.49],
    [0.012, 6, 0, 0.84],
    [0.035, 7, 0, 1],
    [0.072, 6, 0, 0.8],
    [0.1, 5, 0, 0.65],
    [0.13, 5.5, 0.015, 0.73],
    [0.17, 7, 0.05, 0.87],
    [0.21, 9, 0.1, 0.93],
    [0.25, 11, 0.18, 0.96],
    [0.29, 14, 0.28, 0.98],
    [0.33, 16, 0.4, 1],
    [0.37, 18, 0.55, 1],
    [0.41, 20, 0.68, 1],
    [0.45, 21, 0.8, 1],
    [0.49, 22, 0.9, 1],
    [0.53, 23, 0.97, 1],
    [0.57, 24, 1, 1],
    [0.61, 24, 1, 1],
    [0.65, 24, 0.99, 1],
    [0.69, 23, 0.95, 1],
    [0.73, 22, 0.88, 1],
    [0.77, 20, 0.8, 1],
    [0.81, 18, 0.72, 1],
    [0.85, 15, 0.6, 1],
    [0.89, 12, 0.44, 1],
    [0.92, 8, 0.3, 1],
    [0.94, 4, 0.16, 1],
    [0.952, 0, 0, 1],
    [0.958, -6, 0, 1],
    [0.966, -12, 0, 1],
    [0.98, -61, 0, 0.92],
    [0.99, -74, 0, 0.89],
    [1, -80, 0, 0.83],
    [0.99, -84, 0, 0.67],
    [0.955, floor, 0, 0.32],
  ]
  const n = 640
  const sections = Array.from({ length: n }, (_, i) => {
    const a = (i * TAU) / n,
      x = Math.sin(a),
      z = -Math.cos(a)
    const inner = distanceToLip(x, z) - 0.7
    const outer = 488 * squareRadius(x, z, 13)
    const window = z > 0 ? 1 - MathUtils.smoothstep(Math.abs(x), 0.32, 0.42) : 0
    return { a, x, z, inner, outer, window }
  })
  for (const [j, [t, y, amp, shade]] of profile.entries()) {
    for (const [i, { a, x, z, inner, outer, window }] of sections.entries()) {
      const bumps = waves(a + 0.06 * Math.sin(t * 5))
      const fold = waves(a)
      const r = MathUtils.lerp(inner, outer + 8 * fold * (1 - window), t)
      const ridge = 11 * bumps + 4 * Math.sin(11 * a) + 10 * Math.sin(2 * a) ** 8
      const height = y + amp * ridge + amp * 2 * Math.sin(22 * t + 29 * a)
      const light = shade * (1 + 0.09 * amp * bumps)
      p.push(x * r, height, z * r)
      c.push(light, light, light)
      if (j === 0) continue
      // The side window is open through the skirt. The raised frame overlaps
      // the cut edges; only the decorative, independently rotating rims show.
      if (z > 0 && Math.abs(x * r) < 148 && j === 31) continue
      strip(f, n, i, j - 1)
    }
  }
  return geometry(p, f, c)
}

export function cover() {
  const p: number[] = [],
    f: number[] = [],
    c: number[] = []
  const n = 256
  const profile = [
    [0, 28, 1],
    [64, 28, 1],
    [80, 28, 1],
    [87, 28, 1],
    [92, 27.8, 1],
    [96, 26, 1],
    [98.5, 23, 1],
    [100, 19, 1],
    [101, 8, 0.91],
    [102, 5, 0.78],
    [104, 4, 0.9],
    [105, 3, 0.9],
    [105, 0, 0.39],
  ]
  for (const [j, [size, y, light]] of profile.entries()) {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n,
        x = Math.sin(a),
        z = -Math.cos(a)
      // Thumb recesses formed in the sides of the central housing.
      const recess = 7 * Math.exp(-(((z - 0.23) / 0.17) ** 2))
      const flute = 4 * Math.exp(-(((Math.sin(2 * a) - 0.84) / 0.14) ** 2))
      const indent = (recess + flute) * MathUtils.smoothstep(size, 70, 96)
      const r = size * squareRadius(x, z, 4.5) - indent
      p.push(x * r, y, z * r)
      c.push(light, light, light)
      if (j) strip(f, n, i, j - 1)
    }
  }
  return geometry(p, f, c)
}

export function plotShape(polygon: Point[]) {
  const points = polygon.map(([x, y]) => new Vector2(x, y))
  const triangles = ShapeUtils.triangulateShape(points, [])
  return geometry(
    points.flatMap((p) => table(p.x, p.y, 0.45)),
    triangles.flat().reverse(),
  )
}
