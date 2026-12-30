import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, Group, InstancedMesh, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Site } from '@king/config'
import { plungerHeight, strikePoint } from '../plunger'
import type { Strike } from '@king/protocol'
import { table, TAU } from './mould'
import { Shade } from './Pieces'

const bodyHeight = 104
const bandHeight = 16
const capHeight = 2.8

// X braces, rails and uprights are raised mouldings on all four faces.
function braces() {
  const axis = new Vector3(0, 1, 0)
  const beams: BoxGeometry[] = []
  for (let face = 0; face < 4; face++) {
    const point = (side: number, height: number) => {
      const r = 17.5 - (5 * height) / bodyHeight
      return new Vector3(r * side, height, r).applyAxisAngle(axis, (face * TAU) / 4)
    }
    const beam = (a: Vector3, b: Vector3, thickness = 2.6) => {
      const geometry = new BoxGeometry(thickness, a.distanceTo(b) + 1, thickness)
      const direction = b.clone().sub(a).normalize()
      geometry.rotateY((face * TAU) / 4)
      geometry.applyQuaternion(new Quaternion().setFromUnitVectors(axis, direction))
      geometry.translate(...a.lerp(b, 0.5).toArray())
      beams.push(geometry)
    }
    for (let i = 0; i < 3; i++) {
      const h0 = 4 + i * 32,
        h1 = h0 + 32
      beam(point(-1, h0), point(1, h0))
      beam(point(-1, h0), point(1, h1))
      beam(point(1, h0), point(-1, h1))
    }
    beam(point(-1, 2), point(-1, 101), 3.25)
  }
  return mergeGeometries(beams)
}

function Body() {
  const truss = useMemo(braces, [])
  useEffect(() => () => truss.dispose(), [truss])
  return (
    <>
      <mesh castShadow position={[0, 52, 0]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[17.3, 24.5, 100, 4]} />
        <meshPhongMaterial color="#35212a" shininess={28} />
      </mesh>
      <mesh castShadow geometry={truss}>
        <meshPhongMaterial color="#51343a" shininess={37} specular="#51434a" />
      </mesh>
      <mesh castShadow position={[0, 2, 0]}>
        <boxGeometry args={[39, 4, 39]} />
        <meshPhongMaterial color="#4d3035" />
      </mesh>
      <mesh castShadow position={[0, 102, 0]}>
        <boxGeometry args={[28, 4, 28]} />
        <meshPhongMaterial color="#4d3035" />
      </mesh>
      <mesh castShadow position={[0, 104, 0]}>
        <cylinderGeometry args={[9.6, 9.8, 0.6, 32]} />
        <meshPhongMaterial color="#190f13" />
      </mesh>
      <mesh castShadow position={[0, -12, 0]}>
        <cylinderGeometry args={[3.35, 3.35, 26, 18]} />
        <meshPhongMaterial color="#fff0cb" />
      </mesh>
    </>
  )
}

function Plunger() {
  return (
    <>
      {['#ffca1e', '#eb342a', '#215ce8'].map((colour, i) => (
        <mesh castShadow key={colour} position={[0, (i + 0.5) * bandHeight, 0]}>
          <cylinderGeometry args={[7.4, 7.4, bandHeight, 32]} />
          <meshPhongMaterial color={colour} specular="#504748" shininess={52} />
        </mesh>
      ))}
      <mesh castShadow position={[0, bandHeight * 3 + capHeight / 2, 0]}>
        <cylinderGeometry args={[10, 10, capHeight, 32]} />
        <meshPhongMaterial color="#215ce8" specular="#504748" shininess={52} />
      </mesh>
    </>
  )
}

// Deterministic paths keep every spectator on the same frame.
const jets = Array.from({ length: 192 }, (_, i) => {
  const stream = i % 6
  const angle = stream * 2.4
  const range = stream === 0 ? 22 : 75 + 9 * stream
  return {
    time: Math.floor(i / 6) * 0.018 + stream * 0.004,
    x: Math.cos(angle) * range,
    z: Math.sin(angle) * range,
    height: 82 - 8 * stream,
    size: 3.6 + Math.sin(i * 7),
  }
})
const grit = Array.from({ length: 280 }, (_, i) => ({
  angle: i * 2.4,
  time: (i % 41) * 0.014,
  range: 47 + 32 * Math.sin(i * 7),
  height: 19 + 15 * Math.sin(i * 13),
  size: 1.3 + 0.65 * Math.sin(i * 5),
}))
const up = new Vector3(0, 1, 0)

export function Rig({
  site,
  strike,
  duration,
  now,
  onReplace,
}: {
  site: Site
  strike: Strike
  duration: number
  now: () => number
  onReplace: () => void
}) {
  const rig = useRef<Group>(null)
  const plunger = useRef<Group>(null)
  const spray = useRef<InstancedMesh>(null)
  const haze = useRef<InstancedMesh>(null)
  const shade = useRef<Group>(null)
  const dry = strike.outcome === 'dry'
  const matrix = useMemo(() => new Matrix4(), [])
  const direction = useMemo(() => new Vector3(), [])
  const rotation = useMemo(() => new Quaternion(), [])
  const replaced = useRef(false)
  useFrame(({ invalidate }) => {
    const t = (now() - strike.at) / duration
    const lift = 1 - MathUtils.smoothstep(t, 0.11, 0.33) + MathUtils.smoothstep(t, 0.75, 0.83)
    rig.current!.visible = t >= 0.11 && t < 0.83
    rig.current!.position.set(-42 * lift, 0.6 + 222 * lift, -35 * lift)
    shade.current!.scale.setScalar(1 - lift)
    plunger.current!.position.y = bodyHeight - bandHeight * (3 - plungerHeight(t, strike.outcome))

    // Ballistic droplets and spreading dust use the same clock as the
    // plunger, so a slow or rejoining screen can jump directly to its frame.
    const burst = (t - strikePoint) / (dry ? 0.29 : 0.25)
    const particles = spray.current!
    particles.visible = burst > 0 && burst < 1
    if (haze.current) haze.current.visible = particles.visible
    if (particles.visible) {
      particles.count = 0
      if (dry) {
        const cloud = haze.current!
        cloud.count = 0
        for (const grain of grit) {
          const a = (burst - grain.time) / 0.44
          if (a <= 0 || a >= 1) continue
          const r = 18 + grain.range * a
          const x = r * Math.cos(grain.angle),
            z = r * Math.sin(grain.angle)
          const size = grain.size * Math.sin(a * Math.PI)
          matrix.makeScale(size, size * 0.75, size)
          matrix.setPosition(x, 2 + grain.height * 4 * a * (1 - a), z)
          particles.setMatrixAt(particles.count++, matrix)
          // Faint overlapping puffs under the loose flecks of dirt.
          matrix.makeScale(size * 5, size * 4, size * 5)
          matrix.setPosition(x, 3 + 21 * a, z)
          cloud.setMatrixAt(cloud.count++, matrix)
        }
        cloud.instanceMatrix.needsUpdate = true
      } else {
        for (const jet of jets) {
          const a = (burst - jet.time) / 0.42
          if (a <= 0 || a >= 1) continue
          const y = jet.height * a * (5 - 6.25 * a)
          const slope = jet.height * (5 - 12.5 * a)
          direction.set(jet.x, slope, jet.z).normalize()
          rotation.setFromUnitVectors(up, direction)
          const width = jet.size * (1 - a)
          const length = width * (1.3 + Math.abs(slope) / 115)
          matrix.makeRotationFromQuaternion(rotation).scale(direction.set(width, length, width))
          matrix.setPosition(jet.x * a, y, jet.z * a)
          particles.setMatrixAt(particles.count++, matrix)
        }
      }
      particles.instanceMatrix.needsUpdate = true
    }
    if (t >= 0.81 && !replaced.current) {
      replaced.current = true
      onReplace()
    }
    if (t < 0.83) invalidate()
  })
  return (
    <group position={table(site.x, site.y)}>
      <group ref={shade}>
        <Shade width={46} depth={36} />
      </group>
      <group ref={rig} rotation={[0, -0.27, 0]}>
        <Body />
        <group ref={plunger}>
          <Plunger />
          {!dry && (
            <instancedMesh
              ref={spray}
              position={[0, 3 * bandHeight + capHeight, 0]}
              args={[undefined, undefined, jets.length]}
              frustumCulled={false}
            >
              <sphereGeometry args={[1, 12, 8]} />
              <meshPhongMaterial color="#211718" specular="#c6ae92" shininess={40} />
            </instancedMesh>
          )}
        </group>
      </group>
      {dry && (
        <group>
          <instancedMesh ref={spray} args={[undefined, undefined, grit.length]} frustumCulled={false}>
            <octahedronGeometry args={[1]} />
            <meshPhongMaterial color="#bc833e" />
          </instancedMesh>
          <instancedMesh ref={haze} args={[undefined, undefined, grit.length]} frustumCulled={false}>
            <icosahedronGeometry args={[1, 1]} />
            <meshBasicMaterial color="#ebc185" transparent depthWrite={false} opacity={0.13} />
          </instancedMesh>
        </group>
      )}
    </group>
  )
}
