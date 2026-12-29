import { useEffect, useState } from 'react'
import { LocateFixed, MapPinned, Minus, Plus } from 'lucide-react'
import { boardFor, owner } from '@king/config'
import type { Seat, Snapshot } from '@king/protocol'
import { marks } from '../PlayerKey'
import './finder.css'
import { RegionsToggle } from './Regions'

type Chart = Pick<Snapshot, 'plotCount' | 'closed'> & {
  seats: (Pick<Seat, 'id' | 'plots' | 'colour'> & Partial<Pick<Seat, 'name'>>)[]
}
export type Search = { filter: string; plot?: number; siteId?: string }
export const overview: Search = { filter: 'all' }
export function matches(room: Chart, plot: number, filter: string) {
  if (filter === 'all') return true
  const player = owner(room, plot)
  if (filter === 'vacant') return !player && !room.closed.includes(plot)
  if (filter === 'held') return !!player
  return filter === 'closed' ? room.closed.includes(plot) : player?.id === filter
}

export function useSearch(room: Chart | null) {
  const [search, change] = useState(overview)
  const { plot, filter } = search
  useEffect(() => {
    if (!room) change(overview)
    else if (plot && (plot > boardFor(room).plots.length || !matches(room, plot, filter))) change({ filter })
    else if (
      !['all', 'vacant', 'held', 'closed'].includes(filter) &&
      !room.seats.some((s) => s.id === filter)
    )
      change(overview)
  }, [room, plot, filter])
  return [search, change] as const
}

export function Finder({
  room,
  search,
  change,
  floating = false,
  plan,
}: {
  room: Chart
  search: Search
  change: (value: Search) => void
  floating?: boolean
  plan?: { full: boolean; closest: boolean; zoom: (direction: 'in' | 'out') => void }
}) {
  const candidates = boardFor(room).plots.filter((p) => matches(room, p.id, search.filter))
  const controls = (
    <div className={plan ? 'plot-finder plot-zoom' : 'plot-finder'}>
      <select
        aria-label="Filter by ownership"
        value={search.filter}
        onChange={(e) => {
          const filter = e.target.value
          const owned = room.seats.find((s) => s.id === filter)?.plots
          change({ filter, plot: owned?.length === 1 ? owned[0] : undefined })
        }}
      >
        <option value="all">All plots</option>
        <option value="vacant">{plan ? 'Vacant' : 'Unowned'}</option>
        <option value="held">Owned</option>
        <option value="closed">Closed</option>
        {room.seats.map((s, i) => (
          <option key={s.id} value={s.id}>
            {marks[s.colour]} {s.name ?? 'Player ' + (i + 1)} ({s.plots.length})
          </option>
        ))}
      </select>
      <select
        aria-label="Zoom to property"
        disabled={!candidates.length}
        value={search.plot ?? ''}
        onChange={(e) => {
          change({ filter: search.filter, plot: Number(e.target.value) || undefined })
          e.currentTarget.closest('details.plot-float')?.removeAttribute('open')
        }}
      >
        <option value="">
          {candidates.length ? (plan ? 'Plot' : 'Jump to plot') : plan ? 'None' : 'No matches'}
        </option>
        {candidates.map((p) => {
          const holder = owner(room, p.id)
          if (plan && p.id === search.plot)
            return (
              <option key={p.id} value={p.id}>
                #{p.id}
              </option>
            )
          return (
            <option key={p.id} value={p.id}>
              #{p.id} ·{' '}
              {room.closed.includes(p.id)
                ? 'Closed'
                : holder
                  ? marks[holder.colour] + ' ' + (holder.name ?? 'Owned')
                  : '$' + p.price.toLocaleString('en-US')}
            </option>
          )
        })}
      </select>
      {plan && (
        <>
          <button
            type="button"
            aria-label="Zoom map out"
            title="Zoom map out"
            disabled={plan.full}
            onClick={() => plan.zoom('out')}
          >
            <Minus size={18} />
          </button>
          <button
            type="button"
            aria-label="Zoom map in"
            title="Zoom map in"
            disabled={plan.closest}
            onClick={() => plan.zoom('in')}
          >
            <Plus size={18} />
          </button>
        </>
      )}
      <button
        type="button"
        aria-label="Show all properties"
        title="Show all properties"
        onClick={(e) => {
          change({ ...overview })
          e.currentTarget.closest('details.plot-float')?.removeAttribute('open')
        }}
      >
        <LocateFixed size={19} />
      </button>
      <RegionsToggle count={boardFor(room).plots.length} />
    </div>
  )
  return floating ? (
    <details className="plot-float">
      <summary aria-label="Find a property" title="Find a property">
        <MapPinned size={20} />
        <span>{search.plot ? '#' + search.plot : 'Find land'}</span>
      </summary>
      {controls}
    </details>
  ) : (
    controls
  )
}
