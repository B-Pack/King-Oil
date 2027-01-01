import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, History, ArrowUpToLine } from 'lucide-react'
import { colours } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { inkOn, marks } from '../PlayerKey'
import { FieldPaper } from './FieldPaper'
import { decisionKey, type Search } from './navigation'
import { recentMoves, selectedMove, moveTitle, type MoveFilter } from './moves'

export function RecentMoves({
  room,
  seat,
  search,
  jump,
}: {
  room: Snapshot
  seat: string | null
  search: Search
  jump: (value: Search) => void
}) {
  const [filter, setFilter] = useState<MoveFilter>('all')
  const [all, setAll] = useState(!!search.move)
  const { moves, previous } = recentMoves(room, seat, all, filter)
  // Pin a revision, not a list index. New activity must not move the user's
  // target underneath a finger, including on a watch screen.
  const [pick, select] = useState(() => ({
    id: search.move?.id ?? moves[0]?.id,
    plot: search.move ? search.plot : undefined,
  }))
  const { index, current, plot } = selectedMove(moves, pick)
  useEffect(() => {
    if (current && pick.id !== current.id) select({ id: current.id, plot: undefined })
  }, [current?.id, pick.id])
  const company = room.seats.find((s) => s.id === current?.row.seatId)
  const changed = new Set(moves.flatMap((m) => m.plots))
  function show(i: number, p?: number) {
    select({ id: moves[i]?.id, plot: p })
  }
  function visit() {
    jump({
      filter: 'all',
      plot,
      siteId: plot === current.plots[0] ? current.siteId : undefined,
      move: { id: current.id, decision: decisionKey(room, seat) },
    })
  }
  return (
    <div className="field-body recent-body">
      <div className="field-filters">
        <select
          aria-label="Move period"
          value={previous === undefined || all ? 'all' : 'since'}
          disabled={previous === undefined}
          onChange={(e) => {
            setAll(e.target.value === 'all')
            show(-1)
          }}
        >
          {previous !== undefined && <option value="since">Since my last turn</option>}
          <option value="all">All recent turns</option>
        </select>
        <select
          aria-label="Move type"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as MoveFilter)
            show(-1)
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
        {current ? (
          <>
            <div className="move-position">
              <span>
                {changed.size} {changed.size === 1 ? 'plot' : 'plots'} changed
              </span>
              <button type="button" disabled={!index} onClick={() => show(0)}>
                <ArrowUpToLine size={16} />
                Latest
              </button>
            </div>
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
                onChange={(e) => select({ id: e.target.value, plot: undefined })}
              >
                {moves.map(({ id, row, plots }) => (
                  <option key={id} value={id}>
                    {row.turn ? 'Turn ' + row.turn : 'Opening'} · {moveTitle(row)} · #{plots[0]}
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
                    setFilter('all')
                    setAll(true)
                    show(-1)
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
