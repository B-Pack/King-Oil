import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { BoardMap } from '@king/config'

// Keep the basin floor clear. Only the outside strip and unused corners rise
// above the paper insert. A shared vertex grid gives the mould rounded ridges.
export function relief({ width, height, plots }: BoardMap) {
  const nx = Math.ceil(width / 12),
    nz = Math.ceil(height / 12)
  const positions: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const pine = new Color('#104731'),
    fern = new Color('#509348')
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = width * (i / nx - 0.5),
        z = height * (j / nz - 0.5)
      const edge = Math.min(width / 2 - Math.abs(x), height / 2 - Math.abs(z))
      let d2 = Infinity
      for (const {
        label: [u, v],
      } of plots)
        d2 = Math.min(d2, (x + 461 - u) ** 2 + (z + 445 - v) ** 2)
      const outside = Math.max(0, Math.min(1, (Math.sqrt(d2) - 245) / 66))
      const slope = Math.max(outside, Math.max(0, Math.min(1, (77 - edge) / 38)))
      const waves =
        Math.sin(x * 0.039 + z * 0.02) +
        Math.sin(x * 0.023 - z * 0.048) +
        0.46 * Math.sin(x * 0.087 + z * 0.09) +
        0.26 * Math.cos(x * 0.192 - z * 0.11)
      const y = -4 + slope * (13 + Math.min(1, edge / 32) * (31 + 11 * waves))
      positions.push(x, y, z)
      const tint = pine.clone().lerp(fern, Math.max(0, y) / 80)
      colors.push(tint.r, tint.g, tint.b)
      if (i && j) {
        const n = j * (nx + 1) + i
        faces.push(n - nx - 2, n - 1, n, n - nx - 2, n, n - nx - 1)
      }
    }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
  mesh.setIndex(faces)
  mesh.computeVertexNormals()
  return mesh
}
