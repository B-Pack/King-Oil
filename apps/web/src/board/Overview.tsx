import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Crosshair, Map, X } from 'lucide-react'
import { boardFor, colours, owner } from '@king/config'
import { inkOn, marks } from '../PlayerKey'
import { ViewSeat } from './viewMemory'
import { Highlands } from './Highlands'
import { decisionKey, matches, plotFacts, plotFrame, type Chart, type Search } from './navigation'
import './overview.css'

type Props = { room: Chart; search: Search; change: (value: Search) => void }

export function OverviewButton(props: Props) {
  const seat = useContext(ViewSeat)
  return <Trigger key={decisionKey(props.room, seat)} {...props} seat={seat} />
}

function Trigger({ room, search, change, seat }: Props & { seat: string | null }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  function close(jump?: Search) {
    setOpen(false)
    if (!jump) return
    change(jump)
    const menu = button.current?.closest('details.plot-float')
    menu?.removeAttribute('open')
    menu?.querySelector('summary')?.focus()
  }
  return (
    <>
      <button
        className="overview-open"
        type="button"
        ref={button}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Map size={17} /> Overview
      </button>
      {open &&
        createPortal(<Overview room={room} search={search} seat={seat} close={close} />, document.body)}
    </>
  )
}

function Overview({
  room,
  search,
  seat,
  close,
}: Pick<Props, 'room' | 'search'> & {
  seat: string | null
  close: (jump?: Search) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const map = boardFor(room)
  const { width, height, plots } = map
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
  const scale = width / Math.ceil(Math.sqrt(plots.length))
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
      aria-label="Field overview"
      onCancel={() => close()}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="field-content">
        <header>
          <Map size={25} />
          <h2>Field overview</h2>
          <span>{filter === 'all' ? plots.length + ' plots' : options.length + ' of ' + plots.length}</span>
          <button type="button" aria-label="Close overview" onClick={() => close()}>
            <X size={21} />
          </button>
        </header>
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
          <div className="field-paper">
            <svg
              aria-label="Overview map. Use Inspect plot below to choose a number."
              role="img"
              viewBox={[500 - width / 2 - 10, 500 - height / 2 - 10, width + 20, height + 20].join(' ')}
            >
              {map.highlands && <Highlands map={map} />}
              {plots.map((parcel) => {
                const { id, polygon } = parcel
                const active = id === plot?.id
                const available = matches(room, id, filter)
                const company = owner(room, id)
                const closed = room.closed.includes(id)
                const { x, y } = plotFrame(parcel)
                const fill = closed
                  ? '#605d50'
                  : company
                    ? colours[company.colour]
                    : ['#e6ce90', '#f2e2b4', '#dace93'][id % 3]
                const ink = closed ? '#fff' : company ? inkOn(company.colour) : '#273e2d'
                return (
                  <g
                    key={id}
                    data-parcel={id}
                    opacity={available ? 1 : 0.24}
                    onClick={() => {
                      if (available) select(id)
                    }}
                    style={{ cursor: available ? 'pointer' : 'default' }}
                  >
                    <title>
                      Plot {id} ·{' '}
                      {closed
                        ? 'Closed'
                        : company?.company || company?.name || (company ? 'Owned' : 'Unowned')}
                    </title>
                    <polygon
                      points={polygon.map((p) => p.join(',')).join(' ')}
                      fill={fill}
                      stroke="#143e31"
                      strokeWidth={scale * 0.028}
                    />
                    {active && (
                      <circle
                        cx={x}
                        cy={y}
                        pointerEvents="none"
                        r={scale * 0.325}
                        fill="#15392f"
                        stroke="#ffca51"
                        strokeWidth={scale * 0.065}
                      />
                    )}
                    <text
                      x={x}
                      y={y}
                      fontSize={scale * 0.34}
                      fontWeight="bold"
                      fill={active ? '#fff4d2' : ink}
                      textAnchor="middle"
                      dominantBaseline="central"
                      pointerEvents="none"
                    >
                      {id}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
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
      </div>
    </dialog>
  )
}
