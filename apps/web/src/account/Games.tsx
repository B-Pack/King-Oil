import { useEffect, useState } from 'react'
import { Archive, Smartphone } from 'lucide-react'
import { soloSaveLimit } from '@king/protocol'
import { post } from './index'
import { closeSoloSave, open, useSession } from '../session'

type SavedGame = {
  code: string
  turn: number
  name: string
  solo: number | null
  soloSeat?: string
  paused: number
  touched: number
}
type Choice = { code: string; action: 'close' | 'resume' }

export function Games({ token, close }: { token: string; close: () => void }) {
  const [games, setGames] = useState<SavedGame[]>()
  const [failed, setFailed] = useState(false)
  const [selected, select] = useState<Choice>()
  const [error, warn] = useState('')
  const [closing, setClosing] = useState(false)
  const { room, busy, soloSave } = useSession()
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
  if (room)
    return room.solo && room.phase !== 'finished' && soloSave === 'saved' ? (
      <small role="status">
        This solo game is saved. Use Save &amp; exit in Settings to pause and return home.
      </small>
    ) : null
  if (failed) return <small>Couldn’t load active games. Reopen your account to try again.</small>
  if (!games) return <small>Loading saves…</small>
  const solos = games.filter((g) => g.solo)
  const tables = games.filter((g) => !g.solo)

  async function remove(game: SavedGame) {
    if (!game.soloSeat || closing) return
    setClosing(true)
    const message = await closeSoloSave(token, game.code, game.soloSeat)
    setClosing(false)
    warn(message)
    if (!message) setGames((items) => items?.filter((g) => g.code !== game.code))
    select(undefined)
  }
  function row(g: SavedGame) {
    const choice = selected?.code === g.code ? selected.action : null
    return (
      <div key={g.code} className="recover-item" data-testid={g.solo ? 'solo-save' : 'active-table'}>
        <div>
          <b>
            {g.name} · {g.solo ? 'Solo' : 'Table'} {g.code}
          </b>
          <small>
            {g.paused ? 'Paused · ' : ''}
            {g.turn ? 'Turn ' + g.turn : g.solo ? 'Opening round' : 'Opening round or lobby'}
            {!!g.solo && ' · ' + new Date(g.touched).toLocaleDateString()}
          </small>
        </div>
        {!choice ? (
          <div className="save-actions">
            <button
              disabled={closing}
              data-testid="move-seat"
              className="acct-link"
              onClick={() => select({ code: g.code, action: 'resume' })}
            >
              Resume here
            </button>
            {g.soloSeat && (
              <button
                disabled={closing}
                className="acct-link close-save"
                onClick={() => select({ code: g.code, action: 'close' })}
              >
                Close game
              </button>
            )}
          </div>
        ) : (
          <div className="move-seat">
            <p>
              {choice === 'close'
                ? 'Permanently close this solo game on all devices? Progress will be lost. No win or loss will be recorded.'
                : 'This moves your seat to this device and disconnects the previous controller.'}
            </p>
            <div className="acct-actions">
              <button className="acct-link" disabled={closing} onClick={() => select(undefined)}>
                Cancel
              </button>
              {choice === 'close' ? (
                <button
                  data-testid="confirm-close-save"
                  className="cta"
                  disabled={closing}
                  onClick={() => void remove(g)}
                >
                  Close permanently
                </button>
              ) : (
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
              )}
            </div>
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="recover-list">
      <section className="solo-saves">
        <h3>
          <Archive size={20} /> Solo saves{' '}
          <span data-testid="save-count">
            {solos.length} / {soloSaveLimit}
          </span>
        </h3>
        <small>
          {solos.length >= soloSaveLimit
            ? 'Finish or close a game to free a slot.'
            : 'Signed-in solo games save automatically until you finish or close them.'}
        </small>
        {solos.map(row)}
        {error && <p role="alert">{error}</p>}
      </section>
      {tables.length > 0 && (
        <>
          <h3>
            <Smartphone size={20} /> Active games
          </h3>
          {tables.map(row)}
        </>
      )}
    </div>
  )
}
