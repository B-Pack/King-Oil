import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, DoubleSide, MathUtils, MeshBasicMaterial, Sprite, SRGBColorSpace, Group } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { colours, type Plot } from '@king/config'
import type { Seat } from '@king/protocol'
import { inkOn } from '../PlayerKey'
import { emblems } from '../CompanyLogo'
import { table, plotShape } from './mould'
import { focusMs } from './scene'

type Clock = { at: number; now: () => number }

// A temporary deed marker. The tip points at the printed plot number even
// while the table rotates. The normal ownership pieces stay underneath it.
function certificate(name: string, colour: Seat['colour'], mark: Seat['mark'], plot: number) {
  const sheet = document.createElement('canvas')
  sheet.width = 640
  sheet.height = 200
  const ink = sheet.getContext('2d')!
  ink.fillStyle = '#123d31'
  ink.beginPath()
  ink.roundRect(4, 4, 632, 159, 20)
  ink.fill()
  ink.strokeStyle = '#f7d48b'
  ink.lineWidth = 6
  ink.stroke()
  ink.beginPath()
  ink.moveTo(285, 159)
  ink.lineTo(320, 200)
  ink.lineTo(355, 159)
  ink.fill()
  ink.fillStyle = colours[colour]
  ink.beginPath()
  ink.arc(86, 83, 56, 0, 2 * Math.PI)
  ink.fill()
  ink.lineWidth = 4
  ink.stroke()
  ink.save()
  ink.translate(44, 41)
  ink.scale(3.5, 3.5)
  ink.lineWidth = 2
  ink.lineJoin = 'round'
  ink.lineCap = 'round'
  ink.strokeStyle = inkOn(colour)
  ink.stroke(new Path2D(emblems[mark ?? 'derrick']))
  ink.restore()
  ink.fillStyle = '#f7d48b'
  ink.font = 'bold 34px sans-serif'
  ink.fillText('PLOT ' + plot + '  •  SOLD', 166, 64)
  ink.fillStyle = '#fff8dc'
  ink.font = 'bold 52px Georgia, serif'
  ink.fillText(name, 166, 123, 441)
  const texture = new CanvasTexture(sheet)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function FieldStamp({ plot, seat, at, now }: Clock & { plot: Plot; seat: Seat }) {
  const sprite = useRef<Sprite>(null)
  const name = seat.company || seat.name
  const image = useMemo(
    () => certificate(name, seat.colour, seat.mark, plot.id),
    [name, seat.colour, seat.mark, plot.id],
  )
  useEffect(() => () => image.dispose(), [image])
  useFrame(({ invalidate, size }) => {
    const sign = sprite.current!
    const t = (now() - at) / focusMs
    sign.visible = t >= 0 && t < 1
    if (t >= 1) return
    const enter = MathUtils.smoothstep(t, 0.05, 0.25)
    const exit = MathUtils.smoothstep(t, 0.78, 1)
    const width = Math.min(0.089, (0.16 * size.width) / size.height)
    const scale = width * (0.82 + 0.18 * enter + 0.055 * Math.sin(enter * Math.PI))
    sign.scale.set(scale, scale / 3.2, 1)
    sign.position.y = 8 + 38 * (1 - enter) + exit * 20
    sign.material.opacity = enter * (1 - exit)
    invalidate()
  })
  return (
    <sprite position={table(...plot.label)} center={[0.5, 0]} ref={sprite} renderOrder={20}>
      <spriteMaterial map={image} sizeAttenuation={false} depthTest={false} depthWrite={false} transparent />
    </sprite>
  )
}

// Flash all assets of the failed company in one draw call, including on
// the largest map. An auction may finish before this animation does.
export function LotWash({ plots, ids, at, now }: Clock & { plots: readonly Plot[]; ids: number[] }) {
  const material = useRef<MeshBasicMaterial>(null)
  const geometry = useMemo(() => {
    if (!ids.length) return null
    const patches = ids.map((id) => plotShape(plots[id - 1].polygon))
    const joined = mergeGeometries(patches)
    patches.forEach((p) => p.dispose())
    return joined
  }, [plots, ids])
  useEffect(() => () => geometry?.dispose(), [geometry])
  useFrame(({ invalidate }) => {
    if (!material.current) return
    const t = MathUtils.clamp((now() - at) / 2500, 0, 1)
    material.current.opacity =
      (0.22 + 0.26 * Math.sin(t * Math.PI * 2) ** 2) * (1 - MathUtils.smoothstep(t, 0.72, 1))
    if (t < 1) invalidate()
  })
  if (!geometry) return null
  return (
    <mesh geometry={geometry} position={[0, 0.65, 0]}>
      <meshBasicMaterial ref={material} color="#d7471a" transparent side={DoubleSide} depthWrite={false} />
    </mesh>
  )
}

export function Beacon({ x, y, at, now }: Clock & { x: number; y: number }) {
  const rings = useRef<Group>(null)
  useFrame(({ invalidate }) => {
    const t = (now() - at) / 1700
    const g = rings.current!
    g.visible = t >= 0 && t < 1
    if (t >= 1) return
    g.scale.setScalar((1 + 0.7 * Math.sin(2 * Math.PI * t) ** 2) * (1 - MathUtils.smoothstep(t, 0.85, 1)))
    invalidate()
  })
  return (
    <group ref={rings} position={table(x, y, 2)} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[13, 19, 40]} />
        <meshBasicMaterial color="#3d2918" />
      </mesh>
      <mesh position={[0, 0, 0.2]}>
        <ringGeometry args={[14, 18, 40]} />
        <meshBasicMaterial color="#ffcf33" />
      </mesh>
    </group>
  )
}
