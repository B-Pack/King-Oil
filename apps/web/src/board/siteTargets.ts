import type { Site } from '@king/config'

// Odd-shaped fields guarantee 40 units between centres and 22 to every edge.
export const basinRadius = 20

// Only the focused plot is shown here. Use up to half of the nearest gap,
// including spent wells, so a tap can never land on two different sites.
export function focusedRadius(site: Site, local: Site[]) {
  let distance = 60
  for (const other of local) {
    if (other !== site) distance = Math.min(distance, Math.hypot(site.x - other.x, site.y - other.y))
  }
  return distance / 2
}
