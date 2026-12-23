import { expect, test } from 'vitest'
import { contains, edges, plots, sites, radii } from './index'

test('prices and measured socket counts agree without reassignment', () => {
  const counts = [12, 8, 9, 11, 9, 9, 8, 8, 10, 10, 9, 8, 8, 10, 8, 8, 12, 12]
  expect(plots.map((p) => p.price / 1000)).toEqual(counts)
  expect(plots.map((p) => sites.filter((s) => s.plot === p.id).length)).toEqual(counts)
  expect(plots.reduce((total, p) => total + p.price, 0)).toBe(169000)
  for (const s of sites) {
    const inside = plots.filter((p) => contains(p.polygon, [s.x, s.y]))
    expect(inside.map((p) => p.id)).toEqual([s.plot])
  }
})

test('unique IDs, injective disc mapping and <3 survey units of residual error', () => {
  expect(new Set(sites.map((s) => s.id)).size).toBe(169)
  expect(new Set(sites.map((s) => s.ring + ',' + s.slot)).size).toBe(169)
  for (const { x, y, ring, slot } of sites) {
    expect(ring >= 0 && ring < 7 && slot >= 0 && slot < 48).toBe(true)
    const r = radii.first + radii.pitch * ring,
      a = (slot * Math.PI) / 24
    expect(Math.hypot(x - 500 - r * Math.sin(a), y - 500 + r * Math.cos(a))).toBeLessThan(3)
  }
})

test('pipeline anchors cross a shared edge and avoid sockets', () => {
  expect(edges.length).toBeGreaterThan(30)
  for (const { a, b, from, to, anchors } of edges) {
    const dir = Math.atan2(to[1] - from[1], to[0] - from[0])
    const dx = -11 * Math.sin(dir),
      dy = 11 * Math.cos(dir)
    for (const [x, y] of anchors) {
      expect(contains(plots[a - 1].polygon, [x + dx, y + dy])).toBe(true)
      expect(contains(plots[b - 1].polygon, [x - dx, y - dy])).toBe(true)
      expect(sites.every((s) => Math.hypot(s.x - x, s.y - y) >= 20)).toBe(true)
    }
  }
})
