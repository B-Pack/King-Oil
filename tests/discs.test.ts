import { expect, test } from 'vitest'
import { audit, drill, newSettings, version } from '../King-Oil-Discs.mjs'
import { mapRevision, sites } from '../packages/config/src/index'

// Deliberately server-side. Pin the supplied approximation and surveyed board
// independently so that changing either one needs an explicit save-version review.
test('proposal-1 reproduces the supplied full-grid distribution', () => {
  expect(version).toBe('proposal-1')
  const result = audit(Array.from({ length: 336 }, (_, i) => ({ ring: Math.floor(i / 48), slot: i % 48 })))
  expect(result.total).toBe(580608)
  expect(result.distinctMaps).toBe(1728)
  expect(result.meanCost).toBeCloseTo(5208.33, 2)
  expect(result.percent).toMatchObject({
    shallow: 12.5,
    medium: expect.closeTo(14.58, 2),
    deep: expect.closeTo(18.23, 2),
    dry: expect.closeTo(54.69, 2),
  })
})

test('survey-1 has 1,728 distinct maps on physical sites', () => {
  expect(mapRevision).toBe('survey-1')
  const result = audit(sites)
  expect(result.total).toBe(292032)
  expect(result.distinctMaps).toBe(1728)
  expect(result.dryRange).toEqual([77, 105])
  expect(result.meanCost).toBeCloseTo(5196.58, 2)
})

test('only valid settings and indices can be drilled', () => {
  const settings = newSettings()
  expect(drill(sites[0], settings)).toBe(drill(sites[0], settings))
  for (const [ring, slot] of [
    [7, 0],
    [-1, 1],
    [0, 48],
    [1, 0.5],
  ]) {
    expect(() => drill({ ring, slot }, settings)).toThrow()
  }
  expect(() => drill(sites[0], [1, 0, 12])).toThrow()
  expect(() => drill(sites[0], [0, 0])).toThrow()
  expect(() => audit([sites[0], sites[0]])).toThrow()
})
