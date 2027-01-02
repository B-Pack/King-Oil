import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { CanvasTexture, InstancedMesh, MathUtils, Matrix4, Sprite, SRGBColorSpace, Vector3 } from 'three'
import type { Snapshot } from '@king/protocol'
import { cashTags, liveFlows, routeFlow, type Flow, type Trace } from './cashFlow'
import { table } from './mould'

type Clock = { at: number; now: () => number }
type Tag = ReturnType<typeof cashTags>[number]
const lifetime = 2300
function ticket({ title, label, fill, accent }: Tag) {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 134
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(4, 4, 312, 126, 22)
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#ffedbd'
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = accent
  ctx.font = 'bold 34px Arial,sans-serif'
  ctx.fillText(title.toUpperCase(), 160, 47, 280)
  ctx.fillStyle = '#fffaf0'
  ctx.font = 'bold 58px Arial,sans-serif'
  ctx.fillText(label, 160, 110, 284)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function CashTag({ tag, clock }: { tag: Tag; clock?: Clock }) {
  const ref = useRef<Sprite>(null)
  const image = useMemo(() => ticket(tag), [tag.title, tag.label, tag.fill, tag.accent])
  useEffect(() => () => image.dispose(), [image])
  useFrame(({ invalidate, size, camera }) => {
    const sprite = ref.current!
    const t = clock ? (clock.now() - clock.at) / lifetime : 0.5
    sprite.visible = t >= 0 && t < 1
    if (t >= 1) return
    const enter = MathUtils.smoothstep(t, 0, 0.14)
    const exit = MathUtils.smoothstep(t, 0.74, 1)
    const pixels = MathUtils.clamp(size.height * 0.135, 82, 145)
    const width = (2 * pixels * (0.86 + 0.14 * enter)) / (size.height * camera.projectionMatrix.elements[5])
    sprite.scale.set(width, (width * 134) / 320, 1)
    sprite.material.opacity = enter * (1 - exit)
    sprite.position.y = 10 + (clock ? 40 * t : 0)
    if (clock) invalidate()
  })
  return (
    <sprite
      ref={ref}
      center={[0.5, tag.below ? 1.25 : -0.25]}
      position={table(...tag.point)}
      renderOrder={30}
    >
      <spriteMaterial map={image} sizeAttenuation={false} depthTest={false} depthWrite={false} transparent />
    </sprite>
  )
}

// Keep the cash path readable even if the original pipe was removed.
function routePoints({ payer, receiver, crossing }: Flow) {
  return [payer.point, crossing!, receiver.point]
}

function Path({ line, planned }: { line: Flow; planned?: boolean }) {
  const points = useMemo(() => routePoints(line).map((p) => table(...p, 11)), [line])
  return (
    <>
      <Line
        points={points}
        color="#172f27"
        lineWidth={7}
        transparent
        opacity={0.85}
        depthTest={false}
        depthWrite={false}
        renderOrder={22}
      />
      <Line
        points={points}
        color={planned ? '#84f7fd' : '#ffcf39'}
        lineWidth={3}
        dashed
        dashSize={13}
        gapSize={6}
        transparent
        depthTest={false}
        depthWrite={false}
        renderOrder={23}
      />
    </>
  )
}

// A single batch of coins follows the printed border crossing in the direction
// of money. Travel starts on the debtor's plot, opposite to construction.
function Coins({ flows, at, now }: Clock & { flows: Flow[] }) {
  const mesh = useRef<InstancedMesh>(null)
  const transform = useMemo(() => new Matrix4(), [])
  const scale = useMemo(() => new Vector3(), [])
  useFrame(({ invalidate }) => {
    const coins = mesh.current!
    const elapsed = now() - at
    coins.visible = elapsed < 2010
    if (!coins.visible) return
    coins.count = 0
    flows.forEach(({ payer, receiver, crossing }, i) => {
      for (let j = 0; j < 4; j++) {
        const t = (elapsed - j * 108 - Math.min(i * 95, 320)) / 1350
        if (t <= 0 || t >= 1) continue
        const a = crossing && t >= 0.5 ? crossing : payer.point
        const b = crossing && t < 0.5 ? crossing : receiver.point
        const travel = crossing ? (t * 2) % 1 : MathUtils.smoothstep(t, 0, 1)
        const size = Math.min(1, t * 9, (1 - t) * 9) * (crossing ? 0.7 : 1)
        transform.makeRotationZ(t * Math.PI * 3).scale(scale.setScalar(size))
        transform.setPosition(
          ...table(
            MathUtils.lerp(a[0], b[0], travel),
            MathUtils.lerp(a[1], b[1], travel),
            crossing ? 17 + 12 * Math.sin(Math.PI * t) : 44 + Math.sin(Math.PI * t) * 105,
          ),
        )
        coins.setMatrixAt(coins.count++, transform)
      }
    })
    coins.instanceMatrix.needsUpdate = true
    invalidate()
  })
  return (
    <instancedMesh
      frustumCulled={false}
      ref={mesh}
      args={[undefined, undefined, flows.length * 4]}
      renderOrder={24}
    >
      <cylinderGeometry args={[12, 12, 3.4, 24]} />
      <meshPhongMaterial
        color="#ffcd47"
        emissive="#89500f"
        shininess={80}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </instancedMesh>
  )
}

type Props = { room: Snapshot; reduced: boolean; route?: Trace }
export function CashMotion({ room, route, reduced, now }: Props & { now: () => number }) {
  const review = useMemo(() => route && routeFlow(room, route), [route, room.plotCount, room.terrain])
  const replayAt = useMemo(() => performance.now() + 360, [review])
  const at = room.activity?.at(-1)?.at
  const live = !route && !reduced && at !== undefined && now() - at < lifetime
  const flows = useMemo(() => (review ? [review] : live ? liveFlows(room) : []), [review, live, room])
  if (!flows.length) return null
  return (
    <>
      {review && <Path line={review} planned={route?.planned} />}
      {!reduced && !route?.planned && !room.paused && (
        <Coins flows={flows} at={review ? replayAt : at!} now={review ? () => performance.now() : now} />
      )}
      {cashTags(flows, route?.planned).map((tag, i) => (
        <CashTag key={i} tag={tag} clock={review ? undefined : { at: at!, now }} />
      ))}
    </>
  )
}

export function RoutePlan({ room, route, reduced }: Required<Props>) {
  const flow = routeFlow(room, route)
  if (!flow) return null
  const points = routePoints(flow)
  const path = 'M' + points.join(' L')
  const colour = route.planned ? '#84f7fd' : '#ffcf39'
  return (
    <g pointerEvents="none">
      <path d={path} fill="none" stroke="#172f27" strokeWidth={8} />
      <path d={path} fill="none" stroke={colour} strokeWidth={4} strokeDasharray="12 6" />
      {!reduced && !route.planned && !room.paused && (
        <circle r={8} fill="#ffcf39" stroke="#773b0b" strokeWidth={2} opacity={0}>
          <animateMotion path={path} dur="1.5s" repeatCount="2" />
          <animate attributeName="opacity" values="0;1;1;0" dur="1.5s" repeatCount="2" />
        </circle>
      )}
      {cashTags([flow], route.planned).map(({ point, fill, title, label, accent, below }) => (
        <g
          key={title}
          transform={'translate(' + point + ')' + (below ? ' translate(0,88)' : '')}
          textAnchor="middle"
          fontWeight={700}
        >
          <rect x={-60} y={-72} width={120} height={56} fill={fill} stroke="#ffedbd" strokeWidth={3} rx={9} />
          <text y={-51} fontSize={16} fill={accent}>
            {title}
          </text>
          <text y={-27} fontSize={22} fill="#fffaf0">
            {label}
          </text>
        </g>
      ))}
    </g>
  )
}
