import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, History, ArrowUpToLine, Radio } from 'lucide-react'
import { colours } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { inkOn, marks } from '../PlayerKey'
import { FieldPaper } from './FieldPaper'
import { decisionKey, type Search } from './navigation'
import { moveTitle, startReading, type reviewMoves, type Reading, type MoveFilter } from './moves'

export function CatchUpButton({
  count,
  next,
  opensDialog = false,
}: {
  count: number
  next: () => void
  opensDialog?: boolean
}) {
  return (
    <button
      type="button"
      className="move-catch"
      aria-haspopup={opensDialog ? 'dialog' : undefined}
      aria-label={count + ' new ' + (count === 1 ? 'move' : 'moves') + '. Read next'}
      title="Read the next new move"
      onClick={next}
    >
      {count} new <ChevronRight size={16} />
    </button>
  )
}

export function RecentMoves({
  room,
  seat,
  reading,
  feed,
  update,
  jump,
}: {
  room: Snapshot
  seat: string | null
  reading: Reading
  feed: ReturnType<typeof reviewMoves>
  update: (next: Reading) => void
  jump: (value: Search) => void
}) {
  const { all, filter, follow } = reading
  const { moves, previous, index, current, plot, count, read } = feed
  // Pin the first available match when a list fills or the prior move expires.
  useEffect(() => {
    if (current && !follow && reading.id !== current.id) update(read(index))
  }, [current?.id, reading.id, follow])
  const company = room.seats.find((s) => s.id === current?.row.seatId)
  const changed = new Set(moves.flatMap((m) => m.plots))
  function show(i: number, p?: number) {
    update(read(i, p))
  }
  function visit() {
    show(index, plot)
    jump({
      filter: 'all',
      plot,
      siteId: plot === current.plots[0] ? current.siteId : undefined,
      move: { decision: decisionKey(room, seat) },
    })
  }
  return (
    <div
      className="field-body recent-body"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey || !current) return
        if (e.key === 'ArrowLeft' && index + 1 < moves.length) show(index + 1)
        else if (e.key === 'ArrowRight' && index > 0) show(index - 1)
        else if (e.key === 'Home') show(0)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="field-filters">
        <select
          aria-label="Move period"
          value={previous === undefined || all ? 'all' : 'since'}
          disabled={previous === undefined}
          onChange={(e) => {
            update(startReading(room.revision, filter, e.target.value === 'all'))
          }}
        >
          {previous !== undefined && <option value="since">Since my last turn</option>}
          <option value="all">All recent turns</option>
        </select>
        <select
          aria-label="Move type"
          value={filter}
          onChange={(e) => {
            update(startReading(room.revision, e.target.value as MoveFilter, all))
          }}
        >
          <option value="all">All changes</option>
          {seat && <option value="mine">On my land</option>}
          <option value="drill">Drilling</option>
          <option value="land">Property deals &amp; closures</option>
          <option value="pipe">Pipelines &amp; refineries</option>
          <option value="fire">Fires</option>
        </select>
      </div>
      <FieldPaper
        room={room}
        visible={changed}
        activeId={plot}
        linked={current?.plots}
        select={(id) =>
          show(
            moves.findIndex((m) => m.plots.includes(id)),
            id,
          )
        }
      />
      <div className="field-info">
        <div className="move-position">
          <button
            className="move-follow"
            title={follow ? 'Stop following new moves' : 'Show each new matching move automatically'}
            autoFocus
            type="button"
            aria-pressed={follow}
            onClick={() => update(read(0, undefined, !follow))}
          >
            <Radio size={16} /> {follow ? 'Following' : 'Follow live'}
          </button>
          <div role="status" aria-atomic="true">
            {count ? (
              <CatchUpButton count={count} next={() => show(count - 1)} />
            ) : (
              <span>
                {changed.size} {changed.size === 1 ? 'plot' : 'plots'}
              </span>
            )}
          </div>
          <button type="button" disabled={!index} onClick={() => show(0)} title="Jump to the latest move">
            <ArrowUpToLine size={16} />
            Latest
          </button>
        </div>
        {current ? (
          <>
            <div className="field-step">
              <button
                type="button"
                aria-label="Older move"
                disabled={index === moves.length - 1}
                onClick={() => show(index + 1)}
              >
                <ChevronLeft />
              </button>
              <select
                aria-label="Choose a move"
                value={current.id}
                onChange={(e) => show(e.target.selectedIndex)}
              >
                {moves.map(({ id, row, plots, siteId }) => (
                  <option key={id} value={id}>
                    {row.turn ? 'Turn ' + row.turn : 'Opening'} · {moveTitle(row)} · #{siteId ?? plots[0]}
                  </option>
                ))}
              </select>
              <button type="button" aria-label="Newer move" disabled={!index} onClick={() => show(index - 1)}>
                <ChevronRight />
              </button>
            </div>
            <div className="move-receipt" aria-live="polite" aria-atomic="true">
              <div className="field-owner">
                {company && (
                  <span style={{ background: colours[company.colour], color: inkOn(company.colour) }}>
                    {marks[company.colour]}
                  </span>
                )}
                <strong>{company?.company || company?.name || 'Table'}</strong>
              </div>
              <p>{current.row.text}</p>
            </div>
            {current.plots.length > 1 && (
              <div className="move-plots" role="group" aria-label="Affected plots">
                {current.plots.map((p) => (
                  <button type="button" key={p} aria-pressed={plot === p} onClick={() => show(index, p)}>
                    Plot {p}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="field-view" onClick={visit}>
              <Crosshair size={18} />
              {current.siteId && plot === current.plots[0]
                ? 'View well ' + current.siteId
                : 'View plot ' + plot}
            </button>
          </>
        ) : (
          <div className="move-empty">
            <History size={28} />
            {filter === 'all' && (previous === undefined || all) ? (
              <p>Land purchases, wells and pipelines will appear here as you play.</p>
            ) : (
              <>
                <p>No board changes match this view.</p>
                <button
                  type="button"
                  onClick={() => {
                    update(startReading(room.revision, 'all', true))
                  }}
                >
                  Show all recent moves
                </button>
              </>
            )}
          </div>
        )}
        <button type="button" onClick={() => jump({ filter: 'all' })}>
          Back to live board
        </button>
        <small>Current map · Game timers keep running</small>
      </div>
    </div>
  )
}
