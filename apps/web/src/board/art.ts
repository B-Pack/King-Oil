import { normalize, plots, edges, type Point } from '@king/config'

// Draw in survey coordinates. This is a printed insert, with no photos or lighting baked in.
export function makeArt(landscapeOnly = false) {
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = 2560)
  const c = canvas.getContext('2d')!
  c.scale(size / 1000, size / 1000)
  let seed = 74
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const path = (points: Point[], fill: string, stroke = '', width = 1) => {
    c.beginPath()
    for (const [x, y] of points) c.lineTo(x, y)
    if (fill) {
      c.closePath()
      c.fillStyle = fill
      c.fill()
    }
    if (stroke) {
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke()
    }
  }
  function trace(points: Point[], fill: string, stroke = '', width = 1) {
    path(
      points.map((p) => normalize(...p)),
      fill,
      stroke,
      width,
    )
  }
  function oval(x: number, y: number, r: number, h: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, r, h, 0, 0, Math.PI * 2)
    c.fill()
  }
  // Interleaved ink colours and bowed furrows.
  function field(points: Point[], base: string, ink: string, angle = 0, spacing = 4, curve = 0) {
    const vertices = points.map((p) => normalize(...p))
    c.save()
    path(vertices, base)
    c.clip()
    const bounds = vertices.map((p) => p[0]),
      rows = vertices.map((p) => p[1])
    const width = Math.max(...bounds) - Math.min(...bounds),
      height = Math.max(...rows) - Math.min(...rows)
    const r = Math.hypot(width, height) * 0.55
    c.translate(Math.min(...bounds) + width / 2, Math.min(...rows) + height / 2)
    c.rotate(angle)
    for (let i = -r - curve; i < r + curve; i += spacing) {
      c.beginPath()
      c.moveTo(-r, i)
      c.quadraticCurveTo(0, i - curve, r, i + rand() * 2)
      c.lineWidth = spacing * (0.36 + rand() * 0.15)
      c.strokeStyle = ink
      c.stroke()
      c.strokeStyle = '#ffebaa60'
      c.lineWidth = 0.65
      c.stroke()
    }
    c.restore()
  }
  c.fillStyle = '#d7d479'
  c.fillRect(0, 0, 1000, 1000)
  field(
    [
      [60, 80],
      [960, 65],
      [980, 907],
      [50, 901],
    ],
    '#d8d680',
    '#c7c56a',
    -0.18,
    3,
  )
  field(
    [
      [165, 85],
      [379, 78],
      [424, 277],
      [358, 273],
      [318, 147],
    ],
    '#f4e38e',
    '#e5d067',
    0.24,
  )
  field(
    [
      [110, 330],
      [175, 266],
      [236, 282],
      [271, 201],
      [359, 233],
      [313, 349],
      [226, 338],
    ],
    '#b77551',
    '#e8b981',
    -1.23,
    5,
  )
  field(
    [
      [283, 85],
      [408, 95],
      [459, 145],
      [444, 240],
      [347, 235],
      [271, 126],
    ],
    '#b8c468',
    '#d7d97d',
    -0.12,
    4,
    12,
  )
  field(
    [
      [416, 80],
      [596, 63],
      [582, 222],
      [466, 209],
      [450, 141],
      [390, 128],
    ],
    '#e8dc79',
    '#c3c262',
    -1.48,
  )
  field(
    [
      [593, 55],
      [670, 52],
      [690, 151],
      [589, 145],
    ],
    '#d28c5c',
    '#eeb681',
    1.45,
  )
  field(
    [
      [658, 97],
      [750, 91],
      [830, 179],
      [718, 193],
      [690, 259],
    ],
    '#b7be69',
    '#dbd77b',
    -0.4,
    4,
    30,
  )
  field(
    [
      [342, 235],
      [466, 240],
      [472, 346],
      [307, 344],
    ],
    '#d9bd74',
    '#86783e',
    0.02,
    4,
  )
  field(
    [
      [476, 210],
      [539, 212],
      [537, 290],
      [466, 285],
    ],
    '#aeb95b',
    '#dcd675',
    -1.52,
  )
  field(
    [
      [477, 283],
      [655, 287],
      [665, 357],
      [473, 341],
    ],
    '#efe177',
    '#c4bd5b',
    1.57,
    4,
  )
  field(
    [
      [539, 208],
      [621, 221],
      [627, 286],
      [540, 285],
    ],
    '#bcbc59',
    '#e2d46c',
    1.48,
  )
  field(
    [
      [588, 198],
      [648, 192],
      [666, 302],
      [625, 292],
      [622, 226],
      [584, 220],
    ],
    '#d27c55',
    '#efb585',
    1.42,
  )
  field(
    [
      [545, 286],
      [657, 286],
      [671, 354],
      [545, 343],
    ],
    '#a7b66d',
    '#c4cf83',
    0.03,
    3,
  )
  field(
    [
      [200, 351],
      [451, 352],
      [458, 421],
      [258, 423],
      [154, 414],
    ],
    '#f1e38b',
    '#d9d579',
    -0.15,
    4,
    9,
  )
  field(
    [
      [316, 343],
      [391, 351],
      [352, 416],
      [290, 419],
    ],
    '#b9c379',
    '#aabb6f',
    0.06,
  )
  field(
    [
      [280, 418],
      [353, 418],
      [344, 548],
      [254, 535],
    ],
    '#cab775',
    '#988044',
    -1.35,
    4,
  )
  field(
    [
      [356, 461],
      [455, 461],
      [456, 562],
      [348, 552],
    ],
    '#c47a56',
    '#df9866',
    0.01,
    3,
  )
  field(
    [
      [685, 344],
      [898, 343],
      [900, 413],
      [752, 438],
      [677, 436],
    ],
    '#e4da79',
    '#eeda75',
    -0.4,
    3,
  )
  field(
    [
      [784, 448],
      [935, 391],
      [940, 633],
      [815, 597],
    ],
    '#a5b366',
    '#b9c679',
    0.01,
    4,
  )
  field(
    [
      [650, 431],
      [734, 437],
      [681, 518],
      [709, 553],
      [602, 519],
    ],
    '#afb762',
    '#c9c871',
    -1.39,
    4,
    32,
  )
  field(
    [
      [233, 542],
      [321, 534],
      [300, 653],
      [252, 629],
    ],
    '#da946e',
    '#dd9b68',
    1.22,
    4,
  )
  field(
    [
      [154, 585],
      [227, 577],
      [277, 648],
      [161, 709],
    ],
    '#c3c962',
    '#e5d378',
    1.22,
    4,
  )
  field(
    [
      [322, 532],
      [476, 543],
      [446, 689],
      [362, 686],
      [304, 637],
    ],
    '#a9bc73',
    '#c8cf80',
    0.01,
    3,
  )
  field(
    [
      [470, 554],
      [573, 580],
      [574, 711],
      [449, 692],
    ],
    '#cdc070',
    '#dccc83',
    -1.55,
    3,
  )
  field(
    [
      [576, 612],
      [667, 610],
      [683, 700],
      [578, 689],
    ],
    '#be694b',
    '#ec966b',
    1.5,
    4,
  )
  field(
    [
      [671, 612],
      [743, 605],
      [760, 670],
      [685, 697],
    ],
    '#a4ad4c',
    '#e1d977',
    1.34,
    6,
  )
  field(
    [
      [260, 806],
      [283, 745],
      [357, 693],
      [459, 686],
      [444, 809],
    ],
    '#d38960',
    '#925737',
    -0.36,
    5,
    72,
  )
  field(
    [
      [456, 693],
      [535, 696],
      [538, 843],
      [434, 840],
    ],
    '#ba624b',
    '#d8875c',
    1.61,
    4,
  )
  field(
    [
      [645, 694],
      [758, 678],
      [726, 874],
      [641, 873],
    ],
    '#acb858',
    '#dac775',
    -1,
    4,
  )
  function orchard(p: Point[], base: string, step: number) {
    c.save()
    trace(p, base)
    c.clip()
    const ux = p.map((q) => q[0]),
      uy = p.map((q) => q[1])
    for (let i = 0, y = Math.min(...uy); y < Math.max(...uy); y += step, i++)
      for (let x = Math.min(...ux) + ((i % 2) * step) / 2; x < Math.max(...ux); x += step) {
        const [a, b] = normalize(x, y)
        oval(a, b, 2.1, 1.9, '#87542e')
        oval(a - 0.3, b - 0.65, 1.4, 1.2, '#c28f4a')
      }
    c.restore()
  }
  orchard(
    [
      [449, 148],
      [540, 152],
      [540, 211],
      [466, 210],
    ],
    '#db9165',
    6,
  )
  orchard(
    [
      [546, 372],
      [668, 373],
      [680, 436],
      [557, 430],
    ],
    '#debd75',
    5,
  )
  orchard(
    [
      [576, 507],
      [736, 564],
      [743, 608],
      [575, 615],
    ],
    '#e2bd75',
    6,
  )
  // Tree belts and ponds. Use stipple over a muted shadow for the lithograph.
  function grove(points: Point[], spread: number) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = normalize(...points[i - 1]),
        [x, y] = normalize(...points[i])
      const count = Math.ceil(Math.hypot(a - x, b - y) * 0.7)
      for (let j = 0; j < count; j++) {
        const u = a + ((x - a) * j) / count + (rand() - 0.5) * spread,
          v = b + ((y - b) * j) / count + (rand() - 0.5) * spread
        const r = 3 + rand() * spread * 0.33
        oval(u + 1, v + 2, r, r * 0.93, '#614e36')
        oval(u, v, r, r * 0.95, rand() > 0.5 ? '#808043' : '#686638')
        for (let k = 0; k < 11; k++)
          oval(
            u + (rand() - 0.55) * r * 1.6,
            v + (rand() - 0.62) * r * 1.45,
            rand() * 2 + 0.32,
            rand() * 2 + 0.4,
            rand() > 0.5 ? '#4f532c' : '#aaa552',
          )
      }
    }
  }
  grove(
    [
      [119, 233],
      [162, 185],
      [195, 178],
      [270, 202],
      [274, 244],
      [323, 252],
    ],
    39,
  )
  grove(
    [
      [139, 242],
      [151, 306],
      [194, 317],
      [229, 279],
    ],
    14,
  )
  grove(
    [
      [664, 216],
      [737, 235],
      [783, 258],
      [798, 286],
      [877, 306],
    ],
    17,
  )
  grove(
    [
      [766, 221],
      [819, 228],
      [856, 182],
    ],
    13,
  )
  grove(
    [
      [616, 451],
      [686, 449],
      [714, 472],
      [744, 468],
      [793, 420],
      [857, 380],
    ],
    14,
  )
  grove(
    [
      [764, 480],
      [821, 519],
      [853, 585],
      [807, 600],
      [784, 657],
    ],
    14,
  )
  grove(
    [
      [162, 553],
      [190, 570],
      [240, 546],
    ],
    13,
  )
  grove(
    [
      [539, 796],
      [582, 814],
      [645, 791],
    ],
    22,
  )
  grove(
    [
      [702, 833],
      [732, 761],
      [787, 746],
      [834, 705],
      [886, 751],
    ],
    13,
  )
  function lake(cx: number, cy: number, rx: number, ry: number) {
    const shore: Point[] = []
    for (let a = 0; a < 6.28; a += 0.09) {
      const r = 1 + 0.06 * Math.sin(a * 3) + 0.04 * Math.sin(a * 5) + 0.035 * rand()
      shore.push(normalize(cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)))
    }
    c.save()
    path(shore, '#a3bfad', '#a7955f', 4)
    c.clip()
    for (let i = 0; i < 550; i++) {
      const [x, y] = normalize(cx + (rand() * 2 - 1) * rx, cy + (rand() * 2 - 1) * ry)
      oval(x, y, 1 + rand() * 4, 0.43, '#eff0ba66')
    }
    c.restore()
  }
  lake(193, 256, 64, 48)
  lake(808, 786, 87, 63)
  const road: Point[] = [
    [131, 698],
    [210, 689],
    [262, 665],
    [294, 637],
    [336, 511],
    [364, 403],
    [395, 371],
    [456, 364],
    [681, 368],
    [822, 341],
  ]
  for (const [w, col] of [
    [10, '#b39b68'],
    [7, '#e3c996'],
  ] as const)
    trace(road, '', col, w)
  const rail: Point[] = [
    [106, 369],
    [268, 337],
    [293, 334],
    [436, 343],
    [605, 347],
    [706, 362],
    [933, 362],
  ]
  trace(rail, '', '#f2d39c', 16)
  c.setLineDash([1.65, 2])
  trace(rail, '', '#995335', 13)
  c.setLineDash([])
  trace(rail, '', '#8f402e', 9)
  trace(rail, '', '#d49761', 6)
  c.setLineDash([1.55, 2.1])
  trace(rail, '', '#f6dda2', 6)
  c.setLineDash([])
  for (let i = 0; i < 5; i++) {
    const [x, y] = normalize(754 + i * 32, 360)
    c.fillStyle = '#5c3829'
    c.fillRect(x - 15, y - 5, 31, 11)
    c.fillStyle = i === 2 ? '#85382e' : '#bb563d'
    c.fillRect(x - 14, y - 6, 29, 8)
    c.fillStyle = '#e19362'
    c.fillRect(x - 13, y - 6, 27, 1.7)
    if (!i) {
      c.fillStyle = '#342e26'
      c.fillRect(x - 10, y - 9, 6, 6)
      c.fillRect(x + 2, y - 11, 11, 9)
    }
  }
  function barn(x: number, y: number, k: number) {
    c.save()
    c.translate(...normalize(x, y))
    c.scale(k, k)
    path(
      [
        [-16, 9],
        [14, 18],
        [36, 9],
        [21, -1],
      ],
      '#896e40',
    )
    path(
      [
        [-14, 10],
        [-14, -4],
        [-4, -16],
        [8, -4],
        [8, 13],
      ],
      '#ffecbc',
      '#765436',
    )
    path(
      [
        [8, 13],
        [8, -5],
        [30, -8],
        [30, 6],
      ],
      '#ba543a',
      '#774128',
    )
    path(
      [
        [-5, -16],
        [18, -20],
        [32, -8],
        [7, -3],
      ],
      '#fff0bf',
      '#924b30',
      1.6,
    )
    c.fillStyle = '#784533'
    c.fillRect(-9, 1, 9, 10)
    for (let i = 0; i < 2; i++) {
      const a = 32 + i * 8
      c.fillStyle = i ? '#d38a62' : '#f4dfaf'
      c.fillRect(a, -16, 8, 22)
      oval(a + 4, -16, 4, 4, '#f5e9c4')
      c.fillStyle = '#875d3d'
      c.fillRect(a + 6, -15, 2, 21)
    }
    c.restore()
  }
  barn(774, 205, 1.14)
  barn(197, 566, 0.78)
  barn(597, 821, 1.1)
  barn(405, 341, 0.99)
  if (landscapeOnly) return canvas
  // Shared borders are printed once. The insert perimeter tucks under the rim.
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const { from, to } of edges) path([from, to], '', '#403724', 6)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const {
    label: [x, y],
    id,
    price,
  } of plots) {
    c.fillStyle = '#322c1e'
    c.font = '900 27px Arial,sans-serif'
    c.fillText(String(id), x, y)
    c.font = 'bold 9.5px Arial,sans-serif'
    c.fillText('$' + price.toLocaleString('en-US'), x, y + 16)
  }
  // Fine, non-repeating paper grain, fixed across cameras and reconnects.
  const image = c.getImageData(0, 0, size, size),
    d = image.data
  for (let i = 0; i < d.length; i += 4) {
    const noise = (rand() - 0.5) * 31
    d[i] += noise
    d[i + 1] += noise
    d[i + 2] += noise
  }
  c.putImageData(image, 0, 0)
  return canvas
}
