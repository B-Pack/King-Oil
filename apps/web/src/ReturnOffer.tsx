import { useEffect, useState } from 'react'
import { ArrowRight, RotateCcw, X } from 'lucide-react'
import { Engraving } from './Engraving'
import { rememberPass, useRematchPass } from './rematch'
import { open, statusSocket, useSession } from './session'

export function ReturnOffer() {
  const pass = useRematchPass()
  const busy = useSession((s) => s.busy)
  const [offer, show] = useState<{ open: boolean; seconds: number } | null>(null)

  useEffect(() => {
    if (!pass || busy) return
    const socket = statusSocket()
    let deadline = 0
    let pending = false
    let disposed = false
    let waiting = false
    const tick = () => {
      if (!deadline) return
      const seconds = Math.ceil((deadline - Date.now()) / 1000)
      if (seconds <= 0) rememberPass(null)
      else show({ open: waiting, seconds })
    }
    const check = async () => {
      if (pending || document.hidden) return
      pending = true
      const start = Date.now()
      if (!socket.connected) socket.connect()
      try {
        const status = await socket.timeout(4500).emitWithAck('rematchStatus', pass)
        if (disposed) return
        if (!status) return rememberPass(null)
        deadline = start + status.remainingMs
        waiting = status.open
        tick()
      } catch {
        // Keep the pass for a retry after a network interruption.
      } finally {
        pending = false
      }
    }
    void check()
    const poll = setInterval(check, 15000)
    const countdown = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      disposed = true
      socket.disconnect()
      clearInterval(poll)
      clearInterval(countdown)
      document.removeEventListener('visibilitychange', check)
    }
  }, [pass, busy])

  if (!pass || !offer) return <Engraving />
  return (
    <section className="return-offer" aria-label="Rematch">
      <div>
        <RotateCcw size={16} />
        <strong>{offer.open ? 'Your table is waiting' : 'Same players, fresh field'}</strong>
        <button aria-label="Dismiss rematch" onClick={() => rememberPass(null)} disabled={busy}>
          <X size={18} />
        </button>
      </div>
      <button className="return-button" data-testid="home-rematch" disabled={busy} onClick={() => open(pass)}>
        {offer.open ? 'Join rematch' : 'Play again'}
        <ArrowRight size={18} />
      </button>
      <small>
        Available in this tab for {Math.floor(offer.seconds / 60)}:
        {String(offer.seconds % 60).padStart(2, '0')}
      </small>
    </section>
  )
}
