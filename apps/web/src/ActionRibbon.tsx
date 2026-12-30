import { useEffect, useState } from 'react'
import { ArrowRight, Gavel, Landmark, TriangleAlert, Droplets } from 'lucide-react'
import type { Snapshot } from '@king/protocol'
import { colours } from '@king/config'
import { latestAction, transfers } from './board/scene'
import { CompanyLogo } from './CompanyLogo'
import { inkOn } from './PlayerKey'
import { now } from './session'

// Display public transactions above the 3D table. The CSS clock starts from
// the server's commit time, so rejoining a game never replays an old sale.
export function ActionRibbon({ room, reduced }: { room: Snapshot; reduced: boolean }) {
  const event = latestAction(room)
  const failure = event?.kind === 'bankruptcy'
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
  const movements = transfers(event)
  const payment = movements[0]
  const total = movements.reduce((sum, p) => sum + p.amount, 0)
  const samePayer = movements.every((p) => p.from === payment?.from)
  const sameRecipient = movements.every((p) => p.to === payment?.to)
  const lots = failure && room.auction?.bankrupt === seat?.id ? room.auction?.lots.length : 0
  const Company = room.auction ? Gavel : danger ? TriangleAlert : payment ? Landmark : Droplets
  return (
    <aside
      className={'action-ribbon' + (danger ? ' urgent' : '') + (reduced ? ' quiet' : '')}
      data-testid="board-event"
      key={event.revision}
    >
      {seat && !danger ? (
        <span className="event-seal" style={{ background: colours[seat.colour], color: inkOn(seat.colour) }}>
          <CompanyLogo mark={seat.mark ?? 'derrick'} size={22} />
        </span>
      ) : (
        <Company size={22} />
      )}
      <div>
        {failure && (
          <strong className="failure-stamp">
            {seat?.company || seat?.name} · Bankrupt
            {lots ? ' · ' + lots + (lots === 1 ? ' plot' : ' plots') + ' at auction' : ''}
          </strong>
        )}
        {payment ? (
          <strong className="cash-path">
            <span>{samePayer ? label(payment.from) : 'Multiple payers'}</span>
            <i>
              <ArrowRight size={17} />
            </i>
            <span>
              {sameRecipient ? label(payment.to) : new Set(movements.map((m) => m.to)).size + ' recipients'}
            </span>
            <b>${total.toLocaleString('en-US')}</b>
          </strong>
        ) : (
          !failure && <strong>{seat?.company || seat?.name}</strong>
        )}
        <span>{event.text}</span>
      </div>
    </aside>
  )
}
