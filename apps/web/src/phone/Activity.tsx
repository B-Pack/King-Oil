import { useEffect, useRef, useState } from 'react'
import { PaymentLink } from './RouteReview'
import { changedPlots, highlights, locations, recap, previousTurn } from './recap'
import type { AwaySummary } from './recovery'
import { recentMoves, moveTitle } from '../board/moves'
import { labels } from './paymentLabels'
import { OfferHistory } from './OfferHistory'
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Map, X } from 'lucide-react'
import type { ScreenProps } from '../contract'
import type { Activity, Preview, Snapshot } from '@king/protocol'
import { type Panel, Piece, money, player, signed } from './shared'

function Accounts({ room, rows }: { room: Snapshot; rows: Activity[] }) {
  const payments = rows.flatMap((r) => r.payments)
  const changed = room.seats.filter((s) => payments.some((p) => s.id === p.from || s.id === p.to))
  if (!changed.length) return <small>No money changed hands.</small>
  return (
    <div className="ph-accounts">
      {changed.map((seat) => {
        const received = payments.filter((p) => p.to === seat.id).reduce((sum, p) => sum + p.amount, 0)
        const paid = payments.filter((p) => p.from === seat.id).reduce((sum, p) => sum + p.amount, 0)
        const net = received - paid
        return (
          <div key={seat.id}>
            <div className="ph-row">
              <b>
                <Piece seat={seat} />
                {seat.name}
              </b>
              <b className={net < 0 ? 'ph-loss' : 'ph-gain'}>Net {signed(net)}</b>
            </div>
            <small>
              Received {money(received)} · Paid {money(paid)}
            </small>
          </div>
        )
      })}
    </div>
  )
}

function ActivityRows({
  room,
  rows,
  locate,
}: {
  room: Snapshot
  rows: Activity[]
  locate?: (target: Preview) => void
}) {
  const name = (id: string) => player(room, id)?.name ?? 'Bank'
  return (
    <ol className="ph-activity">
      {rows.map((entry) => (
        <li key={entry.revision}>
          {entry.text}
          {locate && locations(entry).length > 0 && (
            <div className="ph-locations">
              {locations(entry).map((plot) => (
                <button
                  key={plot}
                  type="button"
                  onClick={() => locate({ plot, siteId: entry.siteId })}
                  aria-label={'Locate plot ' + plot}
                >
                  <MapPin size={16} />
                  Plot {plot}
                </button>
              ))}
            </div>
          )}
          {entry.payments.map((p, i) => (
            <small key={i}>
              {name(p.from)} <ArrowRight size={14} aria-label="paid" /> {name(p.to)} · {money(p.amount)}
              {locate && p.fromPlot && (
                <PaymentLink bill={{ ...p, turn: entry.turn, plot: p.plot ?? null }} />
              )}
            </small>
          ))}
        </li>
      ))}
    </ol>
  )
}

export function TurnSummary({ room, me, compact }: Panel & { compact?: boolean }) {
  const rows = (room.activity ?? []).filter((r) => r.turn === room.turn)
  if (!rows.length) return null
  const plots = me.plots.length ? 'Plots owned · ' + me.plots.join(', ') : 'No properties owned'
  const details = (
    <>
      <Accounts room={room} rows={rows} />
      <small>{plots}</small>
      <ActivityRows room={room} rows={rows} />
    </>
  )
  return compact ? (
    <details className="ph-summary" data-testid="turn-summary">
      <summary>Review this turn</summary>
      {details}
    </details>
  ) : (
    <div className="ph-summary" data-testid="turn-summary">
      {details}
    </div>
  )
}

function CashRows({ room, items }: { room: Snapshot; items: ReturnType<typeof recap>['transfers'] }) {
  if (!items.length) return <p>No payments involving you in these turns.</p>
  return (
    <ol className="ph-personal-payments" data-testid="personal-payments">
      {items.map(({ turn, category, other, amount, route }, i) => (
        <li key={i}>
          <div>
            <b>{labels[category]}</b>
            <small>
              {turn ? 'Turn ' + turn : 'Opening'} · {amount > 0 ? 'From' : 'To'}{' '}
              {player(room, other)?.name ?? 'Bank'}
            </small>
          </div>
          <b className={amount < 0 ? 'ph-loss' : 'ph-gain'}>{signed(amount)}</b>
          {route && <PaymentLink bill={{ ...route, turn, category, amount }} />}
        </li>
      ))}
    </ol>
  )
}

export function ActivityLog({
  room,
  me,
  close,
  review,
  reviewBoard,
  initial,
  away,
  dismissAway,
  skipped,
}: Panel &
  Pick<ScreenProps, 'review' | 'reviewBoard'> & {
    close: () => void
    initial?: 'recent' | 'skipped' | 'away'
    away?: AwaySummary
    dismissAway: () => void
    skipped: Activity[]
  }) {
  type Range = 'since' | 'all' | 'skipped' | 'away'
  const [range, setRange] = useState<Range>(initial === 'skipped' || initial === 'away' ? initial : 'since')
  const [view, setView] = useState<'moves' | 'log' | 'cash'>(
    range === 'skipped' || range === 'away' ? 'moves' : 'log',
  )
  const skip = range === 'skipped' && skipped.length > 0
  const missed = range === 'away' ? away : undefined
  const filtered = skip || !!missed
  const previous = previousTurn(room.activity ?? [], room.turn, me.id)
  const source = filtered ? { ...room, activity: missed?.rows ?? skipped } : room
  const summary = recap(source, me.id, filtered || range === 'all')
  const { turns, oil, dry, land, pipes, unknown } = summary
  const { transfers, received, paid } = missed ?? summary
  const moves = filtered ? recentMoves(source, me.id, true, 'all').moves.reverse() : []
  const boardList = view === 'moves' && moves.length > 0
  const scroll = useRef<HTMLElement>(null)
  const [picked, pick] = useState<string>()
  const index =
    boardList && review?.target
      ? moves.findIndex(
          (m) =>
            m.id === picked &&
            m.plots.includes(review.target!.plot) &&
            (!m.siteId || m.siteId === review.target!.siteId),
        )
      : -1
  const selected = moves[index]
  function inspect(i: number, plot = moves[i].plots[0]) {
    const move = moves[i]
    pick(move.id)
    locate({ plot, siteId: plot === move.plots[0] ? move.siteId : undefined })
    scroll.current?.scrollTo(0, 0)
  }
  const first = missed?.fromTurn ?? turns.at(-1)?.[0]
  const last = missed?.toTurn ?? (skip ? turns[0]?.[0] : room.turn)
  const plots = changedPlots(turns)
  function locate(target: Preview) {
    reviewBoard?.({ plots, target })
  }
  useEffect(() => {
    if (review && !review.route && review.plots.join() !== plots.join()) locate(review.target)
  }, [review, plots.join()])
  return (
    <section ref={scroll} className="ph-scroll ph-log" aria-label="Turn history" data-testid="activity-log">
      <header className="ph-row">
        <h2>{review ? 'Map review' : missed ? 'While away' : skip ? 'Computer recap' : 'Turn history'}</h2>
        {reviewBoard && (!!plots.length || review) && (
          <button
            className="ph-map-toggle"
            data-testid="history-map"
            aria-pressed={!!review}
            onClick={() => (review && !review.target ? reviewBoard() : locate(null))}
          >
            <Map size={17} />
            {review?.target ? 'Overview' : review ? 'Hide map' : 'Map · ' + plots.length}
          </button>
        )}
        <button aria-label="Close history" data-testid="close-history" onClick={close}>
          <X />
        </button>
      </header>
      <div className="ph-section ph-details">
        {selected ? (
          <div className="ph-skip-step">
            <button
              type="button"
              disabled={!index}
              aria-label={missed ? 'Previous missed move' : 'Previous skipped move'}
              onClick={() => inspect(index - 1)}
            >
              <ChevronLeft size={22} />
            </button>
            <div aria-live="polite" aria-atomic="true">
              <small>
                {index + 1} of {moves.length} · {player(room, selected.row.seatId)?.name}
              </small>
              <b>
                {moveTitle(selected.row)} ·{' '}
                {selected.siteId ? 'Well ' + selected.siteId : 'Plot ' + review?.target?.plot}
              </b>
            </div>
            <button
              type="button"
              disabled={index === moves.length - 1}
              aria-label={missed ? 'Next missed move' : 'Next skipped move'}
              onClick={() => inspect(index + 1)}
            >
              <ChevronRight size={22} />
            </button>
          </div>
        ) : (
          review &&
          !review.route && (
            <div className="ph-map-key" role="status">
              {review.target
                ? 'Viewing plot ' + review.target.plot
                : plots.length +
                  ' changed ' +
                  (plots.length === 1 ? 'plot' : 'plots') +
                  ' outlined in gold'}{' '}
              · Current board
            </div>
          )
        )}
        {(turns.length > 0 || away) && (
          <>
            <div className="ph-range">
              {previous !== undefined || skipped.length > 0 || away ? (
                <select
                  aria-label="Turns to review"
                  value={
                    missed
                      ? 'away'
                      : skip
                        ? 'skipped'
                        : range === 'all' || previous === undefined
                          ? 'all'
                          : 'since'
                  }
                  onChange={(e) => {
                    const next = e.target.value as Range
                    if (next === 'away') dismissAway()
                    setRange(next)
                    setView(next === 'away' || next === 'skipped' ? 'moves' : 'log')
                    if (review) locate(null)
                  }}
                >
                  {away && <option value="away">While away</option>}
                  {skipped.length > 0 && <option value="skipped">Last computer skip</option>}
                  {previous !== undefined && <option value="since">Since my last turn</option>}
                  <option value="all">All recent turns</option>
                </select>
              ) : (
                <b>Recent activity</b>
              )}
              <small>
                {first === undefined
                  ? ''
                  : first === 0
                    ? last
                      ? 'Opening – ' + last
                      : 'Opening'
                    : first === last
                      ? 'Turn ' + first
                      : 'Turns ' + first + '–' + last}
              </small>
            </div>
            {missed?.rows.some((row) => row.seatId === me.id && row.kind === 'skipTurn') && (
              <div className="ph-map-key" role="status">
                The admin skipped your turn. See Turn log for details.
              </div>
            )}
            {missed?.partial && (
              <div className="ph-map-key" role="status">
                Older moves have left turn history. Cash totals cover your entire absence.
              </div>
            )}
            <div className="ph-recap" data-testid="recap">
              <div className="ph-recap-cash">
                <span>Your cash change</span>
                <b>{signed(received - paid)}</b>
              </div>
              <div className="ph-recap-detail">
                <span>Received {money(received)}</span>
                <span>Paid {money(paid)}</span>
              </div>
              <div className="ph-table-label">
                {missed?.partial
                  ? 'Recent board changes'
                  : missed
                    ? 'While you were away'
                    : skip
                      ? 'During computer turns'
                      : 'All companies'}
              </div>
              <dl aria-label="Board changes across all companies">
                <div>
                  <dt>Oil finds</dt>
                  <dd>{oil}</dd>
                </div>
                <div>
                  <dt>Dry holes</dt>
                  <dd>{dry}</dd>
                </div>
                <div>
                  <dt>Land deals</dt>
                  <dd>{land}</dd>
                </div>
                <div>
                  <dt>New lines</dt>
                  <dd>{pipes}</dd>
                </div>
              </dl>
            </div>
            {unknown > 0 && <small>Older save · Missing results for {unknown} drill(s).</small>}
            <div className="ph-log-tabs" role="group" aria-label="History view">
              {moves.length > 0 && (
                <button aria-pressed={boardList} onClick={() => setView('moves')}>
                  Moves
                </button>
              )}
              <button aria-pressed={!boardList && view !== 'cash'} onClick={() => setView('log')}>
                Turn log
              </button>
              <button aria-pressed={view === 'cash'} onClick={() => setView('cash')}>
                My cash
              </button>
            </div>
          </>
        )}
        {boardList ? (
          <ol
            className="ph-skip-list"
            aria-label={missed ? 'Missed moves in play order' : 'Skipped moves in play order'}
          >
            {moves.map(({ id, row, plots: affected, siteId }, moveIndex) => {
              const company = player(room, row.seatId)
              return (
                <li key={id}>
                  <div>
                    <small>
                      {row.turn ? 'Turn ' + row.turn : 'Opening'} · {company?.company || company?.name}
                    </small>
                    <b>
                      {company && <Piece seat={company} />}
                      {moveTitle(row)}
                    </b>
                  </div>
                  <div className="ph-locations">
                    {affected.map((plot, i) => {
                      const well = i === 0 ? siteId : undefined
                      const label = well ? 'Well ' + well : 'Plot ' + plot
                      return reviewBoard ? (
                        <button
                          type="button"
                          key={plot}
                          aria-pressed={index === moveIndex && review?.target?.plot === plot}
                          onClick={() => inspect(moveIndex, plot)}
                        >
                          <MapPin size={15} />
                          {label}
                        </button>
                      ) : (
                        <span key={plot}>{label}</span>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ol>
        ) : view === 'cash' ? (
          <CashRows room={room} items={transfers} />
        ) : (
          <>
            {!filtered && <OfferHistory room={room} />}
            {!turns.length && (
              <p>
                {missed
                  ? 'No moves remain in this window. Choose My cash to review payments.'
                  : 'Actions and payments will appear here as you play.'}
              </p>
            )}
            {turns.map(([turn, { rows, changes }]) => {
              const summary = highlights(changes)
              const seat = player(room, rows[0].seatId)
              return (
                <details
                  className="ph-summary ph-turn-log"
                  key={turn}
                  open={filtered ? turns.length <= 3 : turn === room.turn && turns.length <= 6}
                >
                  <summary>
                    {summary && <small className="ph-highlights">{summary}</small>}
                    {turn && seat ? <Piece seat={seat} /> : null}
                    {turn ? 'Turn ' + turn + (seat ? ' · ' + seat.name : '') : 'Opening round'}
                    {!filtered && turn === room.turn && !room.report && ' · Live'}
                  </summary>
                  <Accounts room={room} rows={rows} />
                  <ActivityRows room={room} rows={rows} locate={reviewBoard && locate} />
                </details>
              )
            })}
          </>
        )}
      </div>
    </section>
  )
}
