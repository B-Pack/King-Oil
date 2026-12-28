import type { Snapshot } from '@king/protocol'

const dollars = (value: number) => '$' + value.toLocaleString('en-US')

export function Lots({ room }: { room: Snapshot }) {
  const a = room.auction
  if (!a) return null
  const next = a.lots[a.index + 1]
  const eligible = room.seats.filter((s) => !s.eliminated && !a.passed.includes(s.id)).length
  return (
    <section className="ko-lots" data-testid="lot-progress">
      <progress value={a.index + 1} max={a.lots.length} aria-label="Current lot number" />
      <small>
        {eligible} still in · {a.passed.length} passed · {next ? 'Next plot ' + next : 'Final lot'}
      </small>
    </section>
  )
}

export function PipelineStatement({ room }: { room: Snapshot }) {
  const bills = room.pipelineBills
  if (!bills?.length) return null
  const due = room.debt
  const firstDue = due
    ? bills.findIndex((b) => b.fromPlot === due.fromPlot && b.plot === due.plot)
    : bills.length
  const remaining = bills.slice(firstDue).reduce((sum, b) => sum + b.amount, 0)
  const total = bills.reduce((sum, b) => sum + b.amount, 0)
  return (
    <section className="ko-invoices" data-testid="pipeline-statement" aria-label="Pipeline payments">
      <header>
        <strong>
          {bills.length} {bills.length === 1 ? 'route' : 'routes'}
        </strong>
        <strong>{dollars(total)} total</strong>
      </header>
      <ul>
        {bills.map((bill, i) => {
          const payee = room.seats.find((s) => s.id === bill.to)
          return (
            <li key={bill.fromPlot + '-' + bill.plot}>
              <span>
                <b>{payee?.company || payee?.name}</b> · {bill.fromPlot} → {bill.plot}
                <small>
                  {bill.count} {bill.count === 1 ? 'line' : 'lines'} · {dollars(bill.rate!)} × {bill.wells}{' '}
                  {bill.wells === 1 ? 'well' : 'wells'}
                </small>
              </span>
              <span>
                <b>{dollars(bill.amount)}</b>
                <small>{i < firstDue ? 'Paid' : i === firstDue ? 'Due now' : 'Pending'}</small>
              </span>
            </li>
          )
        })}
      </ul>
      {!!remaining && <strong>{dollars(remaining)} outstanding</strong>}
      {due && remaining > due.amount && (
        <small>After this payment, pending routes settle in order while you have enough cash.</small>
      )}
    </section>
  )
}

// The server has already filtered private postings from this seat's activity.
export function Settlement({ room }: { room: Snapshot }) {
  const hold = room.hold
  if (!hold || room.skipping) return null
  if (hold.kind === 'payment' && room.pipelineBills?.length) return <PipelineStatement room={room} />
  const row = room.activity?.findLast(
    (item) =>
      (item.at === hold.at || (hold.kind === 'drill' && item.kind === 'settleDrill' && item.at >= hold.at)) &&
      item.turn === room.turn &&
      item.payments.length > 0,
  )
  if (!row) return null
  const name = (id: string) => room.seats.find((s) => s.id === id)?.name ?? 'Bank'
  return (
    <div className="ko-settlement" key={row.revision} data-testid="settlement">
      {row.payments.map((p, i) => (
        <div key={i}>
          <span>{name(p.from)}</span>
          <b>→ {dollars(p.amount)} →</b>
          <span>{name(p.to)}</span>
        </div>
      ))}
    </div>
  )
}
