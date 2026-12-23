// Quarter-sawn walnut. Sum smooth noise at different scales along the grain,
// then warp the ridges around knots, plank seams and growth rings.
export function tabletop(canvas: HTMLCanvasElement) {
  const w = (canvas.width = 2000),
    h = (canvas.height = 1300)
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const data = image.data
  let seed = 45783
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const v = Float32Array.from({ length: 65536 }, () => random() - 0.5)
  function noise(x: number, y: number) {
    const a = Math.floor(x),
      b = Math.floor(y),
      i = ((b << 8) + a) & 65535
    const s = x - a,
      t = y - b,
      u = s * s * (3 - 2 * s),
      z = t * t * (3 - 2 * t)
    return (
      (1 - z) * ((1 - u) * v[i] + u * v[(i + 1) & 65535]) +
      z * ((1 - u) * v[(i + 256) & 65535] + u * v[(i + 257) & 65535])
    )
  }
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const across = y + x * 0.025 + 110
      const plank = Math.floor(across / 276),
        seam = across % 276
      const dx = (x - [95, 1220, 633, 1724, 432, 1163][plank]) * 0.28,
        dy = seam - 130 + 50 * Math.sin(plank * 13)
      const r = Math.hypot(dx, dy)
      const a =
        across +
        12 * plank +
        35 * noise(x / 700, y / 185) +
        6 * noise(x / 250, y / 80) +
        1.5 * noise(x / 64, y / 16)
      const b = a + ((31 * dy) / (r + 2)) * Math.exp(-r / 68)
      const grain = noise(x / 650, b / 22) * 24 + noise(x / 220, b / 5) * 12 + noise(x / 50, b / 1.5) * 17
      const ring = Math.sin(b * 0.94 + noise(x / 303, b / 25) * 9 + noise(x / 122, b / 4))
      const knot = Math.exp(-r / 24) * (16 * Math.sin(r * 1.8) + 28)
      const l =
        grain +
        (random() - 0.5) * 14 +
        noise(x / 500, y / 310) * 20 +
        ring * 2.7 -
        knot +
        v[plank] * 11 +
        (seam < 1.9 ? -32 : seam < 3 ? 12 : 0)
      data[i++] = 151 + l
      data[i++] = 87 + 0.79 * l
      data[i++] = 47 + 0.49 * l
      data[i++] = 255
    }
  ctx.putImageData(image, 0, 0)
}
