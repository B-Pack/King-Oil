import { useLayoutEffect, useRef, type ComponentRef } from 'react'
import { actionFocus, focusMs } from './scene'
import { basinRadius } from './siteTargets'
import { saveView, savedView } from './viewMemory'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { suspended, contains, boardFor, type BoardMap } from '@king/config'
import type { BoardProps } from '../contract'
import { plotFrame, matches, overview, type Search } from './navigation'
import { floor, half, table } from './mould'

export const fov = 20
type Pose = { target: Vector3; eye: Vector3 }
type Flight = { start: Pose; end: Pose; time: number; kind: 'focus' | 'drill' | 'window' | 'move' }

function viewAt(target: Vector3, distance: number, elevation: number, azimuth = 0): Pose {
  const eye = new Vector3().setFromSphericalCoords(distance, Math.PI / 2 - elevation, azimuth)
  return { target, eye: eye.add(target) }
}

// Fit both projected edges and the near shoulders of the skirt without
// changing the perspective when switching between TV aspect ratios.
function frame(aspect: number, overhead: boolean, map: BoardMap) {
  const elevation = MathUtils.degToRad(overhead ? 89.98 : 62)
  const s = Math.sin(elevation),
    c = Math.cos(elevation)
  const slope = Math.tan(MathUtils.degToRad(fov / 2)) * 0.943
  if (map.expanded) {
    // Fit the longer of the two rectangular dimensions, including the
    // case lip and raised title. Preserve the scale of pieces up close.
    const side = map.width / 2 + 42,
      depth = map.height / 2 + 66
    const distance = Math.max(side / (slope * aspect), (depth * s + 58 * c) / slope) + depth * c + 24
    return viewAt(new Vector3(0, -15, -12), distance, elevation)
  }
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
  room,
  followBots = true,
  review,
  target: selection,
  search,
  view,
  onSelect,
  animation,
  reduced,
  duration,
  now,
  started,
  viewScope,
}: BoardProps & { started: number; search: Search }) {
  const map = boardFor(room)
  const { width, height, plots, sites } = map
  const key = viewScope ? viewScope + ':3d' : ''
  const lastView = useRef(view.key)
  const manual = useRef(false)
  const following =
    followBots &&
    !review &&
    !reduced &&
    !room?.paused &&
    !room?.skipping &&
    !selection &&
    !search.plot &&
    search.filter === 'all'
  const move = following ? actionFocus(room) : undefined
  const computerDrill = !!animation && room?.seats.some((s) => s.id === animation.seatId && s.bot)
  const showDrill = !computerDrill || (following && room?.botSpeed !== 'fast')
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
  function remember({ target, eye }: Pose) {
    saveView(key, [...target.toArray(), ...eye.toArray()])
  }
  useLayoutEffect(() => {
    const control = controls.current!
    flight.current = null
    // Toolbar commands are one-shot events. A remount or resize must
    // restore the player's last camera, not replay the last zoom button.
    const requested = view.key !== lastView.current
    lastView.current = view.key
    const saved = savedView(key, 6)
    if (
      !requested &&
      saved &&
      Math.abs(saved[0]) <= width / 2 &&
      Math.abs(saved[2]) <= height / 2 &&
      Math.abs(saved[1]) < 200 &&
      saved[4] > saved[1]
    ) {
      applyPose({ target: new Vector3().fromArray(saved), eye: new Vector3().fromArray(saved, 3) })
    } else if (requested && (view.mode === 'in' || view.mode === 'out')) {
      const { eye, target } = pose()
      eye
        .sub(target)
        .multiplyScalar(view.mode === 'in' ? 0.78 : 1 / 0.78)
        .add(target)
      applyPose({ target, eye })
    } else {
      applyPose(frame(aspect, requested && view.mode === 'overhead', map))
    }
    if (requested) remember(pose())
    // Keep panning anchored to the table even when zoomed in.
    function clamp() {
      const { x, z } = control.target
      const dx = MathUtils.clamp(x, -width / 2, width / 2) - x,
        dz = MathUtils.clamp(z, -height / 2, height / 2) - z
      control.target.x += dx
      control.target.z += dz
      camera.position.x += dx
      camera.position.z += dz
    }
    control.addEventListener('change', clamp)
    return () => control.removeEventListener('change', clamp)
  }, [aspect, view.key, map, key])

  // Looking up a plot is entirely local. It never selects a property for
  // purchase or changes the public preview on the host's table.
  const lastSearch = useRef<Search | undefined>(undefined)
  useLayoutEffect(() => {
    if (lastSearch.current === search) return
    lastSearch.current = search
    // The camera toolbar just applied its own pose on reset or overhead.
    if (search === overview) return
    flight.current = null
    const target = search.plot && plots[search.plot - 1]
    const site = search.siteId && sites.find((s) => s.id === search.siteId)
    const parcel = target && plotFrame(target, search.route && plots[search.route.to - 1])
    const end = parcel
      ? viewAt(
          new Vector3(...(site ? table(site.x, site.y, 18) : table(parcel.x, parcel.y))),
          (site ? 880 : parcel.span * 3.15) / Math.min(1, aspect),
          1.2,
        )
      : frame(aspect, false, map)
    if (!search.move) remember(end)
    if (reduced) applyPose(end)
    else flight.current = { kind: 'focus', start: pose(), end, time: performance.now() }
    invalidate()
  }, [search])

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
    if (!move || manual.current || flight.current || now() - move.at > focusMs * 0.32) return
    const distance = Math.max(530, (move.span * 3.25) / Math.min(1, aspect))
    const start = pose()
    // Keep the user's bearing. The target and eye move together, returning
    // to the untouched view before the next normal-speed computer action.
    const origin = start.eye.clone().sub(start.target)
    flight.current = {
      kind: 'move',
      time: move.at,
      start,
      end: viewAt(new Vector3(...table(move.x, move.y, 12)), distance, 1.06, Math.atan2(origin.x, origin.z)),
    }
    invalidate()
    return () => {
      if (flight.current?.kind === 'move') {
        applyPose(flight.current.start)
        flight.current = null
      }
    }
  }, [move?.at])
  useLayoutEffect(() => {
    if (!showDrill || manual.current) return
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
  }, [animation?.at, reduced, showDrill])
  useFrame(() => {
    const current = flight.current
    if (!current) return
    const { start, end, time, kind } = current
    const t =
      kind === 'drill' || kind === 'move'
        ? (now() - time) / (kind === 'move' ? focusMs : duration)
        : (performance.now() - time) / (kind === 'window' ? 2700 : 360)
    const weight =
      kind === 'move'
        ? MathUtils.smoothstep(t, 0, 0.26) * (1 - MathUtils.smoothstep(t, 0.72, 1))
        : kind === 'drill'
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
      remember({ eye, target })
      if (reduced) applyPose({ eye, target })
      else flight.current = { kind: 'focus', start, end: { eye, target }, time: performance.now() }
      invalidate()
      previous.current.time = 0
      return
    }
    previous.current = { time: performance.now(), x: event.clientX, y: event.clientY }
    const radius = map.highlands ? basinRadius : 14
    const site = sites.find((p) => Math.hypot(p.x - x, p.y - y) < radius)
    const plot = plots.find((p) => contains(p.polygon, [x, y]))
    if (room && plot && !matches(room, plot.id, search.filter)) return
    if (site && room?.phase === 'drill' && suspended(room, site.region)) return
    onSelect(site ? { plot: site.plot, siteId: site.id } : plot ? { plot: plot.id } : null)
  }

  return (
    <>
      <OrbitControls
        ref={controls}
        enableDamping={map.expanded && !reduced}
        dampingFactor={0.18}
        minDistance={440}
        maxDistance={Math.max(4400, frame(aspect, false, map).eye.length() * 1.42)}
        maxPolarAngle={Math.PI / 2 - 0.085}
        screenSpacePanning={false}
        onEnd={() => {
          manual.current = false
          remember(pose())
        }}
        onStart={() => {
          manual.current = true
          flight.current = null
        }}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} onClick={tap} visible={false}>
        <planeGeometry args={[width, height]} />
      </mesh>
    </>
  )
}
