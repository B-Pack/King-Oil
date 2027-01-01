import { focusedRadius } from '../board/siteTargets'
import { Refinery } from '../board/Refinery'
import { ViewScope } from '../board/viewMemory'
import { Minus, Plus, LocateFixed } from 'lucide-react'
import { EffectStrip, RegionMark, useRegions } from '../board/Regions'
import { Highlands } from '../board/Highlands'
import {
  regionalTint,
  suspended,
  colours,
  normalize,
  owner,
  pipeSegment,
  boardFor,
  type Point,
} from '@king/config'
import type { BoardChange, Preview, Seat, Snapshot } from '@king/protocol'
import { useContext, useId, type KeyboardEvent } from 'react'
import { marks, inkOn } from '../PlayerKey'
import { Finder, matches, useSearch } from '../board/Finder'
import { usePlan } from '../board/usePlan'
import { pipeTargets } from '../board/routes'
import { isProducing } from './shared'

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
  return [left, top, Math.max(...x) - left + pad, Math.max(...y) - top + pad]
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
  room: Pick<Snapshot, 'modifiers' | 'plants' | 'pipes' | 'closed' | 'plotCount'> & {
    seats: (Pick<Seat, 'id' | 'colour' | 'plots'> & Partial<Pick<Seat, 'name'>>)[]
    strikes: NonNullable<BoardChange['strikes']>
  }
  navigate?: boolean
  focus?: number
  target: Preview
  route?: { from: number; to: number }
  highlight?: string[]
  inspect?: (plot: number) => void
  choose?: (p: NonNullable<Preview>) => void
}

function live(room: MapProps['room']): room is Snapshot {
  return 'phase' in room
}

export function FieldMap({ room, focus, target, choose, inspect, route, highlight, navigate }: MapProps) {
  const showRegions = useRegions()
  const uid = useId()
  const [search, change] = useSearch(room)
  const map = boardFor(room)
  const { plots, sites, expanded, rim } = map
  const finder = expanded && !focus && !!(choose || inspect || navigate)
  const zoom = finder && plots.find((p) => p.id === search.plot && matches(room, p.id, search.filter))
  const destinations = pipeTargets(live(room) ? room : null, route?.from ?? (zoom ? zoom.id : undefined))
  const routeArea =
    route && expanded
      ? plots.filter((p) => p.id === route.from || p.id === route.to).flatMap((p) => p.polygon)
      : []
  const event = !finder && expanded && target && plots[target.plot - 1]
  const close = plots.find((p) => p.id === focus)
  const holes = sites.filter((s) => !close || s.plot === close.id)
  const view = close
    ? bounds(
        holes.map((s) => [s.x, s.y]),
        37,
      )
    : routeArea.length
      ? bounds(routeArea, 75)
      : event
        ? bounds(event.polygon, 105)
        : bounds(rim, 28)
  const scope = useContext(ViewScope)
  const compact = !!close || (!expanded && !!(choose || inspect || navigate))
  const memory = scope && (compact || finder) ? scope + ':map:' + (focus ?? 'all') : ''
  const [x, y, w, h] = view
  const home = compact ? { x: x + w / 2, y: y + h / 2, span: Math.max(w, h) } : undefined
  const plan = usePlan(map, search, undefined, memory, home)
  const strikes = new Map(room.strikes.map((s) => [s.siteId, s]))
  return (
    <>
      {holes.some(
        (s) => suspended(room, s.region) && !strikes.has(s.id) && !room.closed.includes(s.plot),
      ) && (
        <small>
          ⊘ Drilling suspended · If all your unused sites are blocked, skip drilling without a fine.
        </small>
      )}
      {finder && live(room) && <EffectStrip room={room} />}
      {finder && <Finder room={room} search={search} change={change} plan={plan} />}
      {compact && (
        <div className="plot-finder plot-compact">
          <button
            type="button"
            aria-label="Zoom map out"
            disabled={plan.full}
            onClick={() => plan.zoom('out')}
          >
            <Minus size={18} />
          </button>
          <button
            type="button"
            aria-label="Zoom map in"
            disabled={plan.closest}
            onClick={() => plan.zoom('in')}
          >
            <Plus size={18} />
          </button>
          <button type="button" aria-label="Reset map zoom" disabled={plan.full} onClick={plan.reset}>
            <LocateFixed size={18} />
          </button>
        </div>
      )}
      <svg
        className="ph-map"
        {...(finder || compact ? plan.gestures : { viewBox: view.join(' ') })}
        role="group"
        aria-label={close ? 'Drill sites' : 'Property map'}
      >
        <defs>
          <pattern
            id={uid + '-field'}
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(18)"
          >
            <path d="M1 0V9" stroke="#fff6cb" strokeWidth="3" opacity=".36" />
          </pattern>
          <pattern
            id={uid + '-rows'}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-56)"
          >
            <path d="M1 0V8" stroke="#756438" strokeWidth="2" opacity=".16" />
          </pattern>
          <clipPath id={uid + '-clip'}>
            <polygon points={outline(rim)} />
          </clipPath>
        </defs>
        <g strokeLinejoin="round">
          <polygon
            points={outline(rim)}
            fill={map.highlands ? '#145334' : '#e4d799'}
            stroke="#143d2d"
            strokeWidth="40"
          />
          <g clipPath={`url(#${uid}-clip)`}>
            {map.highlands && <Highlands map={map} />}
            {plots.map((p) => (
              <polygon key={p.id} points={outline(p.polygon)} fill={fields[(p.id - 1) % fields.length]} />
            ))}
            {plots.map((p) => (
              <polygon
                key={p.id}
                points={outline(p.polygon)}
                fill={p.id % 2 ? `url(#${uid}-field)` : `url(#${uid}-rows)`}
              />
            ))}
            {!expanded && <Landscape />}
            {plots.map((p) => {
              const holder = owner(room, p.id)
              const closed = room.closed.includes(p.id)
              const active = p.id === target?.plot || p.id === route?.from || p.id === route?.to
              const selectable = !close && !holder && !closed && choose
              const muted = finder && !matches(room, p.id, search.filter)
              return (
                <polygon
                  key={p.id}
                  points={outline(p.polygon)}
                  stroke={selectable && expanded ? '#336142' : '#403822'}
                  strokeWidth={selectable && expanded ? 7 : 5}
                  fill={
                    close && close.id !== p.id
                      ? '#fff9e8'
                      : closed
                        ? '#423a2d'
                        : active
                          ? '#ffcf47'
                          : holder
                            ? colours[holder.colour]
                            : 'transparent'
                  }
                  fillOpacity={close && close.id !== p.id ? 0.68 : active ? 0.74 : holder ? 0.24 : 0.86}
                  onClick={
                    muted
                      ? undefined
                      : inspect && !close
                        ? () => inspect(p.id)
                        : selectable
                          ? () => choose({ plot: p.id })
                          : undefined
                  }
                />
              )
            })}
            {plots.map((p) => {
              const holder = owner(room, p.id)
              const closed = room.closed.includes(p.id)
              const active = p.id === target?.plot || p.id === route?.from || p.id === route?.to
              if (!active && !holder && !closed) return null
              return (
                <polygon
                  key={p.id}
                  points={outline(p.polygon)}
                  fill="none"
                  pointerEvents="none"
                  className="ko-ownership"
                  stroke={active ? '#af351c' : holder ? colours[holder.colour] : '#534e47'}
                  strokeWidth={close ? 3 : 9}
                />
              )
            })}
          </g>
          {!close && !expanded && (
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
              <text
                x="500"
                y="487"
                textAnchor="middle"
                fill="#fff3cd"
                fontSize="50"
                fontFamily="Alfa Slab One"
              >
                KING
                <tspan x="500" dy="59">
                  OIL
                </tspan>
              </text>
            </g>
          )}
          {expanded && !close && showRegions && plots.map((p) => <RegionMark key={p.id} {...p} />)}
          {room.modifiers?.length
            ? plots.map((p) => {
                const tint = regionalTint(room, p.id)
                return (
                  tint &&
                  !room.closed.includes(p.id) &&
                  (!close || p.id === close.id) && (
                    <polygon
                      key={p.id}
                      data-region-plot={p.id}
                      points={outline(p.polygon)}
                      fill={tint}
                      pointerEvents="none"
                    />
                  )
                )
              })
            : null}
          {holes.map((s, i) => {
            const strike = strikes.get(s.id)
            if (!strike && suspended(room, s.region) && !room.closed.includes(s.plot))
              return (
                <g
                  key={s.id}
                  data-testid={'suspended-' + s.id}
                  transform={`translate(${s.x},${s.y}) scale(${close ? 1 : 0.68})`}
                  pointerEvents="none"
                >
                  <title>
                    Site {s.id} · Drilling suspended in region {(s.region ?? 0) + 1}
                  </title>
                  <circle r="12" fill="#923519" stroke="#fff0cc" strokeWidth="2" />
                  <path d="M-7 7L7 -7" stroke="#fff0cc" strokeWidth="3" />
                </g>
              )
            const reviewing = finder && search.move && search.siteId === s.id
            const active = reviewing || target?.siteId === s.id || !!highlight?.includes(s.id)
            const holder = strike && owner(room, s.plot)
            const color = holder ? colours[holder.colour] : '#204132'
            if (!close)
              return (
                <g key={s.id} transform={`translate(${s.x},${s.y})`} pointerEvents="none">
                  {reviewing && (
                    <circle data-review-well={s.id} r="22" fill="none" stroke="#b53c1c" strokeWidth="3" />
                  )}
                  <circle
                    className="ko-site"
                    r={active ? 16 : strike ? 10 : 6}
                    fill={active ? '#ffec77' : color}
                    stroke={strike || active ? '#272a1f' : '#fff5cb'}
                    strokeWidth={active ? 6 : 2}
                  />
                  {strike && !isProducing(strike) && (
                    <path
                      d="M-6-6L6 6M6-6L-6 6"
                      stroke={holder ? inkOn(holder.colour) : 'white'}
                      strokeWidth="4"
                    />
                  )}
                </g>
              )
            return (
              <g
                key={s.id}
                transform={`translate(${s.x},${s.y})`}
                {...(choose && !strike
                  ? button('Site ' + (i + 1), active, () => choose({ plot: s.plot, siteId: s.id }))
                  : {})}
              >
                <circle
                  r={map.highlands ? focusedRadius(s, holes) : 18}
                  fill="transparent"
                  data-testid={strike || !choose ? undefined : 'site-' + s.id}
                />
                <g pointerEvents="none" transform={map.highlands ? 'scale(1.16)' : undefined}>
                  {active && <circle r="17" fill="#ffda64" stroke="#913620" strokeWidth="2" />}
                  <circle
                    className="ko-site"
                    r="13"
                    fill={strike ? color : active ? '#b33a1f' : '#18382d'}
                    stroke={strike ? '#372b1b' : '#fff3ce'}
                    strokeWidth="1.7"
                  />
                  {strike ? (
                    <path
                      d={!isProducing(strike) ? 'M-5-5L5 5M-5 5L5-5' : 'M0-7Q5 0 5 2A5 5 0 0 1-5 2Q-5 0 0-7Z'}
                      stroke={holder ? inkOn(holder.colour) : 'white'}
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
          {!close && <Pipes room={room} route={route} />}
          {!close &&
            plots.map((p) => {
              const holder = owner(room, p.id)
              const closed = room.closed.includes(p.id)
              const active = p.id === target?.plot || p.id === route?.from || p.id === route?.to
              const muted = finder && !matches(room, p.id, search.filter)
              return (
                <g
                  key={p.id}
                  transform={`translate(${p.label.join(' ')}) scale(${expanded ? 0.76 : 1})`}
                  {...(muted
                    ? {}
                    : inspect
                      ? button('Inspect plot ' + p.id, active, () => inspect(p.id))
                      : choose && !holder && !closed
                        ? button('Plot ' + p.id + ', $' + p.price.toLocaleString('en-US'), active, () =>
                            choose({ plot: p.id }),
                          )
                        : {})}
                >
                  <circle
                    r="33"
                    data-testid={
                      muted
                        ? undefined
                        : inspect
                          ? 'inspect-plot-' + p.id
                          : holder || closed || !choose
                            ? undefined
                            : 'plot-' + p.id
                    }
                    fill={
                      closed ? '#635948' : holder ? colours[holder.colour] : active ? '#ad341b' : '#fff6d9'
                    }
                    stroke="#302e20"
                    strokeWidth="3.4"
                  />
                  <text
                    y="18"
                    pointerEvents="none"
                    fill={closed ? '#fff8db' : holder ? inkOn(holder.colour) : active ? '#fff5da' : '#21372a'}
                    fontSize={expanded && plan.full ? '61' : '50'}
                    fontFamily="Barlow Condensed"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {closed ? '×' : p.id}
                  </text>
                  {room.plants?.includes(p.id) && (
                    <g transform={expanded ? 'translate(67 -58)' : 'translate(-49 -36) scale(.82)'}>
                      <Refinery plot={p.id} />
                    </g>
                  )}
                  {expanded && holder && !closed && (
                    <g transform="translate(65 0)" pointerEvents="none">
                      <circle r={23} fill="#fff4d6" stroke="#302e20" strokeWidth="3" />
                      <text textAnchor="middle" y="12" fontSize="32" fill="#21372a">
                        {marks[holder.colour]}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
          {finder &&
            search.filter !== 'all' &&
            plots
              .filter((p) => !matches(room, p.id, search.filter))
              .map((p) => (
                <polygon
                  key={p.id}
                  points={outline(p.polygon)}
                  fill="#faf1d4"
                  opacity=".78"
                  pointerEvents="none"
                />
              ))}
          {[...destinations].map((id) => (
            <polygon
              key={id}
              points={outline(plots[id - 1].polygon)}
              fill="none"
              stroke="#146c6c"
              strokeWidth={6}
              strokeDasharray="14 7"
              pointerEvents="none"
            />
          ))}
          {zoom && (
            <polygon
              points={outline(zoom.polygon)}
              fill="none"
              stroke="#932915"
              strokeWidth="5"
              pointerEvents="none"
            />
          )}
        </g>
      </svg>
    </>
  )
}

function Pipes({ room, route }: Pick<MapProps, 'room' | 'route'>) {
  const seen = new Map<string, number>()
  return (
    <g pointerEvents="none">
      {room.pipes.map((pipe) => {
        const key = pipe.from + '-' + pipe.to
        const index = seen.get(key) ?? 0
        seen.set(key, index + 1)
        const segment = pipeSegment(pipe.from, pipe.to, index, room)
        const source = owner(room, pipe.from)
        if (!segment || !source) return null
        const [[x1, y1], [x2, y2]] = segment
        const idle = source.id === owner(room, pipe.to)?.id
        return (
          <g key={pipe.id} className="ph-pipe" opacity={idle ? 0.3 : 1}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#28271f" strokeWidth="12" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={colours[source.colour]} strokeWidth="7" />
          </g>
        )
      })}
      {route &&
        (() => {
          const segment = pipeSegment(route.from, route.to, 0, room)
          if (!segment) return null
          const [[x1, y1], [x2, y2]] = segment
          const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
          return (
            <g transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${angle})`}>
              <path d="M-31 0H31M13 -16L31 0L13 16" stroke="#fff3cb" strokeWidth="19" fill="none" />
              <path d="M-31 0H31M13 -16L31 0L13 16" stroke="#932915" strokeWidth="10" fill="none" />
            </g>
          )
        })()}
    </g>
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
