import { useEffect, useState } from 'react'
import { changedPlots, highlights, locations, recap } from './recap'
import { labels } from './paymentLabels'
import { OfferHistory } from './OfferHistory'
import { ArrowRight, MapPin, Map, X } from 'lucide-react'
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
      {items.map(({ turn, category, other, amount }, i) => (
        <li key={i}>
          <div>
            <b>{labels[category]}</b>
            <small>
              {turn ? 'Turn ' + turn : 'Opening'} · {amount > 0 ? 'From' : 'To'}{' '}
              {player(room, other)?.name ?? 'Bank'}
            </small>
          </div>
          <b className={amount < 0 ? 'ph-loss' : 'ph-gain'}>{signed(amount)}</b>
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
}: Panel & Pick<ScreenProps, 'review' | 'reviewBoard'> & { close: () => void }) {
  const [all, setAll] = useState(false)
  const [cash, setCash] = useState(false)
  const { previous, turns, transfers, received, paid, oil, dry, land, pipes, unknown } = recap(
    room,
    me.id,
    all,
  )
  const first = turns.at(-1)?.[0]
  const plots = changedPlots(turns)
  function locate(target: Preview) {
    reviewBoard?.({ plots, target })
  }
  useEffect(() => {
    if (review && review.plots.join() !== plots.join()) locate(review.target)
  }, [review, plots.join()])
  return (
    <section className="ph-scroll ph-log" aria-label="Turn history" data-testid="activity-log">
      <header className="ph-row">
        <h2>{review ? 'Map review' : 'Turn history'}</h2>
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
        {review && (
          <div className="ph-map-key" role="status">
            {review.target
              ? 'Viewing plot ' + review.target.plot
              : plots.length +
                ' changed ' +
                (plots.length === 1 ? 'plot' : 'plots') +
                ' outlined in gold'}{' '}
            · Current board
          </div>
        )}
        {turns.length > 0 && (
          <>
            <div className="ph-range">
              {previous !== undefined ? (
                <select
                  aria-label="Turns to review"
                  value={all ? 'all' : 'since'}
                  onChange={(e) => {
                    setAll(e.target.value === 'all')
                    if (review) locate(null)
                  }}
                >
                  <option value="since">Since my last turn</option>
                  <option value="all">All recent turns</option>
                </select>
              ) : (
                <b>Recent activity</b>
              )}
              <small>
                {first === 0
                  ? room.turn
                    ? 'Opening – ' + room.turn
                    : 'Opening'
                  : first === room.turn
                    ? 'Turn ' + first
                    : 'Turns ' + first + '–' + room.turn}
              </small>
            </div>
            <div className="ph-recap" data-testid="recap">
              <div className="ph-recap-cash">
                <span>Your cash change</span>
                <b>{signed(received - paid)}</b>
              </div>
              <div className="ph-recap-detail">
                <span>Received {money(received)}</span>
                <span>Paid {money(paid)}</span>
              </div>
              <div className="ph-table-label">All companies</div>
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
              <button aria-pressed={!cash} onClick={() => setCash(false)}>
                Turn log
              </button>
              <button aria-pressed={cash} onClick={() => setCash(true)}>
                My cash
              </button>
            </div>
          </>
        )}
        {cash ? (
          <CashRows room={room} items={transfers} />
        ) : (
          <>
            <OfferHistory room={room} />
            {!turns.length && <p>Actions and payments will appear here as you play.</p>}
            {turns.map(([turn, { rows, changes }]) => {
              const summary = highlights(changes)
              const seat = player(room, rows[0].seatId)
              return (
                <details
                  className="ph-summary ph-turn-log"
                  key={turn}
                  open={turn === room.turn && turns.length <= 6}
                >
                  <summary>
                    {summary && <small className="ph-highlights">{summary}</small>}
                    {turn && seat ? <Piece seat={seat} /> : null}
                    {turn ? 'Turn ' + turn + (seat ? ' · ' + seat.name : '') : 'Opening round'}
                    {turn === room.turn && !room.report && ' · Live'}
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
