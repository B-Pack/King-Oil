import { boardFor, owner, pipeSegment } from '@king/config'
import type { Activity, Snapshot } from '@king/protocol'

// Only the public, committed snapshot may drive an effect. An action ending a
// turn can produce two rows, with the bankruptcy before the next turn's bills.
export function latestAction(room: Snapshot) {
  const rows = room.activity
  const last = rows?.at(-1)
  if (!last) return
  const previous = rows?.at(-2)
  return previous?.revision === last.revision && previous.kind === 'bankruptcy' ? previous : last
}

export const deedKinds = new Set(['land', 'lot', 'sale'])
export const focusMs = 2350

export function construction(room: Snapshot) {
  const { hold, pipes } = room
  const pipe = pipes.at(-1)
  if (!pipe || hold?.kind !== 'pipe' || pipe.from !== hold.plot) return
  // Each new line is appended. The ordinal, not the owner's colour or mesh
  // mount time, singles out the newly built bar on a parallel route.
  const index = pipes.filter((p) => p.from === pipe.from && p.to === pipe.to).length - 1
  return {
    key: [pipe.from, pipe.to, index].join('-'),
    at: hold.at,
    segment: pipeSegment(pipe.from, pipe.to, index, room),
  }
}

export function actionFocus(room: Snapshot | null) {
  if (!room?.hold?.plot || room.paused || room.skipping || room.botSpeed === 'fast') return
  const { kind, plot, at } = room.hold
  const seat = owner(room, plot)
  if (!seat?.bot || room.active !== seat.id) return
  const map = boardFor(room)
  if (kind === 'pipe') {
    const segment = construction(room)?.segment
    if (!segment) return
    const [[x, y], [u, v]] = segment
    return { x: (x + u) / 2, y: (y + v) / 2, span: 185, at }
  }
  if (!deedKinds.has(kind) && kind !== 'refinery') return
  const { polygon } = map.plots[plot - 1]
  const xs = polygon.map((p) => p[0]),
    ys = polygon.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    span: Math.max(right - left, bottom - top, 205) * 1.3,
    at,
  }
}

// Group parallel transfers without netting opposite directions or inferring
// money hidden by the server. The order follows the public journal.
export function transfers(entry: Activity) {
  const result: Activity['payments'] = []
  for (const row of entry.payments) {
    const match = result.find((p) => p.from === row.from && p.to === row.to && p.category === row.category)
    if (match) match.amount += row.amount
    else result.push({ ...row })
  }
  return result
}

export function buildFraction(elapsed: number) {
  const t = Math.max(0, Math.min(1, (elapsed - 240) / 980))
  return t * t * (3 - 2 * t)
}
