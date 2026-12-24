import { useEffect, useState } from 'react'
import { ArrowRight, Gavel, Landmark, TriangleAlert, Droplets } from 'lucide-react'
import type { Snapshot } from '@king/protocol'
import { colours } from '@king/config'
import { now } from './session'

// Display public transactions above the 3D table. The CSS clock starts from
// the server's commit time, so rejoining a game never replays an old sale.
export function ActionRibbon({ room, reduced }: { room: Snapshot; reduced: boolean }) {
  const event = room.activity?.at(-1)
  const [expired, expire] = useState(0)
  const danger = (!!room.auction && !room.hold) || room.phase === 'debt' || event?.kind === 'bankruptcy'
  const duration = danger ? 5200 : 2600
  const start = event?.at ?? 0
  useEffect(() => {
    if (!start) return
    const timer = setTimeout(() => expire(start), Math.max(1, start + duration - now()))
    return () => clearTimeout(timer)
  }, [start, duration])
  if (
    !event ||
    event.kind === 'drill' ||
    room.skipping ||
    room.phase === 'finished' ||
    room.paused ||
    room.hold?.kind === 'drawOrder' ||
    start === expired ||
    now() > start + duration
  )
    return null
  const seat = room.seats.find((s) => s.id === event.seatId)
  const label = (id: string) => {
    const p = room.seats.find((s) => s.id === id)
    return p?.company || p?.name || 'Bank'
  }
  const payment = event.payments.at(-1)
  const Company = room.auction ? Gavel : danger ? TriangleAlert : payment ? Landmark : Droplets
  return (
    <aside
      className={'action-ribbon' + (danger ? ' urgent' : '') + (reduced ? ' quiet' : '')}
      data-testid="board-event"
      key={event.revision}
    >
      <Company size={19} style={{ color: seat ? colours[seat.colour] : undefined }} />
      <div>
        {payment ? (
          <strong className="cash-path">
            <span>{label(payment.from)}</span>
            <i>
              <ArrowRight size={17} />
            </i>
            <span>{label(payment.to)}</span>
            <b>${payment.amount.toLocaleString('en-US')}</b>
          </strong>
        ) : (
          <strong>{seat?.company || seat?.name}</strong>
        )}
        <span>{event.text}</span>
      </div>
    </aside>
  )
}
