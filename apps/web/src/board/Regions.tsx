import { useSyncExternalStore } from 'react'
import { plots, regionOf, type Point } from '@king/config'
import type { Snapshot } from '@king/protocol'

// One local preference across the board and every property view. Never sent to peers.
let visible = false
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export function useRegions() {
  return useSyncExternalStore(subscribe, () => visible, () => false)
}
export const regionInk = (plot: number) =>
  ['#134d49', '#8c3622', '#3f3677', '#174684', '#6c3810'][regionOf(plot) % 5]

export function RegionsToggle({ count }: { count: number }) {
  const on = useRegions()
  if (count <= plots.length) return null
  return (
    <div className="ko-regions">
      <button type="button" aria-pressed={on} onClick={() => {
        visible = !visible
        listeners.forEach((fn) => fn())
      }}>Region boundaries {on ? 'on' : 'off'}</button>
      {on && <div>{Array.from({ length: regionOf(count) + 1 }, (_, i) => {
        const start = i * plots.length + 1
        return <span key={i} style={{ background: regionInk(start) }}>
          R{i + 1} · {start}–{Math.min(count, start + plots.length - 1)}
        </span>
      })}</div>}
    </div>
  )
}

export function RegionMark({ id, polygon, label }: { id: number; polygon: Point[]; label: Point }) {
  const ink = regionInk(id)
  return (
    <g pointerEvents="none" data-region-mark={id}>
      <polygon points={polygon.map(p => p.join(',')).join(' ')} fill={ink} fillOpacity=".09" stroke={ink} strokeWidth="6" />
      <g transform={`translate(${label[0]} ${label[1] - 42})`}>
        <rect x="-24" y="-14" width="48" height="28" rx="7" fill={ink} stroke="#fff6de" strokeWidth="2" />
        <text y="8" textAnchor="middle" fill="white" fontSize="23" fontWeight="bold">R{regionOf(id)+1}</text>
      </g>
    </g>
  )
}

export function effectLabels(room: Pick<Snapshot,'phase'|'modifiers'|'turn'>) {
  if (room.phase === 'finished') return []
  return (room.modifiers ?? []).flatMap(m => {
    if (m.through < room.turn || m.id === 'technology') return []
    const turns = m.through - room.turn + 1
    const scope = m.region === undefined ? 'Global' : 'R' + (m.region + 1)
    const impact = m.id === 'moratorium' ? 'No drilling' : (m.id === 'crash' ? '−' : '+') + m.value + '%'
    return [scope + ' ' + impact + ' · ' + (turns === 1 ? 'Final turn' : turns + ' turns left')]
  })
}
export function EffectStrip({ room }: { room: Snapshot }) {
  const labels = effectLabels(room)
  if (!labels.length) return null
  return <div className="ko-effects" data-testid="board-effects" tabIndex={0} aria-label="Active effects including this turn">
    {labels.map(label => <span key={label}>{label}</span>)}
  </div>
}
