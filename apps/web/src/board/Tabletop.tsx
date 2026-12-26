import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  SRGBColorSpace,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sites, rim, type BoardMap } from '@king/config'
import { makeArt } from './art'
import { cover, floor, insert, shell, table, TAU, wellSocket } from './mould'

function texture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
function canvas(size: number) {
  const surface = document.createElement('canvas')
  surface.width = surface.height = size
  return surface.getContext('2d')!
}

function contact() {
  const ctx = canvas(1024)
  ctx.scale(1024 / 1230, 1024 / 1230)
  for (const [dx, dz, spread, opacity] of [
    [15, 22, 38, 0.62],
    [2, 4, 12, 0.89],
  ]) {
    ctx.fillStyle = `rgba(17,9,3,${opacity})`
    ctx.filter = `blur(${spread}px)`
    ctx.beginPath()
    ctx.roundRect(125 + dx, 125 + dz, 980, 980, 94)
    ctx.fill()
  }
  return texture(ctx.canvas)
}

function print() {
  const field = makeArt()
  const ctx = field.getContext('2d')!
  ctx.save()
  const scale = field.width / 1000
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  // Bake the static occlusion into the paper. The sockets remain holes
  // through the triangulated plate, with separate inset plastic walls.
  for (const [blur, alpha] of [
    [12, 0.49],
    [3, 0.65],
  ]) {
    ctx.fillStyle = `rgba(23,25,9,${alpha})`
    ctx.filter = `blur(${blur * scale}px)`
    ctx.beginPath()
    ctx.rect(0, 0, 1000, 1000)
    ctx.moveTo(...rim[0])
    rim.slice(1).forEach((p) => ctx.lineTo(...p))
    ctx.closePath()
    ctx.fill('evenodd')
    ctx.beginPath()
    ctx.roundRect(396 + blur * 0.43, 396 + blur * 0.6, 208, 208, 54)
    ctx.fill()
  }
  ctx.filter = 'none'
  for (const { x, y } of sites) {
    const grad = ctx.createRadialGradient(x, y, 5, x, y, 9)
    grad.addColorStop(0, '#3d270aa8')
    grad.addColorStop(1, '#74470800')
    ctx.fillStyle = grad
    ctx.fillRect(x - 10, y - 10, 20, 20)
  }
  ctx.restore()
  return texture(field)
}

function title() {
  const ctx = canvas(768)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 208px Georgia, serif'
  ctx.lineJoin = 'round'
  for (const [word, y] of [
    ['KING', 245],
    ['OIL', 518],
  ] as const) {
    ctx.lineWidth = 20
    ctx.strokeStyle = '#0d3021'
    ctx.strokeText(word, 384, y + 4, 620)
    ctx.lineWidth = 14
    ctx.strokeStyle = '#f3f1df'
    ctx.strokeText(word, 384, y, 620)
    ctx.fillStyle = '#125339'
    ctx.fillText(word, 384, y, 620)
  }
  return texture(ctx.canvas)
}

export function Sockets({ sites: socketsOnMap = sites }: { sites?: BoardMap['sites'] }) {
  const sockets = useRef<InstancedMesh>(null)
  const socket = useMemo(wellSocket, [])
  useEffect(() => () => socket.dispose(), [socket])
  useLayoutEffect(() => {
    const mesh = sockets.current!
    socketsOnMap.forEach(({ x, y }, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(...table(x, y))))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [socketsOnMap])
  return (
    <instancedMesh ref={sockets} args={[socket, undefined, socketsOnMap.length]}>
      <meshPhongMaterial vertexColors specular="#100e0c" />
    </instancedMesh>
  )
}

const plastic = { color: '#135238', shininess: 68, specular: '#26332e' }
const housing = { color: '#0f6346', shininess: 60, specular: '#26312b' }
export function Lights({ limit = 725 }: { limit?: number }) {
  return (
    <>
      <hemisphereLight args={['#fffdf5', '#deb083', 1.42]} />
      <directionalLight
        position={[-600, 1080, 360]}
        intensity={1.65}
        color="#fff3dc"
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.5}
        shadow-camera-left={-limit}
        shadow-camera-right={limit}
        shadow-camera-top={limit}
        shadow-camera-bottom={-limit}
        shadow-camera-near={Math.max(12, 975 - limit)}
        shadow-camera-far={1375 + limit}
      />
      <directionalLight position={[450, 400, -580]} intensity={1.02} color="#dceeff" />
    </>
  )
}

export const Tabletop = memo(function Tabletop() {
  const parts = useMemo(
    () => ({
      art: print(),
      shell: shell(),
      insert: insert(),
      cover: cover(),
      logo: title(),
      shadow: contact(),
    }),
    [],
  )
  useEffect(() => () => Object.values(parts).forEach((obj) => obj.dispose()), [parts])

  return (
    <>
      <Lights />
      <mesh position={[0, floor - 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1230, 1230]} />
        <meshBasicMaterial map={parts.shadow} transparent depthWrite={false} />
      </mesh>
      <mesh receiveShadow geometry={parts.shell}>
        <meshPhongMaterial {...plastic} vertexColors />
      </mesh>
      <mesh receiveShadow geometry={parts.insert}>
        <meshLambertMaterial map={parts.art} />
      </mesh>
      <Sockets />
      <mesh receiveShadow castShadow geometry={parts.cover}>
        <meshPhongMaterial {...housing} vertexColors />
      </mesh>
      <mesh position={[0, 28.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[168, 168]} />
        <meshBasicMaterial map={parts.logo} transparent depthWrite={false} />
      </mesh>
    </>
  )
})

// Cosmetic only. All three rims start at fixed angles. No data from the
// geological model enters the renderer, even during the cutaway animation.
export function DiscWindow({ started, reduced }: { started: number; reduced: boolean }) {
  const invalidate = useThree((s) => s.invalidate)
  const discs = useRef<Group>(null)
  const rail = useMemo(() => new RoundedBoxGeometry(322, 8, 22, 2, 2), [])
  const stile = useMemo(() => new RoundedBoxGeometry(16, 65, 22, 2, 2), [])
  const grips = useMemo(
    () =>
      mergeGeometries(
        Array.from({ length: 12 }, (_, j) =>
          new CylinderGeometry(7, 7, 14, 16).translate(0, 0, 476).rotateY((j * TAU) / 12),
        ),
      ),
    [],
  )
  useEffect(
    () => () => {
      rail.dispose()
      stile.dispose()
      grips.dispose()
    },
    [rail, stile, grips],
  )
  useFrame(() => {
    const t = reduced ? 1 : Math.min(1, (performance.now() - started) / 2250)
    discs.current!.children.forEach((disc, i) => {
      const f = Math.min(1, t / (0.72 + 0.14 * i))
      disc.rotation.y = (i - 1) * 0.108 + (i === 1 ? -1 : 1) * TAU * (1 - f) ** 2
    })
    if (t < 1) invalidate()
  })
  return (
    <>
      <mesh position={[0, -36, 420]}>
        <planeGeometry args={[350, 82]} />
        <meshBasicMaterial color="#080b0a" />
      </mesh>
      {[-7, -64].map((y) => (
        <mesh key={y} geometry={rail} position={[0, y, 486]}>
          <meshPhongMaterial {...plastic} />
        </mesh>
      ))}
      {[-153, 153].map((x) => (
        <mesh key={x} geometry={stile} position={[x, -35, 486]}>
          <meshPhongMaterial {...plastic} />
        </mesh>
      ))}
      <group ref={discs}>
        {[0, 1, 2].map((i) => (
          <group key={i} position={[0, -19 - i * 16, 0]}>
            <mesh>
              <cylinderGeometry args={[476, 476, 13, 196, 1, true]} />
              <meshPhongMaterial color="#353237" emissive="#13151a" shininess={50} side={DoubleSide} />
            </mesh>
            <mesh geometry={grips}>
              <meshPhongMaterial color="#4f4d53" specular="#595353" />
            </mesh>
            <mesh position={[0, 4, 0]}>
              <cylinderGeometry args={[478, 478, 1.4, 196, 1, true]} />
              <meshPhongMaterial color="#626061" />
            </mesh>
          </group>
        ))}
      </group>
    </>
  )
}
