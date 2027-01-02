import { useLayoutEffect, useRef, useState, type SVGProps } from 'react'
import { savedView, saveView } from './viewMemory'
import type { BoardMap, Point } from '@king/config'
import type { BoardProps } from '../contract'
import { plotFrame, type Search } from './navigation'

export type Viewport = { x: number; y: number; span: number }

// All generated fields are landscape or square. A square viewBox keeps
// sockets round on narrow displays, including in the WebGL fallback.
export function extent(map: BoardMap, span = map.width + 56, x = 500, y = 500): Viewport {
  return clampView({ x: 500, y: 500, span: map.width + 56 }, map.height + 56, 224, span, x, y)
}

function clampView(home: Viewport, height: number, min: number, span: number, x: number, y: number) {
  span = Math.max(min, Math.min(home.span, span))
  const bound = (value: number, centre: number, size: number) => {
    const margin = Math.max(0, (size - span) / 2)
    return centre + Math.max(-margin, Math.min(margin, value - centre))
  }
  return { x: bound(x, home.x, home.span), y: bound(y, home.y, height), span }
}

function box({ x, y, span }: Viewport) {
  return [x - span / 2, y - span / 2, span, span].join(' ')
}

export function locate(map: BoardMap, search: Search) {
  const plot = search.plot && map.plots[search.plot - 1]
  if (!plot) return extent(map)
  const site = search.siteId && map.sites.find((s) => s.id === search.siteId)
  if (site) return extent(map, 282, site.x, site.y)
  const { x, y, span } = plotFrame(plot, search.route && map.plots[search.route.to - 1])
  return extent(map, span, x, y)
}

// The controller and the desktop SVG fallback share the same bounded pan,
// zoom and gesture guard. Finder actions only move the local view.
export function usePlan(
  map: BoardMap,
  search: Search,
  view?: BoardProps['view'],
  memory = '',
  focus?: Viewport,
) {
  const initial = focus ?? locate(map, search)
  const limit = focus?.span ?? map.width + 56
  const minimum = focus ? limit / 3 : 224
  const clamp = (span: number, x: number, y: number) =>
    focus ? clampView(focus, limit, minimum, span, x, y) : extent(map, span, x, y)
  const [area, setArea] = useState(initial)
  function move(next: Viewport) {
    setArea(next)
    if (!search.move) saveView(memory, [next.span, next.x, next.y])
  }
  const drag = useRef<{ id: number; start: Point; origin: Viewport; scale: number } | null>(null)
  const moved = useRef(false)
  const full = area.span >= limit
  function zoom(direction: 'in' | 'out') {
    move(clamp(area.span * (direction === 'in' ? 0.65 : 1 / 0.65), area.x, area.y))
  }
  const previous = useRef({ search, view })
  useLayoutEffect(() => {
    drag.current = null
    if (search !== previous.current.search) move(initial)
    else {
      const stored = savedView(memory, 3)
      setArea(stored ? clamp(stored[0], stored[1], stored[2]) : initial)
    }
    previous.current.search = search
  }, [map, search, memory, focus?.x, focus?.y, focus?.span])
  useLayoutEffect(() => {
    if (view?.key === previous.current.view?.key) return
    previous.current.view = view
    if (view?.mode === 'in' || view?.mode === 'out') zoom(view.mode)
    else if (view) move(extent(map))
  }, [view?.key])
  const gestures: SVGProps<SVGSVGElement> = {
    viewBox: box(area),
    tabIndex: 0,
    style: { touchAction: full ? 'pan-y' : 'none', cursor: full ? undefined : 'grab' },
    onKeyDown(e) {
      if (e.key === '+' || e.key === '=') zoom('in')
      else if (e.key === '-') zoom('out')
      else if (e.key === 'Home') move(focus ?? extent(map))
      else {
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        if (!dx && !dy) return
        const { x, y, span } = area
        move(clamp(span, x + (dx * span) / 3, y + (dy * span) / 3))
      }
      e.preventDefault()
    },
    onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return
      moved.current = false
      const scale = e.currentTarget.getScreenCTM()?.a
      if (scale) drag.current = { id: e.pointerId, start: [e.clientX, e.clientY], origin: area, scale }
    },
    onPointerMove(e) {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dx = e.clientX - d.start[0],
        dy = e.clientY - d.start[1]
      if (!moved.current && Math.hypot(dx, dy) < 6) return
      if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId)
      moved.current = true
      if (full) return
      const { x, y, span } = d.origin
      const next = clamp(span, x - dx / d.scale, y - dy / d.scale)
      // Update one attribute during the gesture, without reconciling every socket.
      e.currentTarget.setAttribute('viewBox', box(next))
    },
    onPointerUp(e) {
      if (e.pointerId !== drag.current?.id) return
      drag.current = null
      if (moved.current) {
        const { x, y, width } = e.currentTarget.viewBox.baseVal
        move(clamp(width, x + width / 2, y + width / 2))
      }
    },
    onPointerCancel(e) {
      drag.current = null
      e.currentTarget.setAttribute('viewBox', box(area))
    },
    onClickCapture(e) {
      if (moved.current && e.detail > 0) e.stopPropagation()
    },
  }
  return { gestures, zoom, full, closest: area.span <= minimum, reset: () => move(initial) }
}
