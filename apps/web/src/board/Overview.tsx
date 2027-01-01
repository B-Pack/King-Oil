import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Crosshair, History, Map, X } from 'lucide-react'
import { boardFor, colours, owner } from '@king/config'
import { inkOn, marks } from '../PlayerKey'
import { reviewMoves, startReading, type Reading } from './moves'
import { FieldPaper } from './FieldPaper'
import { CatchUpButton, RecentMoves } from './RecentMoves'
import type { Snapshot } from '@king/protocol'
import { matches, plotFacts, type Chart, type Search } from './navigation'
import './overview.css'

type Props = { room: Chart; search: Search; change: (value: Search) => void }

export function useOverview({ room, search, change, seat }: Props & { seat: string | null }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<'land' | 'moves'>()
  const [reading, update] = useState<Reading>()
  const live =
    'phase' in room && room.phase !== 'lobby' && room.phase !== 'finished' ? (room as Snapshot) : undefined
  // Hold the same reading position across a local jump. Closing the review or
  // using normal finder controls ends the session when there is no jump.
  const active = open === 'moves' || search.move ? reading : undefined
  const feed = live && active ? reviewMoves(live, seat, active) : undefined
  function showMoves(next?: Reading) {
    if (!live) return
    update(next ?? active ?? startReading(live.revision))
    setOpen('moves')
  }
  const catchUp =
    !open && feed?.count ? (
      <CatchUpButton count={feed.count} opensDialog next={() => showMoves(feed.read(feed.count - 1))} />
    ) : null
  function close(jump?: Search) {
    setOpen(undefined)
    if (active?.follow && feed) update(feed.read(0))
    if (!jump) return
    change(jump)
    const menu = button.current?.closest('details.plot-float')
    menu?.removeAttribute('open')
    menu?.querySelector('summary')?.focus()
  }
  const tools = (
    <>
      <button
        className="overview-open"
        type="button"
        ref={button}
        aria-haspopup="dialog"
        onClick={() => setOpen('land')}
      >
        <Map size={17} /> Overview
      </button>
      {live && (
        <button type="button" className="recent-open" aria-haspopup="dialog" onClick={() => showMoves()}>
          <History size={17} /> Recent moves
        </button>
      )}
      {open &&
        createPortal(
          <Overview
            room={room}
            search={search}
            seat={seat}
            close={close}
            recent={
              open === 'moves' && live && active && feed ? (
                <RecentMoves
                  room={live}
                  seat={seat}
                  reading={active}
                  feed={feed}
                  update={update}
                  jump={close}
                />
              ) : undefined
            }
          />,
          document.body,
        )}
    </>
  )
  return { tools, catchUp }
}

function Overview({
  room,
  search,
  seat,
  close,
  recent,
}: Pick<Props, 'room' | 'search'> & {
  seat: string | null
  close: (jump?: Search) => void
  recent?: React.ReactElement
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const map = boardFor(room)
  const { plots } = map
  const [filter, filterBy] = useState(search.filter)
  const [pick, select] = useState(search.plot)
  const mine = room.seats.find((s) => s.id === seat)
  const options = plots.filter((p) => matches(room, p.id, filter))
  const index = Math.max(
    0,
    options.findIndex((p) => p.id === pick),
  )
  const plot = options[index]
  const holder = plot && owner(room, plot.id)
  const info = plot && plotFacts(room, plot.id)
  const name = holder?.company || holder?.name
  function step(delta: number) {
    if (options.length) select(options[(index + delta + options.length) % options.length].id)
  }
  function shortcut(id: string, label: string) {
    return (
      <button
        type="button"
        aria-pressed={filter === id}
        onClick={() => {
          filterBy(id)
          select(undefined)
        }}
      >
        {label}
      </button>
    )
  }
  return (
    <dialog
      className="field-overview"
      ref={dialog}
      aria-label={recent ? 'Recent moves' : 'Field overview'}
      onCancel={() => close()}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="field-content">
        <header>
          {recent ? <History size={25} /> : <Map size={25} />}
          <h2>{recent ? 'Recent moves' : 'Field overview'}</h2>
          {!recent && (
            <span>{filter === 'all' ? plots.length + ' plots' : options.length + ' of ' + plots.length}</span>
          )}
          <button
            type="button"
            aria-label={recent ? 'Close recent moves' : 'Close overview'}
            onClick={() => close()}
          >
            <X size={21} />
          </button>
        </header>
        {recent ?? (
          <div className="field-body">
            <div className="field-filters">
              {shortcut('all', 'All')}
              {mine && shortcut(mine.id, 'My land')}
              {shortcut('vacant', 'Unowned')}
              <select
                aria-label="Overview filter"
                value={filter}
                onChange={(e) => {
                  filterBy(e.target.value)
                  select(undefined)
                }}
              >
                <option value="all">All plots</option>
                <option value="vacant">Unowned</option>
                <option value="held">Owned</option>
                <option value="closed">Closed</option>
                {room.seats.map((s, i) => (
                  <option key={s.id} value={s.id}>
                    {marks[s.colour]} {s.company || s.name || 'Player ' + (i + 1)} ({s.plots.length})
                  </option>
                ))}
              </select>
            </div>
            <FieldPaper
              room={room}
              activeId={plot?.id}
              visible={new Set(options.map((p) => p.id))}
              select={select}
            />
            <div className="field-info">
              <div className="field-step">
                <button
                  type="button"
                  aria-label="Previous plot"
                  disabled={options.length < 2}
                  onClick={() => step(-1)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Inspect plot"
                  disabled={!plot}
                  value={plot?.id ?? ''}
                  onChange={(e) => select(Number(e.target.value))}
                >
                  {!plot && <option value="">No matches</option>}
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>
                      Plot {p.id}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Next plot"
                  disabled={options.length < 2}
                  onClick={() => step(1)}
                >
                  <ChevronRight />
                </button>
              </div>
              {plot && info ? (
                <>
                  <div aria-live="polite" aria-atomic="true">
                    <div className="field-owner">
                      {holder && (
                        <span style={{ background: colours[holder.colour], color: inkOn(holder.colour) }}>
                          {marks[holder.colour]}
                        </span>
                      )}
                      <strong>{info.closed ? 'Closed' : holder ? name || 'Owned' : 'Unowned'}</strong>
                      <span>Region {info.region + 1}</span>
                    </div>
                    <dl>
                      <div>
                        <dt>List price</dt>
                        <dd>${plot.price.toLocaleString('en-US')}</dd>
                      </div>
                      <div>
                        <dt>Undrilled</dt>
                        <dd>
                          {info.remaining} / {info.sites}
                        </dd>
                      </div>
                      <div>
                        <dt>Producing</dt>
                        <dd>{info.producing}</dd>
                      </div>
                      <div>
                        <dt>Pipelines</dt>
                        <dd>{info.pipes}</dd>
                      </div>
                    </dl>
                    {(info.blocked || info.plant) && (
                      <p>
                        {[info.blocked && 'Drilling suspended', info.plant && 'Refinery']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    className="field-view"
                    type="button"
                    onClick={() => close({ filter: 'all', plot: plot.id })}
                  >
                    <Crosshair size={19} /> View plot {plot.id}
                  </button>
                </>
              ) : (
                <p>{mine?.id === filter ? 'You don’t own any land yet.' : 'No plots match this filter.'}</p>
              )}
              <button className="field-reset" type="button" onClick={() => close({ filter: 'all' })}>
                Show whole board
              </button>
              <small>View only{'phase' in room ? ' · Game timers keep running' : ''}</small>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
