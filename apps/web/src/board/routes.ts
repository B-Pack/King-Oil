import { boardFor, canPipe, owner } from '@king/config'
import type { Snapshot } from '@king/protocol'

// Display the same physical routes as the controller's pipeline selector.
// Never infer a private balance from a public route highlight.
export function pipeTargets(room: Snapshot | null, focus?: number) {
  const targets = new Set<number>()
  if (
    !room ||
    !focus ||
    !room.active ||
    room.paused ||
    room.hold ||
    room.offer ||
    !['draw', 'declare', 'drill', 'purchase', 'end'].includes(room.phase) ||
    owner(room, focus)?.id !== room.active
  )
    return targets
  const map = boardFor(room)
  if (map.expanded)
    for (const { a, b } of map.edges) {
      if (a !== focus && b !== focus) continue
      const destination = a === focus ? b : a
      if (canPipe(room, focus, destination)) targets.add(destination)
    }
  return targets
}
