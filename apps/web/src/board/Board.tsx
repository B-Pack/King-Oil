import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { plots, sites } from '@king/config'
import type { BoardProps } from '../contract'
import { Camera, fov } from './Camera'
import { Pieces, Highlight } from './Pieces'
import { eventTarget, layout } from './layout'
import { Rig } from './Rig'
import { DiscWindow, Tabletop } from './Tabletop'

function Plan({ room, onSelect, target, reduced }: BoardProps) {
  const { sheds, pieces, bars } = room ? layout(room) : { sheds: [], pieces: [], bars: [] }
  const selected = target ?? eventTarget(room)
  return (
    <svg viewBox="0 0 1000 1000" width="100%" height="100%" aria-label="Top-down board, WebGL unavailable">
      <rect x="20" y="20" width="960" height="960" fill="#14513a" rx="64" />
      {plots.map(({ id, label, polygon }) => {
        const closed = room?.closed.includes(id)
        return (
          <g key={id} onClick={() => onSelect({ plot: id })}>
            <polygon
              fill={closed ? '#8a846a' : selected?.plot === id ? '#ffd245' : '#c2c773'}
              stroke="#493f2b"
              strokeWidth="6"
              points={polygon.map((p) => p.join(',')).join(' ')}
            />
            <text x={label[0]} y={label[1] + 8} fontSize="24" fontWeight="bold" textAnchor="middle">
              {id}
            </text>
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
          onClick={() => onSelect({ plot })}
        />
      ))}
      {sites.map(({ id, plot, x, y }) => {
        if (room?.closed.includes(plot)) return null
        const piece = pieces.find((s) => s.id === id)
        const fire = room?.hold?.kind === 'fire' && room.hold.sites?.includes(id)
        return (
          <g key={id} transform={`translate(${x} ${y})`} onClick={() => onSelect({ plot, siteId: id })}>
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
          onClick={() => onSelect({ plot: from })}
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
      <text textAnchor="middle" fill="#fff8e6" fontSize="28" x="500" y="500">
        KING OIL
      </text>
      <text textAnchor="middle" fill="#fff8e6" fontSize="18" x="500" y="61">
        2D view · WebGL unavailable
      </text>
    </svg>
  )
}

function useClicks(started: number, enabled: boolean) {
  const context = useRef<AudioContext | null>(null)
  useEffect(() => {
    if (!enabled || !window.AudioContext) return
    const unlock = () => {
      context.current ??= new AudioContext()
      void context.current.resume()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      void context.current?.close()
      context.current = null
    }
  }, [enabled])
  useEffect(() => {
    const audio = context.current
    if (!enabled || !started || !audio) return
    for (let i = 0; i < 12; i++) {
      const at = audio.currentTime + 0.28 + i * 0.083 + i * i * 0.006
      const tone = audio.createOscillator(),
        level = audio.createGain()
      tone.frequency.setValueAtTime(530, at)
      tone.frequency.exponentialRampToValueAtTime(85, at + 0.042)
      level.gain.setValueAtTime(0.14, at)
      level.gain.exponentialRampToValueAtTime(0.0001, at + 0.05)
      tone.connect(level).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.055)
    }
  }, [started, enabled])
}

export default function Board(props: BoardProps) {
  const [fallback, setFallback] = useState(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !gl
  })
  const [placed, setPlaced] = useState<number>()
  const drill = props.reduced ? null : props.animation
  const site = sites.find((s) => s.id === drill?.siteId)
  const lobby = props.room?.phase === 'lobby' ? props.room.code : null
  const started = useMemo(() => (lobby ? performance.now() : 0), [lobby])
  useClicks(started, !fallback && !props.muted && !props.reduced)
  if (fallback) return <Plan {...props} />
  return (
    <Canvas
      flat
      frameloop="demand"
      camera={{ fov, position: [0, 2600, 1400], near: 2, far: 30000 }}
      dpr={props.quality === 'high' ? [1, 2] : 1}
      gl={{ alpha: true, antialias: true }}
      onCreated={({ gl }) =>
        gl.domElement.addEventListener('webglcontextlost', () => setFallback(true), { once: true })
      }
      aria-label="Interactive 3D oil field. Drag to orbit, scroll to zoom, double tap to focus."
    >
      <Tabletop />
      <DiscWindow started={started} reduced={props.reduced || !lobby} />
      {props.room && (
        <Pieces
          room={props.room}
          reduced={props.reduced}
          now={props.now}
          hidden={drill?.at === placed ? null : drill}
        />
      )}
      <Highlight
        target={site ? { plot: site.plot, siteId: site.id } : (props.target ?? eventTarget(props.room))}
      />
      {site && drill && (
        <Rig
          key={drill.at}
          site={site}
          strike={drill}
          now={props.now}
          duration={props.duration}
          onReplace={() => setPlaced(drill.at)}
        />
      )}
      <Camera {...props} started={started} />
    </Canvas>
  )
}
