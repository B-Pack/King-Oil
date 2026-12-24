import * as discs from '../../../King-Oil-Discs.mjs'
import { sites, type Site } from '@king/config'
import type { Difficulty, Outcome, Snapshot } from '@king/protocol'

// Keep the reference discs intact. On easier boards a fixed set of stops
// closes extra openings in the bottom layer, converting dry holes to deep oil.
// Space them among the 36 gaps and vary the origin from ring to ring.
const bonus = discs.masks[2].map((mask: string, ring: number) => {
  const gaps = [...mask].flatMap((v, i) => (v === '1' ? [i] : []))
  const offset = (5 * ring + 2) % gaps.length
  return Array.from({ length: 8 }, (_, i) => gaps[(offset + 9 * (i % 4) + (i >= 4 ? 4 : 0)) % gaps.length])
})

export function resolveDrill(
  site: Pick<Site, 'slot' | 'ring'>,
  settings: number[],
  difficulty: Difficulty = 'hard',
): Outcome {
  const outcome = discs.drill(site, settings) as Outcome
  if (outcome !== 'dry' || difficulty === 'hard') return outcome
  const slot = (site.slot + 48 - 4 * settings[2]) % 48
  const rank = bonus[site.ring].indexOf(slot)
  return rank >= 0 && rank < (difficulty === 'easy' ? 8 : 4) ? 'deep' : 'dry'
}

// Uniform prior over possible rotations. Condition on the publicly observed
// successes and dry holes, never on this room's actual settings. The result
// is the chance at a uniformly selected remaining socket across the board.
type Position = Pick<Snapshot, 'drilling' | 'strikes' | 'closed'>
const tables = new Map<Difficulty, Uint8Array[]>()
const cache = new Map<string, number>()
function maps(level: Difficulty) {
  const known = tables.get(level)
  if (known) return known
  const all = Array.from({ length: 1728 }, (_, i) => {
    const settings = [i % 12, Math.floor(i / 12) % 12, Math.floor(i / 144)]
    return Uint8Array.from(sites, (site) => Number(resolveDrill(site, settings, level) !== 'dry'))
  })
  tables.set(level, all)
  return all
}

export function oilOdds({ drilling = 'hard', strikes, closed }: Position) {
  const revealed = new Map(strikes.map((s) => [s.siteId, Number(s.outcome !== 'dry')]))
  const key =
    drilling +
    ':' +
    closed.join(',') +
    ':' +
    strikes.map((s) => s.siteId + Number(s.outcome !== 'dry')).join(',')
  const known = cache.get(key)
  if (known !== undefined) return known
  const available: number[] = []
  const seen: [number, number][] = []
  sites.forEach((s, i) => {
    const got = revealed.get(s.id)
    if (got !== undefined) seen.push([i, got])
    else if (!closed.includes(s.plot)) available.push(i)
  })
  if (!available.length) return 0
  let hits = 0,
    count = 0
  for (const table of maps(drilling)) {
    if (!seen.every(([index, value]) => table[index] === value)) continue
    count++
    for (const index of available) hits += table[index]
  }
  if (!count) return undefined // Inconsistent legacy or synthetic test data.
  const odds = Math.round((1000 * hits) / (count * available.length)) / 10
  if (cache.size >= 512) cache.delete(cache.keys().next().value!)
  cache.set(key, odds)
  return odds
}
