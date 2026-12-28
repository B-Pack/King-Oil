import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Snapshot } from '@king/protocol'
import { muteOffers } from './session'

export function OfferPreference({
  room,
  muted,
  connected,
}: {
  room: Snapshot
  muted: boolean
  connected: boolean
}) {
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState('')
  async function change() {
    setChanging(true)
    setError(await muteOffers(room.code, !muted))
    setChanging(false)
  }
  return (
    <div className="ko-offer-pref">
      <button
        className="toggle"
        role="switch"
        aria-checked={!muted}
        aria-describedby="offer-info"
        disabled={changing || !connected}
        onClick={change}
      >
        Receive computer offers
        <span>{!muted && <Check size={15} />}</span>
      </button>
      <small id="offer-info">
        {room.offer?.replyBy ? 'Your current negotiation stays open. ' : ''}
        {muted
          ? 'Computers won’t start new deals with you in this game.'
          : 'Applies only to your seat in this game.'}{' '}
        You can still start trades.
      </small>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
