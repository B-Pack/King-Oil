import { createHmac, randomInt } from 'node:crypto'
import * as discs from '../../../King-Oil-Discs.mjs'
import type { Site } from '@king/config'
import type { Difficulty } from '@king/protocol'
import { resolveDrill } from './drilling'

// Unseeded Classic rooms retain the original triple on disk. A reproducible
// host seed is scoped to one installation so it cannot reveal a live layout.
export type Settings = number[] | { regions: number[][]; key?: string }
export function seededInt(key: string, stream: string) {
  let counter = 0
  return (upper: number) => {
    const limit = 2 ** 32 - (2 ** 32 % upper)
    for (;;) {
      const value = createHmac('sha256', key)
        .update(stream + ':' + counter++)
        .digest()
        .readUInt32BE()
      if (value < limit) return value % upper
    }
  }
}
export function regionalSettings(count: number, seed?: string, key?: string): Settings {
  const local = seed && key ? createHmac('sha256', key).update(seed).digest('hex') : undefined
  return resizeRegions(count, { regions: [], key: local })
}

// Extend the installation-scoped stream without ever recovering the host's seed.
export function resizeRegions(count: number, previous: Settings): Settings {
  const local = Array.isArray(previous) ? undefined : previous.key
  const existing = Array.isArray(previous) ? [previous] : previous.regions
  if (!local && count <= 18) return existing[0] ?? discs.newSettings()
  const random = local && seededInt(local, 'regions')
  const regions = Array.from({ length: Math.ceil(count / 18) }, (_, i) =>
    random ? [random(12), random(12), random(12)] : (existing[i] ?? discs.newSettings()),
  )
  return { regions, key: local }
}
export function dice(settings: Settings, stream: string) {
  return !Array.isArray(settings) && settings.key
    ? seededInt(settings.key, stream)
    : (upper: number) => randomInt(upper)
}
export function drillFor(settings: Settings, level?: Difficulty) {
  return ({ ring, slot, region = 0 }: Site) => {
    const rotations = Array.isArray(settings) ? settings : settings.regions[region]
    const outcome = resolveDrill({ ring, slot }, rotations, level)
    return { outcome, cost: discs.costs[outcome] }
  }
}
