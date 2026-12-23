import { colours, normalize, plots, rim, sites, type Point } from '@king/config'
import type { Preview, Snapshot } from '@king/protocol'
import type { KeyboardEvent } from 'react'

const fields = [
  '#d6ca89',
  '#bfce80',
  '#dda373',
  '#e6c57d',
  '#c9c780',
  '#d7cc85',
  '#b3bf78',
  '#e1cf7b',
  '#d2cc7d',
  '#c1c98e',
  '#d3c67c',
  '#acc181',
  '#e0ce8b',
  '#b7c876',
  '#d79667',
  '#e5b980',
  '#d5926b',
  '#d9c381',
]

const outline = (points: Point[]) => points.map((p) => p.join(',')).join(' ')

function bounds(points: Point[], pad: number) {
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1])
  const left = Math.min(...x) - pad,
    top = Math.min(...y) - pad
  return [left, top, Math.max(...x) - left + pad, Math.max(...y) - top + pad].join(' ')
}

// Arrow controls below the SVG offer a second, large target for tightly spaced holes.
function button(label: string, selected: boolean, onClick: () => void) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': selected,
    onClick,
    onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onClick()
      }
    },
  }
}

interface MapProps {
  room: Snapshot
  focus?: number
  target: Preview
  choose?: (p: NonNullable<Preview>) => void
}

export function FieldMap({ room, focus, target, choose }: MapProps) {
  const close = plots.find((p) => p.id === focus)
  const holes = sites.filter((s) => !close || s.plot === close.id)
  const view = close
    ? bounds(
        holes.map((s) => [s.x, s.y]),
        37,
      )
    : bounds(rim, 28)
  const strikes = new Map(room.strikes.map((s) => [s.siteId, s]))
  return (
    <svg className="ph-map" viewBox={view} role="group" aria-label={close ? 'Drill sites' : 'Property map'}>
      <defs>
        <pattern
          id="ph-field"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(18)"
        >
          <path d="M1 0V9" stroke="#fff6cb" strokeWidth="3" opacity=".36" />
        </pattern>
        <pattern
          id="ph-rows"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-56)"
        >
          <path d="M1 0V8" stroke="#756438" strokeWidth="2" opacity=".16" />
        </pattern>
        <clipPath id="ph-clip">
          <polygon points={outline(rim)} />
        </clipPath>
      </defs>
      <g strokeLinejoin="round">
        <polygon points={outline(rim)} fill="#e4d799" stroke="#143d2d" strokeWidth="40" />
        <g clipPath="url(#ph-clip)">
          {plots.map((p) => (
            <polygon key={p.id} points={outline(p.polygon)} fill={fields[p.id - 1]} />
          ))}
          {plots.map((p) => (
            <polygon
              key={p.id}
              points={outline(p.polygon)}
              fill={p.id % 2 ? 'url(#ph-field)' : 'url(#ph-rows)'}
            />
          ))}
          <Landscape />
          {plots.map((p) => {
            const owner = room.seats.find((s) => s.plot === p.id)
            const active = p.id === target?.plot
            const selectable = !close && !owner && choose
            return (
              <polygon
                key={p.id}
                points={outline(p.polygon)}
                stroke="#403822"
                strokeWidth="5"
                fill={
                  close && close.id !== p.id
                    ? '#fff9e8'
                    : active
                      ? '#ffcf47'
                      : owner
                        ? colours[owner.colour]
                        : 'transparent'
                }
                fillOpacity={close && close.id !== p.id ? 0.68 : owner ? 0.24 : 0.86}
                onClick={selectable ? () => choose({ plot: p.id }) : undefined}
              />
            )
          })}
          {plots.map((p) => {
            const owner = room.seats.find((s) => s.plot === p.id)
            const active = p.id === target?.plot
            if (!active && !owner) return null
            return (
              <polygon
                key={p.id}
                points={outline(p.polygon)}
                fill="none"
                pointerEvents="none"
                stroke={owner ? colours[owner.colour] : '#af351c'}
                strokeWidth={close ? 3 : 9}
              />
            )
          })}
        </g>
        {!close && (
          <g pointerEvents="none">
            <rect
              x="390"
              y="390"
              width="220"
              height="220"
              rx="63"
              fill="#184a38"
              stroke="#103525"
              strokeWidth="7"
            />
            <rect
              x="403"
              y="403"
              width="194"
              height="194"
              rx="51"
              fill="none"
              stroke="#d4cf90"
              strokeWidth="3"
            />
            <text x="500" y="487" textAnchor="middle" fill="#fff3cd" fontSize="50" fontFamily="Alfa Slab One">
              KING
              <tspan x="500" dy="59">
                OIL
              </tspan>
            </text>
          </g>
        )}
        {holes.map((s, i) => {
          const strike = strikes.get(s.id)
          const active = target?.siteId === s.id
          const owner = room.seats.find((p) => p.id === strike?.seatId)
          const color = owner ? colours[owner.colour] : '#204132'
          if (!close)
            return (
              <circle
                key={s.id}
                cx={s.x}
                cy={s.y}
                r={active ? 16 : strike ? 10 : 6}
                fill={active ? '#ffec77' : color}
                stroke={strike || active ? '#272a1f' : '#fff5cb'}
                strokeWidth={active ? 6 : 2}
                pointerEvents="none"
              />
            )
          return (
            <g
              key={s.id}
              transform={`translate(${s.x},${s.y})`}
              {...(choose && !strike
                ? button('Site ' + (i + 1), active, () => choose({ plot: s.plot, siteId: s.id }))
                : {})}
            >
              <circle r="18" fill="transparent" data-testid={strike ? undefined : 'site-' + s.id} />
              <g pointerEvents="none">
                {active && <circle r="17" fill="#ffda64" stroke="#913620" strokeWidth="2" />}
                <circle
                  r="13"
                  fill={strike ? color : active ? '#b33a1f' : '#18382d'}
                  stroke={strike ? '#372b1b' : '#fff3ce'}
                  strokeWidth="1.7"
                />
                {strike ? (
                  <path
                    d={
                      strike.outcome === 'dry' ? 'M-5-5L5 5M-5 5L5-5' : 'M0-7Q5 0 5 2A5 5 0 0 1-5 2Q-5 0 0-7Z'
                    }
                    stroke={owner?.colour === 'white' || owner?.colour === 'yellow' ? '#1f372a' : 'white'}
                    strokeLinecap="round"
                    strokeWidth="2.5"
                    fill="none"
                  />
                ) : (
                  <text y="5" fill="#fff9db" textAnchor="middle" fontSize="14" fontWeight="700">
                    {i + 1}
                  </text>
                )}
              </g>
            </g>
          )
        })}
        {!close &&
          plots.map((p) => {
            const owner = room.seats.find((s) => s.plot === p.id)
            const active = p.id === target?.plot
            return (
              <g
                key={p.id}
                transform={`translate(${p.label.join(' ')})`}
                {...(choose && !owner
                  ? button('Plot ' + p.id + ', $' + p.price.toLocaleString('en-US'), active, () =>
                      choose({ plot: p.id }),
                    )
                  : {})}
              >
                <circle
                  r="33"
                  data-testid={owner ? undefined : 'plot-' + p.id}
                  fill={owner ? colours[owner.colour] : active ? '#ad341b' : '#fff6d9'}
                  stroke="#302e20"
                  strokeWidth="3.4"
                />
                <text
                  y="18"
                  pointerEvents="none"
                  fill={
                    owner
                      ? ['red', 'blue'].includes(owner.colour)
                        ? 'white'
                        : '#223b2e'
                      : active
                        ? '#fff5da'
                        : '#21372a'
                  }
                  fontSize="50"
                  fontFamily="Barlow Condensed"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {p.id}
                </text>
              </g>
            )
          })}
      </g>
    </svg>
  )
}

const track = outline(
  [
    [110, 368],
    [290, 334],
    [436, 343],
    [603, 347],
    [706, 362],
    [910, 362],
  ].map(([x, y]) => normalize(x, y)),
)

function Landscape() {
  return (
    <g pointerEvents="none">
      <g fill="#98b9aa" stroke="#bcb375" strokeWidth="8">
        <path transform={`translate(${normalize(190, 257)})`} d="M-56 0Q-34-72 30-41T38 33Q-63 77-56 0Z" />
        <path
          transform={`translate(${normalize(805, 783)})`}
          d="M-68 15Q-64-13-10-42T74 1Q81 61 0 50T-68 15Z"
        />
      </g>
      <polyline points={track} fill="none" stroke="#a46443" strokeWidth="14" />
      <polyline points={track} fill="none" stroke="#f4ce87" strokeWidth="14" strokeDasharray="5 4" />
      <path
        transform={`translate(${normalize(758, 362)})`}
        fill="#b9553f"
        stroke="#86362a"
        strokeWidth="3"
        d="M-12-9h37V8h-37zM30-9h36V8H30zM95-9h36V8H95z"
      />
      {[
        [200, 567],
        [794, 202],
        [598, 821],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${normalize(x, y)})`}>
          <path d="M-26 1l8-11h18l9 11v13h-35z" fill="#fff2c4" stroke="#8e6237" strokeWidth="2" />
          <path d="M-18-10h18l9 11h-18Z" fill="#aa482f" />
          <path d="M-21 14V4h6v10Z" fill="#866039" />
        </g>
      ))}
    </g>
  )
}
