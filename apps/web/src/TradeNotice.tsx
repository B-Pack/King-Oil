import { useEffect, useState } from 'react'
import { ArrowRightLeft, ChevronRight } from 'lucide-react'
import type { Snapshot } from '@king/protocol'

function ReplyClock({ deadline, pausedAt, now }: { deadline: number; pausedAt?: number; now: () => number }) {
  const [time, setTime] = useState(now)
  useEffect(() => {
    if (pausedAt !== undefined) return
    const timer = setInterval(() => setTime(now()), 250)
    return () => clearInterval(timer)
  }, [now, pausedAt])
  const seconds = Math.max(0, Math.ceil((deadline - (pausedAt ?? time)) / 1000))
  return (
    <span role="timer" className="ko-reply-clock" data-testid="offer-clock">
      {pausedAt !== undefined ? 'Paused · ' : ''}
      {seconds}s
    </span>
  )
}

// The engine permits one negotiation at a time. A counter replaces the row.
// Even on a shared display, only the names come from this notification.
export function TradeNotice({
  room,
  seatId,
  review,
  now,
}: {
  room: Snapshot
  seatId?: string
  review?: () => void
  now?: () => number
}) {
  const notice = room.tradeNotice
  if (!notice) return null
  const name = (id: string) => room.seats.find((s) => s.id === id)?.name
  const title =
    seatId === notice.from
      ? 'Offer sent to ' + name(notice.to)
      : seatId === notice.to
        ? 'Trade offer from ' + name(notice.from)
        : 'Trade offer · ' + name(notice.from) + ' → ' + name(notice.to)
  return (
    <div role="status" aria-live="polite" className="ko-trades" data-testid="trade-notice">
      <ul aria-label="Pending trade offers">
        <li>
          <ArrowRightLeft aria-hidden size={18} />
          <strong>{title}</strong>
          {room.offer?.replyBy && now && (
            <ReplyClock deadline={room.offer.replyBy} pausedAt={room.offer.pausedAt} now={now} />
          )}
          {review && (
            <button data-testid="return-action" onClick={review}>
              Review <ChevronRight size={15} />
            </button>
          )}
        </li>
      </ul>
    </div>
  )
}
