import { OfferHistory } from './OfferHistory'
import { ArrowRight, X } from 'lucide-react'
import type { Activity, Snapshot } from '@king/protocol'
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

function ActivityRows({ room, rows }: { room: Snapshot; rows: Activity[] }) {
  const name = (id: string) => player(room, id)?.name ?? 'Bank'
  return (
    <ol className="ph-activity">
      {rows.map((entry) => (
        <li key={entry.revision}>
          {entry.text}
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

export function ActivityLog({ room, close }: { room: Snapshot; close: () => void }) {
  const turns = new Map<number, Activity[]>()
  for (const row of room.activity ?? []) {
    if (!turns.has(row.turn)) turns.set(row.turn, [])
    turns.get(row.turn)!.push(row)
  }
  return (
    <section className="ph-scroll ph-log" aria-label="Turn history" data-testid="activity-log">
      <header className="ph-row">
        <h2>Turn history</h2>
        <button aria-label="Close history" data-testid="close-history" onClick={close}>
          <X />
        </button>
      </header>
      <div className="ph-section ph-details">
        <OfferHistory room={room} />
        {!turns.size && <p>Actions and payments will appear here as you play.</p>}
        {Array.from(turns)
          .reverse()
          .map(([turn, rows]) => {
            const seat = player(room, rows[0].seatId)
            return (
              <details className="ph-summary" key={turn} open={turn >= room.turn - 1}>
                <summary>
                  {turn ? 'Turn ' + turn + (seat ? ' · ' + seat.name : '') : 'Opening round'}
                  {turn === room.turn && !room.report && ' · Live'}
                </summary>
                <Accounts room={room} rows={rows} />
                <ActivityRows room={room} rows={rows} />
              </details>
            )
          })}
      </div>
    </section>
  )
}
