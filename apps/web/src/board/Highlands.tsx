import { memo } from 'react'
import type { BoardMap } from '@king/config'
// Two-tone ridge silhouettes on the lightweight mobile map and WebGL fallback.
export const Highlands = memo(function Highlands({ map }: { map: BoardMap }) {
  const { width, height } = map
  return (
    <g pointerEvents="none" aria-hidden>
      {Array.from({ length: 4 }, (_, side) => {
        const span = side % 2 ? height : width
        const depth = side % 2 ? width : height
        const peaks = Math.ceil(span / 100)
        const step = span / peaks
        return (
          <g
            key={side}
            transform={`translate(500 500) rotate(${90 * side}) translate(${-span / 2} ${-depth / 2})`}
          >
            {Array.from({ length: peaks }, (_, i) => {
              const peak = 40 + 29 * Math.sin(7 * i + side) ** 2
              return (
                <g key={i} transform={`translate(${i * step} 0)`}>
                  <path d={`M0 0 H${step} L${step * 0.44} ${peak} Z`} fill="#267242" />
                  <path d={`M0 0 L${step * 0.44} ${peak} L${step * 0.31} 7 Z`} fill="#63994e" />
                </g>
              )
            })}
          </g>
        )
      })}
    </g>
  )
})
