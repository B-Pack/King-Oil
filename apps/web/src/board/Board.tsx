import { basinRadius } from './siteTargets'
import { Refinery } from './Refinery'
import { RegionMark, EffectStrip, useRegions } from './Regions'
import { Highlands } from './Highlands'
import { useMemo, useState, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { regionalTint, suspended, boardFor, owner, colours } from '@king/config'
import { Finder, overview, matches, useSearch, type Search } from './Finder'
import { Expansion, FieldGuide } from './Expansion'
import { inkOn, marks } from '../PlayerKey'
import { usePlan } from './usePlan'
import { pipeTargets } from './routes'
import type { BoardProps } from '../contract'
import { Camera, fov } from './Camera'
import { Pieces, Highlight } from './Pieces'
import { eventTarget, layout } from './layout'
import { Beacon } from './FieldStamp'
import { CashMotion, RoutePlan } from './CashMotion'
import { Rig } from './Rig'
import { DiscWindow, Tabletop } from './Tabletop'

function Plan({
  review,
  viewScope,
  room,
  onSelect,
  target,
  reduced,
  search,
  view,
}: BoardProps & { search: Search }) {
  const showRegions = useRegions()
  const map = boardFor(room)
  const { plots, sites, height, width, expanded } = map
  const { gestures } = usePlan(map, search, view, viewScope ? viewScope + ':plan' : '')
  const { sheds, pieces, bars } = room ? layout(room) : { sheds: [], pieces: [], bars: [] }
  const marked = new Map(pieces.map((s) => [s.id, s]))
  const selected = review ? review.target : (target ?? eventTarget(room))
  const destinations = pipeTargets(room, review ? undefined : selected?.plot)
  function pick(plot: number, siteId?: string) {
    if (!room || matches(room, plot, search.filter)) onSelect(siteId ? { plot, siteId } : { plot })
  }
  return (
    <svg {...gestures} width="100%" height="100%" aria-label="Top-down board, WebGL unavailable">
      <rect
        x={expanded ? 480 - width / 2 : 20}
        y={expanded ? 480 - height / 2 : 20}
        width={expanded ? width + 40 : 960}
        height={expanded ? height + 40 : 960}
        fill="#14513a"
        rx={expanded ? 22 : 64}
      />
      {map.highlands && <Highlands map={map} />}
      {plots.map(({ id, label, polygon }) => {
        const closed = room?.closed.includes(id)
        const tint = room && !closed && regionalTint(room, id)
        const holder = room && expanded && owner(room, id)
        return (
          <g
            key={id}
            opacity={
              (room && !matches(room, id, search.filter)) ||
              (review?.plots.length && !review.plots.includes(id))
                ? 0.45
                : 1
            }
            onClick={() => pick(id)}
          >
            <polygon
              fill={
                closed
                  ? '#8a846a'
                  : selected?.plot === id
                    ? '#ffd245'
                    : holder
                      ? colours[holder.colour]
                      : '#c2c773'
              }
              stroke="#493f2b"
              strokeWidth="6"
              points={polygon.map((p) => p.join(',')).join(' ')}
            />
            {review?.plots.includes(id) && (
              <polygon
                fill="#ffcf4126"
                stroke="#ffce37"
                strokeWidth="8"
                strokeDasharray="18 6"
                points={polygon.map((p) => p.join(',')).join(' ')}
                pointerEvents="none"
              />
            )}
            {tint && (
              <polygon points={polygon.map((p) => p.join(',')).join(' ')} fill={tint} pointerEvents="none" />
            )}
            {expanded && showRegions && <RegionMark {...{ id, polygon, label }} />}
            {destinations.has(id) && (
              <polygon
                points={polygon.map((p) => p.join(',')).join(' ')}
                stroke="#80f8ec"
                strokeDasharray="12 6"
                strokeWidth={5}
                fill="none"
              />
            )}
            <text
              fill={holder && selected?.plot !== id ? inkOn(holder.colour) : '#26190e'}
              x={label[0]}
              y={label[1] + 8}
              fontSize={expanded ? 34 : 24}
              fontWeight="bold"
              textAnchor="middle"
            >
              {id}
            </text>
            {holder && (
              <text
                x={label[0] + 46}
                y={label[1] + 8}
                fontSize="30"
                fill={selected?.plot === id ? '#26190e' : inkOn(holder.colour)}
              >
                {marks[holder.colour]}
              </text>
            )}
            {room?.plants?.includes(id) && (
              <g transform={`translate(${label[0] + 48} ${label[1] - 36}) scale(.8)`}>
                <Refinery plot={id} />
              </g>
            )}
            {closed && (
              <text
                x={label[0]}
                y={label[1] + 26}
                fontSize="16"
                fontWeight="bold"
                textAnchor="middle"
                fill="#fff3cb"
              >
                CLOSED
              </text>
            )}
          </g>
        )
      })}
      {sheds.map(({ x, y, colour, plot }) => (
        <path
          key={plot}
          transform={`translate(${x} ${y})`}
          d="M-15 10 L-15 -4 0 -15 15 -4 15 10Z"
          stroke="#271e16"
          fill={colour}
          strokeWidth="3"
          onClick={() => pick(plot)}
        />
      ))}
      {sites.map(({ id, plot, x, y, region }) => {
        if (room?.closed.includes(plot)) return null
        const piece = marked.get(id)
        if (room && !piece && suspended(room, region))
          return (
            <g key={id} transform={`translate(${x} ${y})`} onClick={() => pick(plot)}>
              <title>Drilling suspended</title>
              <circle r="9" fill="#923519" stroke="#fff0cc" strokeWidth="2" />
              <path d="M-5 5L5 -5" stroke="#fff0cc" strokeWidth="3" />
            </g>
          )
        const fire = room?.hold?.kind === 'fire' && room.hold.sites?.includes(id)
        return (
          <g key={id} transform={`translate(${x} ${y})`} onClick={() => pick(plot, id)}>
            {map.highlands && <circle r={basinRadius} fill="transparent" />}
            {piece && !piece.capped ? (
              <path d="M-10 7 L-4 -20 4 -20 10 7Z" fill={piece.colour} stroke="#271e16" strokeWidth="3" />
            ) : (
              <circle
                r={piece ? 10 : 6}
                fill={piece?.colour ?? '#2b241b'}
                stroke="#271e16"
                strokeWidth={piece ? 3 : 1}
              />
            )}
            {(selected?.siteId === id || fire) && (
              <circle r="15" fill="none" stroke={fire ? '#b02d18' : '#fff'} strokeWidth="5" />
            )}
          </g>
        )
      })}
      {bars.map(({ key, from, to, a, b, colour, idle }) => (
        <g
          key={key}
          onClick={() => pick(from)}
          opacity={idle ? 0.3 : 1}
          style={{ transition: reduced ? 'none' : 'opacity 450ms' }}
        >
          <title>
            {from} → {to}
            {idle ? ' · Idle · same owner · $0' : ''}
          </title>
          <path d={`M${a} L${b}`} stroke="#26190e" strokeWidth="8" strokeLinecap="round" />
          <path d={`M${a} L${b}`} stroke={colour} strokeWidth="6" />
          <circle cx={b[0]} cy={b[1]} fill={colour} r="4" stroke="#26190e" />
        </g>
      ))}
      {review?.route && room && <RoutePlan room={room} route={review.route} reduced={reduced} />}
      {!expanded && (
        <>
          <text textAnchor="middle" fill="#fff8e6" fontSize="28" x="500" y="500">
            KING OIL
          </text>
          <text textAnchor="middle" fill="#fff8e6" fontSize="18" x="500" y="61">
            2D view · WebGL unavailable
          </text>
        </>
      )}
    </svg>
  )
}

export default function Board(props: BoardProps) {
  const [fallback, setFallback] = useState(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !gl
  })
  const map = boardFor(props.room)
  const { sites, expanded } = map
  const [liveSearch, change] = useSearch(props.room)
  useEffect(() => {
    if (props.view.mode === 'reset' || props.view.mode === 'overhead') change(overview)
  }, [props.view.key, map])
  const compact = !!props.compact || props.quality === 'low'
  const reviewing = !!props.review
  const focus = props.review?.target
  const route = props.review?.route
  const search = useMemo(
    () =>
      reviewing
        ? {
            filter: 'all',
            plot: route?.from ?? focus?.plot,
            siteId: route ? undefined : focus?.siteId,
            route,
          }
        : liveSearch,
    [reviewing, focus, liveSearch, route],
  )
  const [placed, setPlaced] = useState<{ at: number; landed: number }>()
  const drill = props.reduced ? null : props.animation
  const site = drill && sites.find((s) => s.id === drill.siteId)
  const latest = props.room?.strikes.at(-1)
  const landing =
    latest &&
    latest.at === placed?.at &&
    !props.reduced &&
    !reviewing &&
    !props.room?.skipping &&
    !props.room?.paused &&
    props.now() < placed.landed + 1700
      ? sites.find((s) => s.id === latest.siteId)
      : undefined
  const lobby = !expanded && props.room?.phase === 'lobby' ? props.room.code : null
  const started = useMemo(() => (lobby ? performance.now() : 0), [lobby])
  const target = props.review
    ? props.review.target
    : site
      ? { plot: site.plot, siteId: site.id }
      : search.move && search.plot
        ? { plot: search.plot, siteId: search.siteId }
        : (props.target ?? eventTarget(props.room) ?? (search.plot ? { plot: search.plot } : null))
  return (
    <>
      {!reviewing && expanded && props.room && (
        <Finder floating room={props.room} search={search} change={change} />
      )}
      {props.room && (
        <div className="ko-effect-float">
          <EffectStrip room={props.room} />
        </div>
      )}
      {fallback ? (
        <Plan {...props} target={target} search={search} />
      ) : (
        <Canvas
          flat
          frameloop="demand"
          shadows={props.quality === 'high'}
          camera={{ fov, position: [0, 2600, 1400], near: 2, far: 30000 }}
          dpr={props.quality === 'high' ? [1, props.compact && expanded ? 1.5 : 2] : 1}
          gl={{ alpha: true, antialias: true }}
          onCreated={({ gl }) =>
            gl.domElement.addEventListener('webglcontextlost', () => setFallback(true), { once: true })
          }
          aria-label="Interactive 3D oil field. Drag to orbit, scroll to zoom, double tap to focus."
        >
          {expanded ? (
            <Expansion map={map} compact={compact} />
          ) : (
            <>
              <Tabletop />
              <DiscWindow started={started} reduced={props.reduced || !lobby} />
            </>
          )}
          {props.room &&
            (expanded || reviewing || props.room.modifiers?.some((m) => m.region !== undefined)) && (
              <FieldGuide
                compact={compact}
                room={props.room}
                search={search}
                focus={target?.plot}
                changes={props.review?.plots}
              />
            )}
          {props.room && (
            <Pieces
              room={props.room}
              reduced={props.reduced || reviewing || !!props.room.skipping || props.room.paused}
              now={props.now}
              hidden={drill?.at === placed?.at ? null : drill}
            />
          )}
          {props.room && (route || !reviewing) && (
            <CashMotion room={props.room} route={route} reduced={props.reduced} now={props.now} />
          )}
          <Highlight map={map} target={target} />
          {landing && placed && <Beacon x={landing.x} y={landing.y} now={props.now} at={placed.landed} />}
          {site && drill && (
            <Rig
              key={drill.at}
              site={site}
              strike={drill}
              now={props.now}
              duration={props.duration}
              onReplace={() => setPlaced({ at: drill.at, landed: drill.at + props.duration * 0.81 })}
            />
          )}
          <Camera {...props} started={started} search={search} />
        </Canvas>
      )}
    </>
  )
}
