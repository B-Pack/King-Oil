import { memo, useEffect, useMemo } from 'react'
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  regionalTint,
  suspended,
  boardFor,
  colours,
  openSites,
  owner,
  type BoardMap,
  type Point,
} from '@king/config'
import type { Snapshot } from '@king/protocol'
import { inkOn, marks } from '../PlayerKey'
import { regionOf } from '@king/config'
import { regionInk, useRegions } from './Regions'
import { relief } from './relief'
import { makeArt } from './art'
import { matches, type Search } from './Finder'
import { Lights, Sockets } from './Tabletop'
import { pipeTargets } from './routes'
import { radius, table, TAU } from './mould'

// A single indexed insert with physical recesses. All sockets use one
// instanced wall mesh, regardless of how many regions are in play.
export function punchedInsert({ width, height, rim, sites }: BoardMap) {
  const plate = rim.map(([x, y]) => new Vector2(x, y))
  const holes = sites.map(({ x, y }) =>
    Array.from({ length: 18 }, (_, i) => {
      const a = (TAU * i) / 18
      return new Vector2(x + radius * Math.sin(a), y - radius * Math.cos(a))
    }),
  )
  const faces = ShapeUtils.triangulateShape(plate, holes)
  const verts = plate.concat(holes.flat())
  const mesh = new BufferGeometry()
  mesh.setAttribute(
    'position',
    new Float32BufferAttribute(
      verts.flatMap(({ x, y }) => table(x, y)),
      3,
    ),
  )
  mesh.setIndex(faces.flat().reverse())
  mesh.computeVertexNormals()
  mesh.setAttribute(
    'uv',
    new Float32BufferAttribute(
      verts.flatMap(({ x, y }) => [(x - 500) / width + 0.5, 0.5 - (y - 500) / height]),
      2,
    ),
  )
  return mesh
}

function canvas(w: number, h: number) {
  const paper = document.createElement('canvas')
  paper.width = Math.round(w)
  paper.height = Math.round(h)
  return paper.getContext('2d')!
}
function texture(ctx: CanvasRenderingContext2D) {
  const tex = new CanvasTexture(ctx.canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function shape(ctx: CanvasRenderingContext2D, polygon: Point[]) {
  ctx.beginPath()
  for (const [x, y] of polygon) ctx.lineTo(x, y)
  ctx.closePath()
}
function paper(map: BoardMap, compact: boolean) {
  const { width, height, plots, sites } = map
  const scale = Math.min(2.5, (compact ? 2048 : 3072) / Math.max(width, height))
  const ctx = canvas(width * scale, height * scale)
  ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height)
  const image = makeArt(true)
  const span = image.width
  ctx.drawImage(image, span * 0.11, span * 0.095, span * 0.78, span * 0.8, 0, 0, width, height)
  ctx.translate(width / 2 - 500, height / 2 - 500)
  ctx.fillStyle = map.highlands ? '#145334' : '#3847278f'
  ctx.beginPath()
  ctx.rect(500 - width / 2, 500 - height / 2, width, height)
  for (const { polygon } of plots) {
    ctx.moveTo(...polygon[0])
    polygon.slice(1).forEach((v) => ctx.lineTo(...v))
    ctx.closePath()
  }
  ctx.fill('evenodd')
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const {
    id,
    price,
    label: [x, y],
    polygon,
  } of plots) {
    shape(ctx, polygon)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#403724'
    ctx.stroke()
    ctx.fillStyle = '#fff1beeb'
    ctx.beginPath()
    ctx.roundRect(x - 36, y - 18, 73, 42, 7)
    ctx.fill()
    ctx.lineWidth = 1.8
    ctx.stroke()
    ctx.fillStyle = '#372818'
    ctx.font = '900 27px Arial,sans-serif'
    ctx.fillText(String(id), x, y - 4)
    ctx.font = '700 11px Arial,sans-serif'
    ctx.fillText('$' + price.toLocaleString('en-US'), x, y + 14)
  }
  for (const { x, y } of sites) {
    const grad = ctx.createRadialGradient(x, y, 5, x, y, 11)
    grad.addColorStop(0, '#38220fc9')
    grad.addColorStop(1, '#74470800')
    ctx.fillStyle = grad
    ctx.fillRect(x - 11, y - 11, 22, 22)
  }
  return texture(ctx)
}

function plaque(total: number, sites: number) {
  const c = canvas(1536, 120)
  c.textBaseline = 'middle'
  c.fillStyle = '#e2c779'
  c.strokeStyle = '#e2c779'
  c.lineWidth = 3
  c.strokeRect(4, 5, 1528, 110)
  c.textAlign = 'center'
  c.font = 'bold 52px Georgia,serif'
  c.fillText(total + ' PLOTS', 265, 65)
  c.fillText(sites + ' SITES', 1271, 65)
  c.fillStyle = '#fff4d1'
  c.font = '900 90px Georgia,serif'
  c.fillText('KING OIL', 768, 66)
  return texture(c)
}
const rail = { color: '#10523a', shininess: 58, specular: '#354333' }
export const Expansion = memo(function Expansion({ map, compact }: { map: BoardMap; compact: boolean }) {
  const { width, height } = map
  const parts = useMemo(
    () => ({
      ...(map.highlands ? { ridges: relief(map) } : {}),
      art: paper(map, compact),
      insert: punchedInsert(map),
      base: new RoundedBoxGeometry(width + 72, 44, height + 100, 3, 17),
      side: new RoundedBoxGeometry(35, 24, height + 51, 2, 8),
      lower: new RoundedBoxGeometry(width + 55, 24, 36, 2, 8),
      upper: new RoundedBoxGeometry(width + 55, 24, 61, 2, 8),
      plaque: plaque(map.plots.length, map.sites.length),
    }),
    [map, width, height, compact],
  )
  useEffect(() => () => Object.values(parts).forEach((v) => v.dispose()), [parts])
  return (
    <>
      <Lights limit={Math.max(width, height) * 0.78 + 65} />
      <mesh geometry={parts.base} position={[0, -37, -13]} receiveShadow>
        <meshPhongMaterial {...rail} />
      </mesh>
      {[-1, 1].map((direction) => (
        <mesh
          key={direction}
          geometry={parts.side}
          position={[direction * (width / 2 + 17), -4, -8]}
          receiveShadow
        >
          <meshPhongMaterial {...rail} />
        </mesh>
      ))}
      <mesh geometry={parts.lower} position={[0, -4, height / 2 + 17]} receiveShadow>
        <meshPhongMaterial {...rail} />
      </mesh>
      <mesh geometry={parts.upper} position={[0, -4, -height / 2 - 30]} receiveShadow>
        <meshPhongMaterial {...rail} />
      </mesh>
      <mesh position={[0, 8.2, -height / 2 - 30]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[446, 35]} />
        <meshBasicMaterial transparent depthWrite={false} map={parts.plaque} />
      </mesh>
      <mesh geometry={parts.insert} receiveShadow>
        <meshLambertMaterial map={parts.art} />
      </mesh>
      {parts.ridges && (
        <mesh geometry={parts.ridges} castShadow receiveShadow>
          <meshPhongMaterial vertexColors shininess={25} specular="#263827" />
        </mesh>
      )}
      <Sockets sites={map.sites} />
    </>
  )
})

// Render public ownership and legal options as one transparent layer. It is
// redrawn only when its content changes, never in the animation loop.
export function FieldGuide({
  room,
  search,
  focus,
  changes,
  compact,
}: {
  compact: boolean
  room: Snapshot
  search: Search
  focus?: number
  changes?: number[]
}) {
  const showRegions = useRegions()
  const map = boardFor(room)
  const { width, height } = map
  const buying = !room.hold && (room.phase === 'land' || room.phase === 'purchase')
  const validTargets = pipeTargets(room, changes ? undefined : focus)
  const drilling = !changes && room.phase === 'drill' && !room.hold ? room.active : null
  // A new snapshot can represent a bid, cash transfer or clock change.
  // Only redraw the large texture when a visible field actually changed.
  const visualKey = JSON.stringify([
    room.seats.map((s) => [s.id, s.colour, s.plots]),
    room.closed,
    room.modifiers,
    buying,
    [...validTargets],
    drilling,
    changes,
    drilling || room.modifiers?.some((m) => m.id === 'moratorium') ? room.strikes.map((s) => s.siteId) : null,
  ])
  const layer = useMemo(() => {
    const scale = compact ? Math.min(1, 2048 / Math.max(width, height)) : 1
    const ctx = canvas(width * scale, height * scale)
    ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height)
    ctx.translate(width / 2 - 500, height / 2 - 500)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'

    for (const {
      id,
      polygon,
      label: [x, y],
    } of map.plots) {
      const seat = owner(room, id)
      if (!matches(room, id, search.filter)) {
        shape(ctx, polygon)
        ctx.fillStyle = '#20190777'
        ctx.fill()
        continue
      }
      if (map.expanded && showRegions) {
        shape(ctx, polygon)
        ctx.lineWidth = 6
        ctx.strokeStyle = regionInk(id)
        ctx.stroke()
        ctx.fillStyle = regionInk(id) + '18'
        ctx.fill()
        ctx.beginPath()
        ctx.roundRect(x - 24, y - 56, 48, 28, 7)
        ctx.fillStyle = regionInk(id)
        ctx.fill()
        ctx.strokeStyle = '#fff6de'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.font = 'bold 23px sans-serif'
        ctx.fillStyle = '#fff'
        ctx.fillText('R' + (regionOf(id) + 1), x, y - 42)
      }
      const tint = regionalTint(room, id)
      if (tint && !room.closed.includes(id)) {
        shape(ctx, polygon)
        ctx.fillStyle = tint
        ctx.fill()
      }
      if (changes?.length && !changes.includes(id)) {
        shape(ctx, polygon)
        ctx.fillStyle = '#11261566'
        ctx.fill()
      }
      if (changes?.includes(id)) {
        shape(ctx, polygon)
        ctx.fillStyle = '#ffcf4126'
        ctx.fill()
        ctx.strokeStyle = '#4d300b'
        ctx.lineWidth = map.expanded ? 18 : 11
        ctx.stroke()
        ctx.setLineDash(map.expanded ? [32, 10] : [18, 6])
        ctx.strokeStyle = '#ffce37'
        ctx.lineWidth = map.expanded ? 11 : 7
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (validTargets.has(id)) {
        shape(ctx, polygon)
        ctx.lineWidth = 8
        ctx.strokeStyle = '#143e30'
        ctx.stroke()
        ctx.lineWidth = 4
        ctx.strokeStyle = '#80f8ec'
        ctx.setLineDash([12, 6])
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (room.closed.includes(id)) continue
      if (seat && map.expanded) {
        ctx.beginPath()
        ctx.arc(x + 58, y + 3, 17, 0, TAU)
        ctx.fillStyle = colours[seat.colour]
        ctx.fill()
        ctx.strokeStyle = '#372818'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = inkOn(seat.colour)
        ctx.font = 'bold 21px sans-serif'
        ctx.fillText(marks[seat.colour], x + 58, y + 4)
      } else if (!seat && buying && map.expanded) {
        ctx.beginPath()
        ctx.roundRect(x - 36, y - 18, 73, 42, 7)
        ctx.lineWidth = 4
        ctx.strokeStyle = '#235639'
        ctx.stroke()
      }
    }
    if (room.modifiers?.some((m) => m.id === 'moratorium')) {
      const used = new Set(room.strikes.map((s) => s.siteId))
      for (const site of map.sites) {
        if (
          !suspended(room, site.region) ||
          used.has(site.id) ||
          room.closed.includes(site.plot) ||
          !matches(room, site.plot, search.filter)
        )
          continue
        const { x, y } = site
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, TAU)
        ctx.fillStyle = '#923519'
        ctx.fill()
        ctx.strokeStyle = '#fff0cc'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(x - 6, y + 6)
        ctx.lineTo(x + 6, y - 6)
        ctx.lineWidth = 3
        ctx.stroke()
      }
    }
    if (drilling) {
      for (const s of openSites(room, drilling)) {
        ctx.beginPath()
        ctx.arc(s.x, s.y, 11, 0, TAU)
        ctx.lineWidth = 6
        ctx.strokeStyle = '#154532'
        ctx.stroke()
        ctx.lineWidth = 3
        ctx.strokeStyle = '#fff695'
        ctx.stroke()
      }
    }
    return texture(ctx)
  }, [visualKey, search.filter, map, width, height, showRegions, compact])
  useEffect(() => () => layer.dispose(), [layer])
  return (
    <mesh position={[0, 0.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        transparent
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-2}
        depthWrite={false}
        map={layer}
      />
    </mesh>
  )
}
