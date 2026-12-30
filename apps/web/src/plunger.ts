import { bands } from '@king/config'
import type { Strike } from '@king/protocol'

// Fraction of the server-timed reveal when the oil or air burst starts.
export const strikePoint = 0.5

// Visible band heights, sampled by both the 3D rig and the phone gauge.
export function plungerHeight(t: number, outcome: Strike['outcome']) {
  if (t <= 0.33) return 3
  if (t < 0.46) {
    const down = (t - 0.33) / 0.13
    return 3 * (1 - down * down * (3 - 2 * down))
  }
  if (t <= strikePoint) return 0
  const rise = Math.min(1, (t - strikePoint) / 0.095)
  return bands[outcome] * (1 - (1 - rise) ** 3)
}
