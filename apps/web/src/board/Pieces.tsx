import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type BoardMap, type Plot } from '@king/config'
import { layout } from './layout'
import { BoardEvents } from './BoardEvents'
import type { Preview, Snapshot, Strike } from '@king/protocol'
import { plotShape, table } from './mould'

function cylinder(top: number, base: number, h: number, y: number, segments = 32) {
  return new CylinderGeometry(top, base, h, segments).translate(0, y, 0).toNonIndexed()
}

function rounded(w: number, h: number, d: number, r = 0.8) {
  return new RoundedBoxGeometry(w, h, d, 1, r)
}
function cap() {
  const pieces = [cylinder(9.2, 10, 7, 3.5), cylinder(8, 9.2, 1, 7.5)]
  for (let i = 0; i < 20; i++)
    pieces.push(
      rounded(1.9, 6.4, 1.5, 0.35)
        .translate(0, 3.2, 9.7)
        .rotateY((i * Math.PI) / 10),
    )
  return mergeGeometries(pieces)
}
// Dense boards can have hundreds of capped sockets. A fluted low-poly
// profile keeps the ribs with a single ring of vertices per cap.
function fieldCap() {
  const g = new CylinderGeometry(9, 10, 8, 32).translate(0, 4, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i))
    const factor = Math.round((a * 16) / Math.PI) % 2 === 0 ? 0.91 : 1
    p.setX(i, p.getX(i) * factor)
    p.setZ(i, p.getZ(i) * factor)
  }
  g.computeVertexNormals()
  return g
}

function shed() {
  return mergeGeometries([
    rounded(32, 13, 19).translate(0, 6.5, 0),
    rounded(32, 14, 14)
      .rotateX(Math.PI / 4)
      .translate(0, 12, 0),
  ]).rotateY(-0.28)
}
function derrick() {
  return mergeGeometries([
    cylinder(6.1, 13, 56, 29, 4).rotateY(Math.PI / 4),
    rounded(19, 4, 19).translate(0, 2, 0),
    rounded(9, 2.5, 9).translate(0, 57, 0),
  ]).rotateY(0.19)
}

type Marker = { x: number; y: number; colour: string }
function Cluster({
  items,
  make,
  reduced,
}: {
  items: Marker[]
  make: () => BufferGeometry
  reduced: boolean
}) {
  const previous = useRef(new Map<string, string>())
  const falling = useRef(new Map<string, { start: number; index: number }>())
  const matrix = useMemo(() => new Matrix4(), [])
  const mesh = useRef<InstancedMesh>(null)
  const geometry = useMemo(make, [make])
  useEffect(() => () => geometry.dispose(), [geometry])
  useLayoutEffect(() => {
    const changed = new Map<string, string>()
    const started = new Map<string, { start: number; index: number }>()
    const batch = mesh.current!
    const time = performance.now()
    const tint = new Color()
    items.forEach(({ x, y, colour }, i) => {
      const key = x + ',' + y
      changed.set(key, colour)
      // A newly hydrated batch is already on the board. Only animate changes.
      const start = previous.current.get(key) === colour ? falling.current.get(key)?.start : time
      if (!reduced && previous.current.size && start !== undefined) started.set(key, { start, index: i })
      batch.setMatrixAt(i, matrix.makeTranslation(...table(x, y, 0.2)))
      batch.setColorAt(i, tint.set(colour))
    })
    previous.current = changed
    falling.current = started
    batch.instanceMatrix.needsUpdate = true
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    batch.computeBoundingSphere()
  }, [items, reduced])
  useFrame(({ invalidate }) => {
    if (!falling.current.size) return
    const now = performance.now()
    const batch = mesh.current!
    falling.current.forEach(({ start, index: i }, key) => {
      const { x, y } = items[i]
      const t = Math.min(1, (now - start) / 330)
      const h = t < 0.76 ? 32 * (1 - (t / 0.76) ** 2) : 2.5 * Math.sin((Math.PI * (t - 0.76)) / 0.24)
      batch.setMatrixAt(i, matrix.makeTranslation(...table(x, y, 0.2 + h)))
      if (t >= 1) falling.current.delete(key)
    })
    batch.instanceMatrix.needsUpdate = true
    if (falling.current.size) invalidate()
  })
  return (
    <instancedMesh castShadow ref={mesh} args={[geometry, undefined, items.length]}>
      <meshPhongMaterial shininess={70} specular="#646257" />
    </instancedMesh>
  )
}

// Contact under small pieces stays visible on lower graphics quality,
// where we skip directional shadow rendering entirely.
function shadow() {
  const g = new CylinderGeometry(1, 1, 0.02, 20, 1, false, 0, Math.PI * 2).toNonIndexed()
  const p = g.getAttribute('position')
  const colours = []
  for (let i = 0; i < p.count; i++) {
    const alpha = Math.hypot(p.getX(i), p.getZ(i)) < 0.01 ? 0.75 : 0
    colours.push(0, 0, 0, alpha)
  }
  g.setAttribute('color', new Float32BufferAttribute(colours, 4))
  return g
}
export function Shade({ width, depth }: { width: number; depth: number }) {
  const geometry = useMemo(shadow, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} scale={[width, 1, depth]} position={[width * 0.25, 0.3, depth * 0.19]}>
      <meshBasicMaterial vertexColors transparent opacity={0.8} depthWrite={false} />
    </mesh>
  )
}

function Contacts({ items }: { items: Marker[] }) {
  const batch = useRef<InstancedMesh>(null)
  const shape = useMemo(shadow, [])
  useEffect(() => () => shape.dispose(), [shape])
  useLayoutEffect(() => {
    const mesh = batch.current!
    const matrix = new Matrix4().makeScale(23, 1, 19)
    items.forEach(({ x, y }, i) => mesh.setMatrixAt(i, matrix.setPosition(...table(x + 5.75, y + 3.61, 0.3))))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={batch} args={[shape, undefined, items.length]}>
      <meshBasicMaterial vertexColors transparent depthWrite={false} />
    </instancedMesh>
  )
}

export function Pieces({
  room,
  hidden,
  reduced,
  now,
}: {
  room: Snapshot
  hidden: Strike | null
  reduced: boolean
  now: () => number
}) {
  // Socket updates replace the room even for bids and clock changes. Keep
  // instance buffers intact unless a visible piece actually changes.
  const state = JSON.stringify([
    room.plotCount,
    room.terrain,
    room.seats.map((s) => [s.colour, s.plots]),
    room.strikes.map((s) => [s.siteId, !!s.capped || s.outcome === 'dry']),
    room.pipes,
    hidden?.siteId,
  ])
  const { sheds, dry, towers, bars, contacts } = useMemo(() => {
    const { sheds, pieces, bars } = layout(room, hidden?.siteId)
    return {
      sheds,
      dry: pieces.filter((s) => s.capped),
      towers: pieces.filter((s) => !s.capped),
      bars,
      contacts: [...sheds, ...pieces],
    }
  }, [state])
  return (
    <>
      {sheds.length > 0 && <Cluster reduced={reduced} items={sheds} make={shed} />}
      {dry.length > 0 && (
        <Cluster reduced={reduced} items={dry} make={(room.plotCount ?? 18) > 18 ? fieldCap : cap} />
      )}
      {towers.length > 0 && <Cluster reduced={reduced} items={towers} make={derrick} />}
      {contacts.length > 0 && <Contacts items={contacts} />}
      <BoardEvents room={room} bars={bars} reduced={reduced} now={now} />
    </>
  )
}

function Border({ plot }: { plot: Plot }) {
  const fill = useMemo(() => plotShape(plot.polygon), [plot])
  const line = useMemo(
    () =>
      mergeGeometries(
        plot.polygon.map(([x, y], i) => {
          const [u, v] = plot.polygon[(i + 1) % plot.polygon.length]
          const from = new Vector3(...table(x, y, 1.8)),
            to = new Vector3(...table(u, v, 1.8))
          const geometry = cylinder(2.35, 2.35, from.distanceTo(to) + 2, 0, 8)
          geometry.rotateZ(Math.PI / 2)
          geometry.rotateY(-Math.atan2(v - y, u - x))
          return geometry.translate(...from.lerp(to, 0.5).toArray())
        }),
      ),
    [plot],
  )
  useEffect(
    () => () => {
      line.dispose()
      fill.dispose()
    },
    [line, fill],
  )
  return (
    <>
      <mesh geometry={fill}>
        <meshBasicMaterial color="#ffe55c" opacity={0.3} transparent depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh geometry={line}>
        <meshBasicMaterial color="#fff28a" />
      </mesh>
    </>
  )
}
export function Highlight({ target, map: { plots, sites } }: { target: Preview; map: BoardMap }) {
  const plot = plots.find((p) => p.id === target?.plot)
  const site = sites.find((s) => s.id === target?.siteId)
  if (!plot) return null
  return (
    <>
      <Border plot={plot} />
      {site && (
        <group position={table(site.x, site.y, 1.5)} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh>
            <ringGeometry args={[7, 15, 40]} />
            <meshBasicMaterial color="#462416" />
          </mesh>
          <mesh position={[0, 0, 0.2]}>
            <ringGeometry args={[8.5, 13.5, 40]} />
            <meshBasicMaterial color="#fff8a1" />
          </mesh>
        </group>
      )}
    </>
  )
}
