import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { boardFor, colours, contains, pipeSegment } from '@king/config'
import type { Replay } from '@king/protocol'
import { replayAt } from '../replay'
import { FieldMap } from '../phone/Map'
import { matches } from './Finder'
import { extent } from './usePlan'
import { basinRadius, focusedRadius } from './siteTargets'
import { punchedInsert } from './Expansion'

const map = boardFor({ plotCount: 81 })
const seats = [
  { id: 'a', name: 'Ada', colour: 'sky' as const },
  { id: 'b', name: 'Beau', colour: 'lime' as const },
]

test('the 3D insert has one recessed socket for every site and fits the SVG coordinate system', () => {
  for (const size of [7, 37, 81]) {
    const board = boardFor({ plotCount: size })
    const insert = punchedInsert(board)
    const vertices = insert.getAttribute('position')
    const uv = insert.getAttribute('uv')
    expect(insert.index!.count).toBeGreaterThan(0)
    expect(vertices.count).toBe(board.rim.length + 18 * board.sites.length)
    for (const site of [0, board.sites.length - 1]) {
      const i = board.rim.length + site * 18
      const x = vertices.getX(i),
        z = vertices.getZ(i)
      expect(x + 500).toBeCloseTo(board.sites[site].x)
      expect(z + 500).toBeCloseTo(board.sites[site].y - 5.75)
      expect(uv.getX(i)).toBeCloseTo(x / board.width + 0.5)
      expect(uv.getY(i)).toBeCloseTo(0.5 - z / board.height)
    }
    insert.dispose()
  }
})

test('odd-shaped fields enlarge touch targets without reaching adjacent or spent wells', () => {
  const board = boardFor({ plotCount: 54, terrain: 47 })
  for (const plot of board.plots) {
    const local = board.sites.filter((s) => s.plot === plot.id)
    for (const site of local) {
      const r = focusedRadius(site, local)
      expect(r).toBeGreaterThanOrEqual(basinRadius)
      expect(r).toBeLessThanOrEqual(30)
      for (const other of local) {
        if (
          other !== site &&
          r + focusedRadius(other, local) > Math.hypot(site.x - other.x, site.y - other.y) + 1e-7
        )
          throw Error('Overlapping touch targets')
      }
    }
  }
})

test('map navigation is bounded and all four edge plots stay reachable', () => {
  expect(extent(map, 99999, 0, 0)).toEqual({ x: 500, y: 500, span: map.width + 56 })
  for (const [x, y, index] of [
    [-1e4, -1e4, 0],
    [1e4, -1e4, 8],
    [-1e4, 1e4, 72],
    [1e4, 1e4, 80],
  ]) {
    const corner = extent(map, 0, x, y)
    expect(corner.span).toBe(224)
    expect(contains(map.plots[index].polygon, [corner.x, corner.y])).toBe(true)
  }
})

test('phone previews use the expanded inventory, exclude owned or retired plots and spent sites, and preserve Classic', () => {
  const room = {
    plotCount: 81,
    seats: [{ ...seats[0], plots: [80] }],
    strikes: [{ siteId: '80-02', outcome: 'dry' as const }],
    closed: [79],
    pipes: [],
  }
  const draw = (focus?: number, plotCount = 81) =>
    renderToStaticMarkup(
      createElement(FieldMap, { room: { ...room, plotCount }, target: null, focus, choose: () => {} }),
    )
  const chart = draw()
  expect(chart).toContain('data-testid="plot-81"')
  expect(chart).not.toContain('data-testid="plot-80"')
  expect(chart).not.toContain('data-testid="plot-79"')
  expect(chart).toContain('Filter by ownership')
  const close = draw(80)
  expect(close).toContain('aria-label="Zoom map in"')
  expect(close).toContain('data-testid="site-80-01"')
  expect(close).not.toContain('data-testid="site-80-02"')
  expect(close).not.toContain('data-testid="site-81-01"')
  expect(draw(undefined, 18)).not.toContain('Filter by ownership')
  expect(draw(undefined, 18)).toContain('aria-label="Zoom map in"')
  const plant = renderToStaticMarkup(
    createElement(FieldMap, { room: { ...room, plants: [80] }, target: null }),
  )
  expect(plant).toContain('Refinery on plot 80')
})

test('replay retains size, pipe orientation, and owner filters through a transfer and retirement', () => {
  const frame = { turn: 1, bank: 1000, players: [], event: 'Test' }
  const replay: Replay = {
    plotCount: 81,
    seats,
    history: [
      {
        ...frame,
        board: {
          owners: [
            [81, 'a'],
            [72, 'b'],
          ],
          strikes: [{ siteId: '81-01', outcome: 'deep' }],
          pipes: [{ id: 'p1', from: 81, to: 72 }],
        },
      },
      { ...frame, board: { owners: [[81, 'b']] } },
      { ...frame, board: { owners: [[81, null]], pipes: [] } },
    ],
  }
  const closed = replayAt(replay, 2)
  expect(matches(closed, 81, 'closed')).toBe(true)
  expect(matches(closed, 81, 'vacant')).toBe(false)
  expect(closed.strikes).toHaveLength(0)
  const sale = replayAt(replay, 1)
  expect(sale.strikes[0].siteId).toBe('81-01')
  expect(matches(sale, 81, 'b')).toBe(true)
  const before = replayAt(replay, 0)
  expect(matches(before, 81, 'a')).toBe(true)
  expect(boardFor(before)).toBe(map)
  const [a, b] = pipeSegment(81, 72, 0, before)!
  const chart = renderToStaticMarkup(createElement(FieldMap, { room: before, target: null, navigate: true }))
  expect(chart).toContain('x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"')
  expect(chart).toContain(colours.sky)
})
