import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  InstancedMesh,
  Vector3,
  MeshBasicMaterial,
  MeshPhongMaterial,
  SRGBColorSpace,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { owner, boardFor, type Plot } from '@king/config'
import { emblems } from '../CompanyLogo'
import type { Snapshot, CompanyMark } from '@king/protocol'
import { table, plotShape } from './mould'
import { construction, buildFraction, latestAction, transfers, deedKinds, focusMs } from './scene'
import { FieldStamp, LotWash } from './FieldStamp'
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
  mark,
  company,
  bar,
  shape,
  reduced,
  payment,
  built,
  now,
}: {
  bar: Bar
  company?: string
  mark?: CompanyMark
  shape: ReturnType<typeof pipe>
  reduced: boolean
  payment?: number
  built?: number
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
  const collar = useRef<Group>(null)
  const span = Math.hypot(u - x, v - y)
  useLayoutEffect(() => {
    fade.current = { at: performance.now(), from: material.current!.opacity }
  }, [idle, reduced])
  useFrame(({ invalidate }) => {
    const time = performance.now()
    const t = reduced ? 1 : Math.min(1, (time - fade.current.at) / 450)
    material.current!.opacity = MathUtils.lerp(fade.current.from, idle ? 0.3 : 1, t)
    const elapsed = built === undefined || reduced ? Infinity : now() - built
    const fraction = buildFraction(elapsed)
    // Local -X stays planted on the originating parcel throughout construction.
    const section = body.current!
    section.visible = fraction > 0
    section.scale.x = (span * fraction) / 20
    section.position.set((span * (fraction - 1)) / 2, 4.1, 0)
    if (collar.current) {
      collar.current.visible = elapsed >= 0 && elapsed < 1440
      collar.current.position.set(span * (fraction - 0.5), 4.1, 0)
      collar.current.scale.setScalar(1 - MathUtils.smoothstep(elapsed, 1220, 1440))
    }
    if (t < 1 || elapsed < 1440) invalidate()
  })
  return (
    <group position={table((x + u) / 2, (y + v) / 2)} rotation={[0, -Math.atan2(v - y, u - x), 0]}>
      <group ref={body}>
        <mesh castShadow geometry={shape}>
          <meshPhongMaterial ref={material} color={colour} shininess={75} transparent depthWrite={!idle} />
        </mesh>
        {!idle && company && <Mark name={company} mark={mark} />}
      </group>
      {!reduced && built !== undefined && (
        <group ref={collar}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[5.2, 1.65, 8, 20]} />
            <meshPhongMaterial color="#ffc647" emissive="#814205" shininess={95} />
          </mesh>
        </group>
      )}
      {!reduced && !idle && payment !== undefined && <Coins at={payment} now={now} />}
    </group>
  )
}

// Enamel initials are applied to the collar of each company's pipes.
function Mark({ name, mark }: { name: string; mark?: CompanyMark }) {
  const texture = useMemo(() => {
    const stamp = document.createElement('canvas')
    stamp.width = 192
    stamp.height = 96
    const ctx = stamp.getContext('2d')!
    ctx.fillStyle = '#12382c'
    ctx.fillRect(0, 0, 192, 96)
    ctx.strokeStyle = '#e7c779'
    ctx.lineWidth = 10
    ctx.strokeRect(2, 2, 188, 92)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff6d6'
    ctx.font = '900 76px Georgia, serif'
    const initials = name
      .trim()
      .split(/\s+/u)
      .slice(0, 2)
      .map((w) => Array.from(w)[0])
      .join('')
    if (mark) {
      ctx.save()
      ctx.translate(12, 12)
      ctx.scale(3, 3)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#ffe5a1'
      ctx.lineWidth = 2
      ctx.stroke(new Path2D(emblems[mark]))
      ctx.restore()
    }
    ctx.fillText(initials.toUpperCase(), mark ? 134 : 96, 75, mark ? 84 : 168)
    const badge = new CanvasTexture(stamp)
    badge.colorSpace = SRGBColorSpace
    return badge
  }, [name, mark])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={[0, 3.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[10, 5]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}

// Use a single instanced coin batch for the visible transaction paths.
// Pipeline bills already have a directional animation on the physical bars.
function Transfer({ room, now }: { room: Snapshot; now: () => number }) {
  const entry = latestAction(room)
  const mesh = useRef<InstancedMesh>(null)
  const transform = useMemo(() => new Matrix4(), [])
  const scale = useMemo(() => new Vector3(), [])
  const paths = useMemo(() => {
    if (!entry || entry.kind === 'drill') return []
    const { plots, height, width, expanded } = boardFor(room)
    function anchor(id: string) {
      if (id === 'bank') return table(500, expanded ? 470 - height / 2 : 500, 68)
      const index = room.seats.findIndex((s) => s.id === id)
      if (index < 0) return
      const holdings = room.seats[index].plots
      const plot = entry?.plot && holdings.includes(entry.plot) ? entry.plot : holdings[0]
      if (plot) return table(...plots[plot - 1].label, 27)
      return table(500 + width * ((index + 0.5) / room.seats.length - 0.5), 500 + height / 2 - 30, 30)
    }
    return transfers(entry).flatMap(({ from, to, category }) => {
      if (category === 'payment' && room.hold?.kind === 'payment') return []
      const a = anchor(from),
        b = anchor(to)
      return a && b ? [{ a, b }] : []
    })
  }, [entry, room])
  useFrame(({ invalidate }) => {
    const coins = mesh.current
    if (!coins || !entry) return
    const elapsed = now() - entry.at
    coins.visible = elapsed < 1870
    if (!coins.visible) return
    coins.count = 0
    paths.forEach(({ a, b }, i) => {
      for (let j = 0; j < 4; j++) {
        const t = (elapsed - j * 108 - Math.min(i * 95, 320)) / 1220
        if (t <= 0 || t >= 1) continue
        const travel = MathUtils.smoothstep(t, 0, 1)
        const size = Math.min(1, t * 9, (1 - t) * 9)
        transform.makeRotationZ(t * Math.PI * 3).scale(scale.setScalar(size))
        transform.setPosition(
          MathUtils.lerp(a[0], b[0], travel),
          MathUtils.lerp(a[1], b[1], travel) + Math.sin(t * Math.PI) * 105,
          MathUtils.lerp(a[2], b[2], travel),
        )
        coins.setMatrixAt(coins.count++, transform)
      }
    })
    coins.instanceMatrix.needsUpdate = true
    invalidate()
  })
  if (!paths.length || !entry || now() - entry.at >= 1870) return null
  return (
    <instancedMesh frustumCulled={false} ref={mesh} args={[undefined, undefined, paths.length * 4]}>
      <cylinderGeometry args={[12, 12, 3.4, 24]} />
      <meshPhongMaterial color="#ffcd47" emissive="#89500f" shininess={80} />
    </instancedMesh>
  )
}

function closure(plot: Plot, compact: boolean) {
  // The closed stamp is printed on the parcel, clipped to its true outline.
  const geometry = plotShape(plot.polygon)
  const uv = plot.polygon.flatMap(([x, y]) => [
    (x - plot.label[0]) / 480 + 0.5,
    0.5 - (y - plot.label[1]) / 480,
  ])
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  const paper = document.createElement('canvas')
  paper.width = paper.height = compact ? 480 : 960
  const ctx = paper.getContext('2d')!
  if (compact) ctx.scale(0.5, 0.5)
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
  compact,
  reduced,
  at,
  now,
}: {
  plot: Plot
  compact: boolean
  reduced: boolean
  at?: number
  now: () => number
}) {
  const material = useRef<MeshBasicMaterial>(null)
  const { geometry, map } = useMemo(() => closure(plot, compact), [plot, compact])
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
  const { plots, sites, expanded } = boardFor(room)
  const shape = useMemo(pipe, [])
  useEffect(() => () => shape.dispose(), [shape])
  const { hold } = room
  const built = construction(room)
  const event = latestAction(room)
  const failed = event?.kind === 'bankruptcy' && room.seats.find((s) => s.id === event.seatId)
  const deed = hold?.plot && deedKinds.has(hold.kind) ? plots[hold.plot - 1] : undefined
  const buyer = deed && owner(room, deed.id)
  return (
    <>
      {!reduced && !room.skipping && <Transfer room={room} now={now} />}
      {!reduced && deed && hold && buyer && now() - hold.at < focusMs && (
        <FieldStamp key={hold.at} plot={deed} seat={buyer} at={hold.at} now={now} />
      )}
      {!reduced && failed && event && now() - event.at < 2500 && (
        <LotWash key={event.revision} plots={plots} ids={failed.plots} at={event.at} now={now} />
      )}
      {room.plants?.map((id) => {
        const [x, y] = plots[id - 1].label
        return (
          <group
            key={'refinery-' + id}
            position={table(x + (expanded ? 56 : 34), y - 9, 1)}
            scale={expanded ? 1.55 : 1.04}
          >
            <mesh position={[0, 3, 0]} castShadow>
              <boxGeometry args={[24, 6, 16]} />
              <meshStandardMaterial color="#174541" />
            </mesh>
            <mesh position={[0, 5.5, 0]}>
              <boxGeometry args={[25, 1.6, 17]} />
              <meshStandardMaterial color="#f2ce77" />
            </mesh>
            {[-7, 0, 7].map((offset, i) => (
              <group key={i} position={[offset, 6, 0]}>
                <mesh position={[0, 7 + i * 2, 0]} castShadow>
                  <cylinderGeometry args={[2.6, 3.2, 14 + i * 4, 10]} />
                  <meshStandardMaterial color="#e6b447" metalness={0.25} />
                </mesh>
                <mesh position={[0, 13 + i * 4, 0]}>
                  <cylinderGeometry args={[2.9, 2.9, 3, 10]} />
                  <meshStandardMaterial color="#992e14" />
                </mesh>
                <mesh position={[0, 10 + i * 4, 0]}>
                  <cylinderGeometry args={[2.9, 2.9, 2.5, 10]} />
                  <meshStandardMaterial color="#fff6db" />
                </mesh>
              </group>
            ))}
          </group>
        )
      })}
      {room.closed.map((id) => (
        <Closed
          key={id}
          plot={plots[id - 1]}
          compact={(room.plotCount ?? 18) > 18}
          reduced={reduced}
          at={hold?.kind === 'retire' && hold.plot === id ? hold.at : undefined}
          now={now}
        />
      ))}
      {bars.map((bar) => {
        const paid =
          hold?.kind === 'payment' &&
          (room.pipelineBills?.some((bill) => bill.fromPlot === bar.from && bill.plot === bar.to) ??
            (bar.from === hold.fromPlot && bar.to === hold.plot))
        return (
          <Pipeline
            key={bar.key}
            bar={bar}
            mark={owner(room, bar.from)?.mark}
            company={owner(room, bar.from)?.company || owner(room, bar.from)?.name}
            reduced={reduced}
            shape={shape}
            now={now}
            built={built?.key === bar.key ? built.at : undefined}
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
