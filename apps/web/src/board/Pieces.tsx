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
import { colours, contains, plots, sites, type Plot, type Point } from '@king/config'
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

// The little shed is a marker, never a selectable site. Fit it in a clear
// patch of paper independent of the order in which a player buys the land.
function shedSpot(plot: Plot): Point {
  const holes = sites.filter((site) => site.plot === plot.id)
  let best = -Infinity
  let spot = plot.label
  for (let x = 100; x < 930; x += 8)
    for (let y = 100; y < 930; y += 8) {
      if (Math.max(Math.abs(x - 500), Math.abs(y - 500)) < 125 || !contains(plot.polygon, [x, y])) continue
      if (![-19, 19].every((dx) => [-14, 14].every((dy) => contains(plot.polygon, [x + dx, y + dy]))))
        continue
      const gap = Math.min(
        Math.hypot(x - plot.label[0], y - plot.label[1] - 5) - 19,
        ...holes.map((site) => Math.hypot(x - site.x, y - site.y) - 6),
      )
      if (gap > best) {
        best = gap
        spot = [x, y]
      }
    }
  return spot
}
export const spots = plots.map(shedSpot)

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
  const count = useRef(0)
  const started = useRef(0)
  const mesh = useRef<InstancedMesh>(null)
  const geometry = useMemo(make, [make])
  useEffect(() => () => geometry.dispose(), [geometry])
  useLayoutEffect(() => {
    if (!reduced && items.length > count.current) started.current = performance.now()
    count.current = items.length
    const batch = mesh.current!
    items.forEach(({ x, y, colour }, i) => {
      batch.setMatrixAt(i, new Matrix4().makeTranslation(...table(x, y, 0.2)))
      batch.setColorAt(i, new Color(colour))
    })
    batch.instanceMatrix.needsUpdate = true
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    batch.computeBoundingSphere()
  }, [items, reduced])
  useFrame(({ invalidate }) => {
    if (!started.current || reduced) return
    const t = Math.min(1, (performance.now() - started.current) / 280)
    const { x, y } = items[items.length - 1]
    const h = t < 0.76 ? 32 * (1 - (t / 0.76) ** 2) : 2.5 * Math.sin((Math.PI * (t - 0.76)) / 0.24)
    const batch = mesh.current!
    batch.setMatrixAt(items.length - 1, new Matrix4().makeTranslation(...table(x, y, 0.2 + h)))
    batch.instanceMatrix.needsUpdate = true
    if (t < 1) invalidate()
    else started.current = 0
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, items.length]}>
      <meshPhongMaterial shininess={70} specular="#646257" />
    </instancedMesh>
  )
}

// A short radial gradient gives small pieces contact with the printed surface
// without a second render pass or a wide shadow map for the whole room.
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
      <meshBasicMaterial vertexColors transparent depthWrite={false} />
    </mesh>
  )
}

export function Pieces({
  room,
  hidden,
  reduced,
}: {
  room: Snapshot
  hidden: Strike | null
  reduced: boolean
}) {
  const towers: Marker[] = [],
    dry: Marker[] = [],
    sheds: Marker[] = []
  for (const { id, plot, colour } of room.seats) {
    if (!plot) continue
    const strikes = room.strikes.filter((s) => s.seatId === id)
    if (!strikes.length) {
      const [x, y] = spots[plot - 1]
      sheds.push({ x, y, colour: colours[colour] })
    }
  }
  for (const strike of room.strikes) {
    if (strike.siteId === hidden?.siteId) continue
    const owner = room.seats.find((s) => s.id === strike.seatId)
    const site = sites.find((s) => s.id === strike.siteId)
    if (site && owner)
      (strike.outcome === 'dry' ? dry : towers).push({ ...site, colour: colours[owner.colour] })
  }
  return (
    <>
      {sheds.length > 0 && <Cluster reduced={reduced} items={sheds} make={shed} />}
      {dry.length > 0 && <Cluster reduced={reduced} items={dry} make={cap} />}
      {towers.length > 0 && <Cluster reduced={reduced} items={towers} make={derrick} />}
      {[...sheds, ...dry, ...towers].map(({ x, y }) => (
        <group key={x + ',' + y} position={table(x, y)}>
          <Shade width={23} depth={19} />
        </group>
      ))}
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
export function Highlight({ target }: { target: Preview }) {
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
