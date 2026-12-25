import { useLayoutEffect, useRef, type ComponentRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { contains, plots, sites } from '@king/config'
import type { BoardProps } from '../contract'
import { floor, half, table } from './mould'

export const fov = 20
type Pose = { target: Vector3; eye: Vector3 }
type Flight = { start: Pose; end: Pose; time: number; kind: 'focus' | 'drill' | 'window' }

function viewAt(target: Vector3, distance: number, elevation: number, azimuth = 0): Pose {
  const eye = new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, azimuth)
  return { target, eye: eye.add(target) }
}

// Fit both projected edges and the near shoulders of the skirt without
// changing the perspective when switching between TV aspect ratios.
function frame(aspect: number, overhead: boolean) {
  const elevation = MathUtils.degToRad(overhead ? 89.98 : 62)
  const s = Math.sin(elevation),
    c = Math.cos(elevation)
  const slope = Math.tan(MathUtils.degToRad(fov / 2)) * 0.943
  const farY = 497 * s + 42 * c,
    nearY = -497 * s + floor * c
  const farZ = -497 * c + 42 * s,
    nearZ = 497 * c + floor * s
  const distance = Math.max(
    ((farY - nearY) / slope + farZ + nearZ) / 2,
    497 / (slope * aspect) + 419 * c + 35 * s,
  )
  const offset = (farY + nearY + (farZ - nearZ) * slope) / 2
  return viewAt(new Vector3(0, offset * c, -offset * s), distance, elevation)
}

export function Camera({
  view,
  onSelect,
  animation,
  reduced,
  duration,
  now,
  started,
}: BoardProps & { started: number }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, size, invalidate, gl } = useThree()
  const flight = useRef<Flight | null>(null)
  const previous = useRef({ time: 0, x: 0, y: 0 })
  // Keep the optical centre on the play area even as a close-up fills the TV.
  const guide = gl.domElement.closest('.viewport')?.getBoundingClientRect()
  const aspect = guide ? guide.width / guide.height : size.width / size.height
  useLayoutEffect(() => {
    if (!guide || !(camera instanceof PerspectiveCamera)) return
    const canvas = gl.domElement.getBoundingClientRect()
    camera.setViewOffset(
      guide.width,
      guide.height,
      canvas.left - guide.left,
      canvas.top - guide.top,
      size.width,
      size.height,
    )
    invalidate()
  }, [camera, gl, size, guide?.left, guide?.top, guide?.width, guide?.height])
  const pose = (): Pose => ({ target: controls.current!.target.clone(), eye: camera.position.clone() })
  function applyPose(p: Pose) {
    if (!controls.current) return
    camera.position.copy(p.eye)
    controls.current!.target.copy(p.target)
    controls.current!.update()
    invalidate()
  }
  useLayoutEffect(() => {
    const control = controls.current!
    flight.current = null
    if (view.mode === 'in' || view.mode === 'out') {
      const { eye, target } = pose()
      eye
        .sub(target)
        .multiplyScalar(view.mode === 'in' ? 0.78 : 1 / 0.78)
        .add(target)
      applyPose({ target, eye })
    } else {
      applyPose(frame(aspect, view.mode === 'overhead'))
    }
    // Keep panning anchored to the table even when zoomed in.
    function clamp() {
      const { x, z } = control.target
      const dx = MathUtils.clamp(x, -500, 500) - x,
        dz = MathUtils.clamp(z, -500, 500) - z
      control.target.x += dx
      control.target.z += dz
      camera.position.x += dx
      camera.position.z += dz
    }
    control.addEventListener('change', clamp)
    return () => control.removeEventListener('change', clamp)
  }, [aspect, view.key])

  // Input immediately releases automated control. An untouched camera
  // returns exactly to its previous position, including on animation skip.
  useLayoutEffect(() => {
    if (!started || reduced) return
    flight.current = {
      start: pose(),
      end: viewAt(new Vector3(0, -31, 482), Math.max(640, 1100 / aspect), 0.14),
      time: started,
      kind: 'window',
    }
    invalidate()
    return () => {
      if (flight.current?.kind === 'window') {
        applyPose(flight.current.start)
        flight.current = null
      }
    }
  }, [started, reduced])
  useLayoutEffect(() => {
    const location = sites.find((s) => s.id === animation?.siteId)
    if (!animation || !location || reduced) return
    const dry = animation.outcome === 'dry'
    const point = new Vector3(...table(location.x, location.y, dry ? 65 : 107))
    flight.current = {
      start: pose(),
      end: viewAt(point, Math.max(dry ? 695 : 850, 480 / aspect), 0.48, 0.24),
      time: animation.at,
      kind: 'drill',
    }
    invalidate()
    return () => {
      if (flight.current?.kind === 'drill') {
        applyPose(flight.current.start)
        flight.current = null
      }
    }
  }, [animation?.at, reduced])
  useFrame(() => {
    const current = flight.current
    if (!current) return
    const { start, end, time, kind } = current
    const t =
      kind === 'drill'
        ? (now() - time) / duration
        : (performance.now() - time) / (kind === 'window' ? 2700 : 360)
    const weight =
      kind === 'drill'
        ? MathUtils.smoothstep(t, 0, 0.22) * (1 - MathUtils.smoothstep(t, 0.81, 1))
        : kind === 'window'
          ? MathUtils.smoothstep(t, 0, 0.19) * (1 - MathUtils.smoothstep(t, 0.77, 1))
          : MathUtils.smoothstep(t, 0, 1)
    applyPose({
      eye: start.eye.clone().lerp(end.eye, weight),
      target: start.target.clone().lerp(end.target, weight),
    })
    if (t >= 1) flight.current = null
  })

  function tap(event: ThreeEvent<MouseEvent>) {
    if (event.delta > 5) return
    const x = event.point.x + half,
      y = event.point.z + half
    const last = previous.current
    if (
      performance.now() - last.time < 350 &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) < 24
    ) {
      const start = pose()
      const target = event.point.clone()
      const eye = start.eye.clone().sub(start.target).setLength(920).add(target)
      if (reduced) applyPose({ eye, target })
      else flight.current = { kind: 'focus', start, end: { eye, target }, time: performance.now() }
      invalidate()
      previous.current.time = 0
      return
    }
    previous.current = { time: performance.now(), x: event.clientX, y: event.clientY }
    const site = sites.find((p) => Math.hypot(p.x - x, p.y - y) < 14)
    const plot = plots.find((p) => contains(p.polygon, [x, y]))
    onSelect(site ? { plot: site.plot, siteId: site.id } : plot ? { plot: plot.id } : null)
  }

  return (
    <>
      <OrbitControls
        ref={controls}
        enableDamping={false}
        minDistance={440}
        maxDistance={Math.max(4400, frame(aspect, false).eye.length() * 1.42)}
        maxPolarAngle={Math.PI / 2 - 0.085}
        screenSpacePanning={false}
        onStart={() => {
          flight.current = null
        }}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} onClick={tap} visible={false}>
        <planeGeometry args={[1000, 1000]} />
      </mesh>
    </>
  )
}
