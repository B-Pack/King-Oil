import type { Snapshot } from '@king/protocol'

const dollars = (value: number) => '$' + value.toLocaleString('en-US')

export function Lots({ room }: { room: Snapshot }) {
  const a = room.auction
  if (!a) return null
  const next = a.lots[a.index+1]
  const eligible = room.seats.filter(s => !s.eliminated && !a.passed.includes(s.id)).length
  return (
    <section className="ko-lots" data-testid="lot-progress">
      <progress value={a.index+1} max={a.lots.length} aria-label="Current lot number" />
      <small>{eligible} still in · {a.passed.length} passed · {next ? 'Next plot ' + next : 'Final lot'}</small>
    </section>
  )
}

// The server has already filtered private postings from this seat's activity.
export function Settlement({ room }: { room: Snapshot }) {
  const hold = room.hold
  if (!hold || room.skipping) return null
  const row = room.activity?.findLast(item => (item.at === hold.at || (hold.kind === 'drill' && item.kind === 'settleDrill' && item.at >= hold.at)) && item.turn === room.turn && item.payments.length > 0)
  if (!row) return null
  const name = (id: string) => room.seats.find(s => s.id === id)?.name ?? 'Bank'
  return <div className="ko-settlement" key={row.revision} data-testid="settlement">
    {row.payments.map((p,i) => <div key={i}>
      <span>{name(p.from)}</span><b>→ {dollars(p.amount)} →</b><span>{name(p.to)}</span>
    </div>)}
  </div>
}
