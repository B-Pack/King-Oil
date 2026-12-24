import { expect, it } from 'vitest'
import { sites, drillingOdds } from '@king/config'
import type { Strike } from '@king/protocol'
import * as discs from '../../../King-Oil-Discs.mjs'
import { oilOdds, resolveDrill } from './drilling'

it('reproduces the original on all 292,032 playable outcomes and only converts dry holes for easier modes', () => {
  const hits = { hard: 0, medium: 0, easy: 0 }
  let changed = 0
  for (let i = 0; i < 1728; i++) {
    const settings = [i % 12, Math.floor(i / 12) % 12, Math.floor(i / 144)]
    for (const site of sites) {
      const hard = resolveDrill(site, settings)
      const medium = resolveDrill(site, settings, 'medium')
      const easy = resolveDrill(site, settings, 'easy')
      if (
        hard !== discs.drill(site, settings) ||
        (hard !== 'dry' && medium !== hard) ||
        (medium !== 'dry' && easy !== medium)
      )
        changed++
      hits.hard += Number(hard !== 'dry')
      hits.medium += Number(medium !== 'dry')
      hits.easy += Number(easy !== 'dry')
    }
  }
  expect(changed).toBe(0)
  for (const drilling of ['hard', 'medium', 'easy'] as const) {
    expect(Math.round((hits[drilling] * 1000) / 1728 / sites.length) / 10).toBe(drillingOdds[drilling])
    expect(oilOdds({ strikes: [], closed: [], drilling })).toBe(drillingOdds[drilling])
  }
}, 15000)

it('conditions on public discoveries, keeps capped finds and drops all closed plots', () => {
  const strike: Strike = { siteId: sites[0].id, seatId: 'human', at: 123, cost: 6000, outcome: 'deep' }
  const observed = (s: Strike) => oilOdds({ strikes: [s], closed: [] })
  expect(observed(strike)).toBe(observed({ ...strike, capped: true }))
  expect(observed(strike)).not.toBe(observed({ ...strike, outcome: 'dry' }))
  expect(oilOdds({ strikes: [], closed: Array.from({ length: 18 }, (_, i) => i + 1) })).toBe(0)
})
