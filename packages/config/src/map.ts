import type { Point, Site, Plot, Edge } from './index'
import { holes } from './survey'

export const mapRevision = 'survey-1'
// Projective fit of the manually picked centres to seven equally spaced rings.
// 1 board unit is about one photo pixel at the centre.
export function normalize(px: number, py: number): Point {
  const x = px - 518.564163,
    y = py - 484.075019
  const d = 1 - 0.00002830594 * x + 0.00008850629 * y
  return [500 + (x + 0.01190085 * y) / d, 500 + (1.00717245 * y - 0.01568249 * x) / d]
}
export const radii = { first: 155.837881, pitch: 35.8720522 }
export const sites: Site[] = holes.flatMap((row, i) =>
  row.map(([px, py], j) => {
    const [x, y] = normalize(px, py)
    const ring = Math.round((Math.hypot(x - 500, y - 500) - radii.first) / radii.pitch)
    const slot = (Math.round((Math.atan2(x - 500, 500 - y) * 24) / Math.PI) + 48) % 48
    return { id: i + 1 + '-' + String(j + 1).padStart(2, '0'), plot: i + 1, x, y, ring, slot }
  }),
)

// Clockwise arcs separated at the exact points where property lines meet the rim.
const arcs: Point[][] = [
  [
    [119, 400],
    [120, 375],
    [117, 356],
    [122, 336],
    [132, 317],
    [135, 302],
    [131, 258],
    [132, 226],
    [138, 192],
    [149, 161],
    [165, 140],
    [183, 129],
    [199, 125],
    [243, 128],
    [269, 129],
  ],
  [
    [269, 129],
    [305, 120],
    [321, 122],
    [333, 127],
    [347, 125],
    [359, 115],
    [378, 100],
    [394, 96],
    [421, 95],
    [445, 92],
    [464, 88],
  ],
  [
    [464, 88],
    [491, 84],
    [552, 84],
    [599, 91],
  ],
  [
    [599, 91],
    [654, 101],
    [694, 117],
    [729, 128],
    [770, 150],
    [806, 168],
  ],
  [
    [806, 168],
    [825, 174],
    [843, 186],
    [857, 210],
    [869, 233],
    [883, 252],
    [891, 272],
    [892, 288],
    [885, 315],
    [886, 328],
  ],
  [
    [886, 328],
    [895, 348],
    [900, 368],
    [899, 406],
  ],
  [
    [899, 406],
    [908, 444],
    [911, 499],
    [907, 542],
    [909, 595],
    [902, 630],
    [901, 653],
  ],
  [
    [901, 653],
    [908, 676],
    [906, 693],
    [891, 724],
    [889, 742],
    [895, 780],
    [891, 802],
    [882, 820],
    [867, 831],
    [846, 836],
    [816, 843],
    [796, 842],
    [779, 834],
    [762, 832],
    [718, 850],
    [679, 860],
    [658, 862],
    [641, 860],
  ],
  [
    [641, 860],
    [609, 849],
    [583, 849],
    [544, 856],
    [482, 860],
    [435, 852],
  ],
  [
    [435, 852],
    [394, 857],
    [368, 858],
    [347, 855],
    [318, 840],
    [280, 827],
    [253, 814],
    [227, 806],
    [209, 793],
    [193, 771],
    [178, 746],
  ],
  [
    [178, 746],
    [166, 725],
    [163, 708],
    [173, 681],
    [175, 662],
    [168, 636],
    [145, 610],
    [132, 597],
    [123, 579],
    [121, 550],
  ],
  [
    [121, 550],
    [117, 503],
    [115, 450],
    [119, 400],
  ],
]
const fix = (raw: Point[]) => raw.map(([x, y]) => normalize(x, y))
export const rim = fix(arcs.flatMap((arc) => arc.slice(0, -1)))
// Shared vertices use identical measurements. The gap in the centre is the housing.
const outlines: Point[][] = [
  [...arcs[0], [352, 236], [318, 335], [286, 420]],
  [...arcs[1], [451, 140], [468, 210], [462, 239], [352, 236]],
  [...arcs[2], [597, 129], [583, 164], [584, 217], [539, 210], [468, 210], [451, 140]],
  [
    ...arcs[3],
    [717, 186],
    [711, 197],
    [722, 249],
    [707, 279],
    [659, 284],
    [627, 269],
    [623, 230],
    [613, 224],
    [584, 217],
    [583, 164],
    [597, 129],
  ],
  [...arcs[4], [664, 322], [659, 284], [707, 279], [722, 249], [711, 197], [717, 186]],
  [
    [352, 236],
    [462, 239],
    [468, 210],
    [539, 210],
    [537, 390],
    [458, 400],
    [416, 344],
    [318, 335],
  ],
  [
    [539, 210],
    [584, 217],
    [613, 224],
    [623, 230],
    [627, 269],
    [659, 284],
    [664, 322],
    [679, 436],
    [605, 434],
    [537, 390],
  ],
  [...arcs[5], [827, 427], [768, 438], [679, 436], [664, 322]],
  [...arcs[11], [286, 420], [266, 475], [276, 524]],
  [
    [286, 420],
    [318, 335],
    [416, 344],
    [458, 400],
    [442, 540],
    [320, 535],
    [276, 524],
    [266, 475],
  ],
  [
    [605, 434],
    [679, 436],
    [768, 438],
    [827, 427],
    [833, 456],
    [820, 487],
    [833, 562],
    [813, 582],
    [789, 573],
    [734, 565],
    [606, 516],
  ],
  [
    ...arcs[6],
    [838, 648],
    [754, 667],
    [734, 565],
    [789, 573],
    [813, 582],
    [833, 562],
    [820, 487],
    [833, 456],
    [827, 427],
  ],
  [...arcs[10], [276, 524], [320, 535], [292, 690], [250, 692], [235, 746]],
  [
    [320, 535],
    [442, 540],
    [573, 576],
    [578, 684],
    [539, 698],
    [518, 688],
    [453, 688],
    [292, 690],
  ],
  [
    [573, 576],
    [606, 516],
    [734, 565],
    [754, 667],
    [692, 696],
    [646, 690],
    [595, 681],
    [578, 684],
  ],
  [...arcs[9], [235, 746], [250, 692], [292, 690], [453, 688]],
  [...arcs[8], [453, 688], [518, 688], [539, 698], [578, 684], [595, 681], [646, 690]],
  [...arcs[7], [646, 690], [692, 696], [754, 667], [838, 648]],
]
const labels: Point[] = [
  [190, 249],
  [382, 205],
  [502, 166],
  [636, 155],
  [830, 254],
  [497, 257],
  [560, 299],
  [747, 386],
  [184, 501],
  [304, 475],
  [739, 490],
  [877, 450],
  [193, 610],
  [517, 631],
  [600, 653],
  [364, 741],
  [507, 745],
  [812, 768],
]
const thousands = [12, 8, 9, 11, 9, 9, 8, 8, 10, 10, 9, 8, 8, 10, 8, 8, 12, 12]
export const plots: Plot[] = outlines.map((polygon, i) => ({
  id: i + 1,
  price: thousands[i] * 1000,
  polygon: fix(polygon),
  label: normalize(...labels[i]),
}))

export function contains(polygon: Point[], [x, y]: Point) {
  let inside = false
  polygon.forEach(([ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length]
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside
  })
  return inside
}

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
// Keep only borders, never corner contacts. A 22-unit pipe crosses at right angles.
export const edges: Edge[] = []
for (const plot of plots)
  plot.polygon.forEach((from, i) => {
    const to = plot.polygon[(i + 1) % plot.polygon.length]
    const other = plots.find(
      (p) =>
        p.id > plot.id &&
        p.polygon.some((v, j) => same(v, to) && same(p.polygon[(j + 1) % p.polygon.length], from)),
    )
    if (!other) return
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      len = Math.hypot(dx, dy)
    const anchors: Point[] = []
    for (let n = 0; n < Math.floor(len / 18); n++) {
      const u = 0.5 + ((n - (Math.floor(len / 18) - 1) / 2) * 18) / len
      const x = from[0] + u * dx,
        y = from[1] + u * dy
      if (sites.some((s) => Math.hypot(s.x - x, s.y - y) < 20)) continue
      if (
        contains(plot.polygon, [x - (11 * dy) / len, y + (11 * dx) / len]) &&
        contains(other.polygon, [x + (11 * dy) / len, y - (11 * dx) / len])
      )
        anchors.push([x, y])
    }
    edges.push({ a: plot.id, b: other.id, from, to, anchors })
  })
