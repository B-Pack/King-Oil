import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, Group, InstancedMesh, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bands, type Site } from '@king/config'
import type { Strike } from '@king/protocol'
import { table, TAU } from './mould'
import { Shade } from './Pieces'

const bodyHeight = 104
const bandHeight = 16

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
      <mesh position={[0, 52, 0]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[17.3, 24.5, 100, 4]} />
        <meshPhongMaterial color="#35212a" shininess={28} />
      </mesh>
      <mesh geometry={truss}>
        <meshPhongMaterial color="#51343a" shininess={37} specular="#51434a" />
      </mesh>
      <mesh position={[0, 2, 0]}>
        <boxGeometry args={[39, 4, 39]} />
        <meshPhongMaterial color="#4d3035" />
      </mesh>
      <mesh position={[0, 102, 0]}>
        <boxGeometry args={[28, 4, 28]} />
        <meshPhongMaterial color="#4d3035" />
      </mesh>
      <mesh position={[0, 104, 0]}>
        <cylinderGeometry args={[9.6, 9.8, 0.6, 32]} />
        <meshPhongMaterial color="#190f13" />
      </mesh>
      <mesh position={[0, -12, 0]}>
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
        <mesh key={colour} position={[0, (i + 0.5) * bandHeight, 0]}>
          <cylinderGeometry args={[7.4, 7.4, bandHeight, 32]} />
          <meshPhongMaterial color={colour} specular="#504748" shininess={52} />
        </mesh>
      ))}
      <mesh position={[0, bandHeight * 3 + 1.4, 0]}>
        <cylinderGeometry args={[10, 10, 2.8, 32]} />
        <meshPhongMaterial color="#215ce8" specular="#504748" shininess={52} />
      </mesh>
    </>
  )
}

const drops = Array.from({ length: 48 }, (_, i) => ({
  angle: i * 2.4,
  time: i * 0.0125,
  speed: 1 + 0.17 * Math.sin(i * 7),
  size: 1.8 + 1.25 * (i % 3),
}))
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
  const shade = useRef<Group>(null)
  const dry = strike.outcome === 'dry'
  const matrix = useMemo(() => new Matrix4(), [])
  const replaced = useRef(false)
  useFrame(({ invalidate }) => {
    const t = (now() - strike.at) / duration
    const lift = 1 - MathUtils.smoothstep(t, 0.11, 0.33) + MathUtils.smoothstep(t, 0.75, 0.83)
    rig.current!.visible = t >= 0.11 && t < 0.83
    rig.current!.position.set(-42 * lift, 0.6 + 222 * lift, -35 * lift)
    shade.current!.scale.setScalar(1 - lift)
    plunger.current!.position.y =
      bodyHeight - bandHeight * (3 - bands[strike.outcome]) * MathUtils.smoothstep(t, 0.33, 0.5)

    // Ballistic droplets and spreading dust use the same clock as the
    // plunger, so a slow or rejoining screen can jump directly to its frame.
    const burst = (t - 0.5) / 0.29
    const particles = spray.current!
    particles.visible = burst > 0 && burst < 1
    if (particles.visible) {
      drops.forEach(({ angle, time, speed, size }, i) => {
        const age = MathUtils.clamp((burst - time) / 0.41, 0, 1)
        const scale =
          size *
          (dry
            ? Math.sin(age * Math.PI)
            : MathUtils.smoothstep(age, 0, 0.08) * (1 - age * 0.6) * (1 - MathUtils.smoothstep(age, 0.86, 1)))
        const height = dry ? 40 * age : 420 * speed * age * (1 - age)
        const spread = (dry ? 50 : 30) * age
        const x = 20 + age * 55 + spread * Math.sin(angle)
        const z = spread * Math.cos(angle)
        const width = dry ? scale * 2.6 : scale * 0.8
        matrix.makeScale(width, dry ? width : scale * (1.5 + Math.abs(age - 0.5)), width)
        matrix.setPosition(x, height, z)
        particles.setMatrixAt(i, matrix)
      })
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
        </group>
      </group>
      <instancedMesh ref={spray} args={[undefined, undefined, drops.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshPhongMaterial
          color={dry ? '#c99954' : '#221a18'}
          specular={dry ? '#463924' : '#a99573'}
          transparent={dry}
          depthWrite={!dry}
          opacity={dry ? 0.56 : 1}
        />
      </instancedMesh>
    </group>
  )
}
