import { useLayoutEffect, useRef, useState, type SVGProps } from 'react'
import type { BoardMap, Point } from '@king/config'
import type { BoardProps } from '../contract'
import type { Search } from './Finder'

export type Viewport = { x: number; y: number; span: number }

// All generated fields are landscape or square. A square viewBox keeps
// sockets round on narrow displays, including in the WebGL fallback.
export function extent(map: BoardMap, span = map.width + 56, x = 500, y = 500): Viewport {
  span = Math.max(224, Math.min(map.width + 56, span))
  const bound = (value: number, size: number) => {
    const margin = Math.max(0, (size + 56 - span) / 2)
    return 500 + Math.max(-margin, Math.min(margin, value - 500))
  }
  return { x: bound(x, map.width), y: bound(y, map.height), span }
}

function box({ x, y, span }: Viewport) {
  return [x - span / 2, y - span / 2, span, span].join(' ')
}

function locate(map: BoardMap, search: Search) {
  const plot = search.plot && map.plots[search.plot - 1]
  if (!plot) return extent(map)
  const [x, y] = plot.label
  return extent(map, map.highlands ? 432 : 282, x + 42, y + 63)
}

// The controller and the desktop SVG fallback share the same bounded pan,
// zoom and gesture guard. Finder actions only move the local view.
export function usePlan(map: BoardMap, search: Search, view?: BoardProps['view']) {
  const [area, move] = useState(() => locate(map, search))
  const drag = useRef<{ id: number; start: Point; origin: Viewport; scale: number } | null>(null)
  const moved = useRef(false)
  const full = area.span >= map.width + 56
  function zoom(direction: 'in' | 'out') {
    move(({ x, y, span }) => extent(map, span * (direction === 'in' ? 0.65 : 1 / 0.65), x, y))
  }
  useLayoutEffect(() => {
    drag.current = null
    move(locate(map, search))
  }, [map, search])
  useLayoutEffect(() => {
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
      else if (e.key === 'Home') move(extent(map))
      else {
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        if (!dx && !dy) return
        move(({ x, y, span }) => extent(map, span, x + (dx * span) / 3, y + (dy * span) / 3))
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
      const next = extent(map, span, x - dx / d.scale, y - dy / d.scale)
      // Update one attribute during the gesture, without reconciling every socket.
      e.currentTarget.setAttribute('viewBox', box(next))
    },
    onPointerUp(e) {
      if (e.pointerId !== drag.current?.id) return
      drag.current = null
      if (moved.current) {
        const { x, y, width } = e.currentTarget.viewBox.baseVal
        move(extent(map, width, x + width / 2, y + width / 2))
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
  return { gestures, zoom, full, closest: area.span <= 224 }
}
