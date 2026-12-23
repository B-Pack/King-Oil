import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { colours, plots, sites } from '@king/config'
import type { BoardProps } from '../contract'
import { Camera, fov } from './Camera'
import { Pieces, Highlight, spots } from './Pieces'
import { Rig } from './Rig'
import { DiscWindow, Tabletop } from './Tabletop'

function Plan({ room, onSelect, target }: BoardProps) {
  return (
    <svg viewBox="0 0 1000 1000" width="100%" height="100%" aria-label="Top-down board, WebGL unavailable">
      <rect x="20" y="20" width="960" height="960" fill="#14513a" rx="64" />
      {plots.map(({ id, label, polygon }) => (
        <g key={id} onClick={() => onSelect({ plot: id })}>
          <polygon
            fill={target?.plot === id ? '#ffd245' : '#c2c773'}
            stroke="#493f2b"
            strokeWidth="6"
            points={polygon.map((p) => p.join(',')).join(' ')}
          />
          <text x={label[0]} y={label[1] + 8} fontSize="24" fontWeight="bold" textAnchor="middle">
            {id}
          </text>
        </g>
      ))}
      {room?.seats.map(({ plot, colour }) => {
        if (!plot) return null
        const [x, y] = spots[plot - 1]
        return (
          <path
            key={plot}
            transform={`translate(${x} ${y})`}
            d="M-15 10 L-15 -4 0 -15 15 -4 15 10Z"
            stroke="#271e16"
            fill={colours[colour]}
            strokeWidth="3"
            onClick={() => onSelect({ plot })}
          />
        )
      })}
      {sites.map(({ id, plot, x, y }) => {
        const strike = room?.strikes.find((s) => s.siteId === id)
        const owner = room?.seats.find((s) => s.plot === plot)
        if (strike && owner && strike.outcome !== 'dry') {
          return (
            <path
              key={id}
              transform={`translate(${x} ${y})`}
              d="M-10 7 L-4 -20 4 -20 10 7Z"
              fill={colours[owner.colour]}
              stroke="#271e16"
              strokeWidth="3"
              onClick={() => onSelect({ plot, siteId: id })}
            />
          )
        }
        return (
          <circle
            key={id}
            cx={x}
            cy={y}
            r={strike ? 10 : 6}
            fill={strike && owner ? colours[owner.colour] : '#2b241b'}
            stroke={target?.siteId === id ? '#fff' : '#000'}
            strokeWidth={target?.siteId === id ? 6 : 1}
            onClick={() => onSelect({ plot, siteId: id })}
          />
        )
      })}
      <text textAnchor="middle" fill="#fff8e6" fontSize="28" x="500" y="500">
        KING OIL
      </text>
      <text textAnchor="middle" fill="#fff8e6" fontSize="18" x="500" y="950">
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
        <Pieces room={props.room} reduced={props.reduced} hidden={drill?.at === placed ? null : drill} />
      )}
      <Highlight target={site ? { plot: site.plot, siteId: site.id } : props.target} />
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
