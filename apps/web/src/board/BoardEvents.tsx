import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  MeshBasicMaterial,
  MeshPhongMaterial,
  SRGBColorSpace,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { plots, sites, type Plot } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { table, plotShape } from './mould'
import type { Bar } from './layout'

type Effect = { at: number; now: () => number }

// Bind reveals to the committed event so reconnecting never starts a second
// payment or fire. These effects only animate the local scene.
function Coins({ at, now }: Effect) {
  const coins = useRef<Group>(null)
  useFrame(({ invalidate }) => {
    const elapsed = now() - at
    coins.current!.children.forEach((coin, i) => {
      const t = MathUtils.clamp((elapsed - i * 200) / 960, 0, 1)
      coin.visible = t > 0 && t < 1
      coin.position.set(31 - 62 * t, 8 + 4 * 44 * t * (1 - t), 0)
      coin.rotation.z = t * Math.PI * 2
      coin.scale.setScalar(Math.min(1, 7 * t, 7 * (1 - t)))
    })
    if (elapsed < 1400) invalidate()
  })
  return (
    <group ref={coins}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <cylinderGeometry args={[8, 8, 2.1, 20]} />
          <meshPhongMaterial color="#ffca3b" emissive="#904411" shininess={70} />
        </mesh>
      ))}
    </group>
  )
}

function Fire({ at, now }: Effect) {
  const embers = useRef<Group>(null)
  useFrame(({ invalidate }) => {
    const elapsed = now() - at
    embers.current!.children.forEach((flame, i) => {
      const t = MathUtils.clamp((elapsed - i * 75) / 960, 0, 1)
      flame.visible = t > 0 && t < 1
      const r = (i % 3) * 5
      flame.position.set(r * Math.cos(i * 2.4) + 7 * t, 8 + t * t * 61, r * Math.sin(i * 2.4))
      flame.rotation.z = 0.21 * Math.sin(t * 8 + i)
      const size = Math.sin(t * Math.PI)
      flame.scale.set(size, size * (0.8 + 0.3 * Math.sin(i + 10 * t)), size)
    })
    if (elapsed < 1650) invalidate()
  })
  return (
    <group ref={embers}>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i}>
          {i > 6 ? <icosahedronGeometry args={[8, 1]} /> : <coneGeometry args={[10, 40, 9]} />}
          <meshBasicMaterial color={i > 6 ? '#72594b' : i % 2 ? '#ffb315' : '#ed4019'} />
        </mesh>
      ))}
    </group>
  )
}

// The local X axis points from the origin plot to the destination. The
// wider moulded collar marks the destination end on the physical bar.
function pipe() {
  function section(radius: number, length: number, offset: number) {
    return new CylinderGeometry(radius, radius, length, 16).rotateZ(-Math.PI / 2).translate(offset, 0, 0)
  }
  return mergeGeometries([section(3.05, 19, 0), section(3.8, 2, -9), section(4.1, 3.5, 8.25)])
}
function Pipeline({
  bar,
  shape,
  reduced,
  payment,
  now,
}: {
  bar: Bar
  shape: ReturnType<typeof pipe>
  reduced: boolean
  payment?: number
  now: () => number
}) {
  const {
    a: [x, y],
    b: [u, v],
    colour,
    idle,
  } = bar
  const material = useRef<MeshPhongMaterial>(null)
  const body = useRef<Group>(null)
  const fade = useRef({ at: 0, from: idle ? 0.3 : 1 })
  const fall = useRef<number | null>(null)
  useLayoutEffect(() => {
    fade.current = { at: performance.now(), from: material.current!.opacity }
  }, [idle, reduced])
  useLayoutEffect(() => {
    fall.current = performance.now()
  }, [colour])
  useFrame(({ invalidate }) => {
    const time = performance.now()
    const t = reduced ? 1 : Math.min(1, (time - fade.current.at) / 450)
    material.current!.opacity = MathUtils.lerp(fade.current.from, idle ? 0.3 : 1, t)
    const placement = reduced || fall.current === null ? 1 : Math.min(1, (time - fall.current) / 350)
    body.current!.position.y = 4.1 + 28 * (1 - placement * placement)
    if (t < 1 || placement < 1) invalidate()
  })
  return (
    <group position={table((x + u) / 2, (y + v) / 2)} rotation={[0, -Math.atan2(v - y, u - x), 0]}>
      <group ref={body}>
        <mesh geometry={shape}>
          <meshPhongMaterial ref={material} color={colour} shininess={75} transparent depthWrite={!idle} />
        </mesh>
      </group>
      {!reduced && !idle && payment !== undefined && <Coins at={payment} now={now} />}
    </group>
  )
}

function closure(plot: Plot) {
  // The closed stamp is printed on the parcel, clipped to its true outline.
  const geometry = plotShape(plot.polygon)
  const uv = plot.polygon.flatMap(([x, y]) => [
    (x - plot.label[0]) / 480 + 0.5,
    0.5 - (y - plot.label[1]) / 480,
  ])
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  const paper = document.createElement('canvas')
  paper.width = paper.height = 960
  const ctx = paper.getContext('2d')!
  ctx.fillStyle = '#34231488'
  ctx.fillRect(0, 0, 960, 960)
  ctx.strokeStyle = '#291808aa'
  ctx.lineWidth = 5
  for (let x = -960; x < 960; x += 38) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 960, 960)
    ctx.stroke()
  }
  ctx.translate(480, 480)
  ctx.rotate(-0.17)
  ctx.fillStyle = '#702718'
  ctx.fillRect(-70, -23, 140, 46)
  ctx.strokeStyle = '#ffe8aa'
  ctx.lineWidth = 2
  ctx.strokeRect(-66, -19, 132, 38)
  ctx.fillStyle = '#fff4d2'
  ctx.font = 'bold 25px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('CLOSED', 0, 9)
  const map = new CanvasTexture(paper)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return { geometry, map }
}
function Closed({
  plot,
  reduced,
  at,
  now,
}: {
  plot: Plot
  reduced: boolean
  at?: number
  now: () => number
}) {
  const material = useRef<MeshBasicMaterial>(null)
  const { geometry, map } = useMemo(() => closure(plot), [plot])
  useEffect(
    () => () => {
      geometry.dispose()
      map.dispose()
    },
    [geometry, map],
  )
  useFrame(({ invalidate }) => {
    const t = reduced || at === undefined ? 1 : MathUtils.smoothstep(now() - at, 0, 650)
    material.current!.opacity = t
    if (t < 1) invalidate()
  })
  return (
    <mesh position={[0, 0.35, 0]} geometry={geometry}>
      <meshBasicMaterial ref={material} side={DoubleSide} map={map} transparent depthWrite={false} />
    </mesh>
  )
}

export function BoardEvents({
  room,
  bars,
  reduced,
  now,
}: {
  room: Snapshot
  bars: Bar[]
  reduced: boolean
  now: () => number
}) {
  const shape = useMemo(pipe, [])
  useEffect(() => () => shape.dispose(), [shape])
  const { hold } = room
  return (
    <>
      {room.closed.map((id) => (
        <Closed
          key={id}
          plot={plots[id - 1]}
          reduced={reduced}
          at={hold?.kind === 'retire' && hold.plot === id ? hold.at : undefined}
          now={now}
        />
      ))}
      {bars.map((bar) => {
        const paid = hold?.kind === 'payment' && bar.from === hold.fromPlot && bar.to === hold.plot
        return (
          <Pipeline
            key={bar.key}
            bar={bar}
            reduced={reduced}
            shape={shape}
            now={now}
            payment={paid ? hold.at : undefined}
          />
        )
      })}
      {hold?.kind === 'fire' &&
        sites
          .filter((s) => hold.sites?.includes(s.id))
          .map(({ id, x, y }) => (
            <group key={id} position={table(x, y)}>
              <mesh position={[0, 1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[11, 16, 32]} />
                <meshBasicMaterial color="#ac2a15" />
              </mesh>
              {!reduced && <Fire at={hold.at} now={now} />}
            </group>
          ))}
    </>
  )
}
