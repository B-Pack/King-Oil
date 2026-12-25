import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'
import { post } from './index'
import { open, useSession } from '../session'

type SavedGame = { code: string; turn: number; name: string; solo: number | null }
export function Games({ token, close }: { token: string; close: () => void }) {
  const [games, setGames] = useState<SavedGame[]>([])
  const [failed, setFailed] = useState(false)
  const [selected, select] = useState<string>()
  const { room, busy } = useSession()
  useEffect(() => {
    if (room) return
    const request = new AbortController()
    void post<{ games: SavedGame[] }>('games', {}, token, request.signal)
      .then(({ games }) => setGames(games))
      .catch(() => {
        if (!request.signal.aborted) setFailed(true)
      })
    return () => request.abort()
  }, [token, room?.code])
  if (room) return null
  if (failed) return <small>Couldn’t load active games. Reopen your account to try again.</small>
  if (!games.length) return null
  return (
    <div className="recover-list">
      <h3>
        <Smartphone size={20} />
        Active games
      </h3>
      {games.map((g) => (
        <div key={g.code} className="recover-item">
          <div>
            <b>
              {g.name} · {g.solo ? 'Solo' : 'Table'} {g.code}
            </b>
            <small>{g.turn ? 'Turn ' + g.turn : 'Opening round or lobby'}</small>
          </div>
          {selected !== g.code ? (
            <button data-testid="move-seat" className="acct-link" onClick={() => select(g.code)}>
              Resume here
            </button>
          ) : (
            <div className="move-seat">
              <p>This moves your seat to this device and disconnects the previous controller.</p>
              <div className="acct-actions">
                <button className="acct-link" onClick={() => select(undefined)}>
                  Cancel
                </button>
                <button
                  data-testid="confirm-transfer"
                  className="cta"
                  disabled={busy}
                  onClick={() => {
                    close()
                    open({ type: 'recover', code: g.code })
                  }}
                >
                  Move seat
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
