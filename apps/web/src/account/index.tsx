import { rememberPass } from '../rematch'
import { reasonLabels } from '../PlayerKey'
import Social from './Social'
import Providers from './Providers'
import { Games } from './Games'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, LogOut, Trophy, Play } from 'lucide-react'
import type { Replay } from '@king/protocol'
import { GameReplay } from '../GameReplay'
import { ordinal } from '@king/config'
import './account.css'

const api = new URL(import.meta.env.VITE_SERVER_URL || location.origin)
const secure =
  window.isSecureContext &&
  (api.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname))
const key = 'king-oil:account'
type Login = { token: string; expires: number }
type Result = {
  replay?: number
  income?: number
  attempts?: number
  discoveries?: number
  at: number
  name: string
  company?: string
  place?: number
  players: number
  tied: boolean
  turns: number
  solo: boolean
  drilling: string
  reason: keyof typeof reasonLabels
  score: number | null
}
type History = { email: string; games: Result[]; next?: number }
type Props = { extended: boolean; friends?: boolean; close: () => void; onChange: () => void }

export function accountToken(): string | undefined {
  if (!secure) return
  try {
    const session: Login | null = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (session && session.expires > Date.now() && /^[\w-]{43}$/.test(session.token)) return session.token
  } catch {
    // Guest play remains available with missing or inaccessible account storage.
  }
}

class Failure extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
const failure = (error: unknown) =>
  error instanceof Failure ? error.message : 'Cannot reach the server. Please try again.'

export async function post<T>(route: string, data: object, token?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(new URL('/account/' + route, api), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    credentials: 'omit',
    cache: 'no-store',
    // A player can leave the home screen immediately after applying a setup.
    keepalive: route === 'presets' && !signal,
    redirect: 'error',
    referrerPolicy: 'origin',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
    body: JSON.stringify(data),
  })
  const body = await response.json()
  if (!response.ok) throw new Failure(body.error ?? 'Please try again later.', response.status)
  return body
}

function GameResult({ game, replay }: { game: Result; replay: (id: number) => void }) {
  const date = new Date(game.at)
  return (
    <li data-testid="account-game">
      <details>
        <summary>
          <span className={'acct-place' + (game.place === 1 ? ' acct-first' : '')}>
            {game.tied && <small>Tied</small>}
            {game.place ? ordinal(game.place) : '—'}
            <small>of {game.players}</small>
          </span>
          <span>
            <strong>{game.name}</strong>
            <small>
              {game.solo ? 'Solo' : 'Table'} ·{' '}
              <time dateTime={date.toISOString()}>
                {date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
              </time>
            </small>
          </span>
          <ChevronDown size={18} aria-hidden />
        </summary>
        <div className="acct-details">
          {game.company && <strong>{game.company}</strong>}
          <p>{game.score === null ? 'Bankrupt' : 'Net worth $' + game.score.toLocaleString('en-US')}</p>
          <p>
            {reasonLabels[game.reason]} · {game.turns} {game.turns === 1 ? 'turn' : 'turns'}
          </p>
          <p>
            Drilling ·{' '}
            {game.drilling === 'hard' ? 'Hard (original)' : game.drilling === 'medium' ? 'Medium' : 'Easy'}
          </p>
          {game.attempts !== undefined && (
            <p>
              {game.discoveries} discoveries in {game.attempts} attempts · $
              {game.income?.toLocaleString('en-US')} income
            </p>
          )}
          {game.replay && (
            <button data-testid="account-replay" className="cta outline" onClick={() => replay(game.replay!)}>
              <Play /> Replay game
            </button>
          )}
        </div>
      </details>
    </li>
  )
}

const submitText = {
  login: 'Sign in',
  register: 'Create account',
  verify: 'Verify and sign in',
  forgot: 'Email reset code',
  reset: 'Reset password',
}
type Mode = keyof typeof submitText

export default function Account({ close, onChange, friends, extended }: Props) {
  const [tab, setTab] = useState<'Games' | 'Friends' | 'Connections'>(friends ? 'Friends' : 'Games')
  function login(result: Login) {
    try {
      sessionStorage.setItem(key, JSON.stringify(result))
    } catch {
      void post('logout', {}, result.token).catch(() => {})
      setError('Allow tab storage to sign in on this device.')
      return
    }
    setProviderStep(false)
    setToken(result.token)
    onChange()
  }
  const [token, setToken] = useState(accountToken)
  const [history, setHistory] = useState<History>()
  const [replay, setReplay] = useState<Replay>()
  const [mode, setMode] = useState<Mode>('login')
  const [providerStep, setProviderStep] = useState(false)
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const pending = useRef<AbortController | null>(null)
  const verifying = mode === 'verify' || mode === 'reset'

  function change(next: Mode) {
    setProviderStep(false)
    setMode(next)
    setNote('')
    setError('')
  }

  function forget() {
    sessionStorage.removeItem(key)
    setToken(undefined)
    setAddress('')
    setHistory(undefined)
    setReplay(undefined)
    change('login')
    onChange()
  }

  async function run(request: (signal: AbortSignal) => Promise<void>) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    setNote('')
    try {
      await request(controller.signal)
    } catch (error) {
      if (controller.signal.aborted) return
      if (token && error instanceof Failure && error.status === 401) forget()
      setError(failure(error))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function loadReplay(id: number) {
    void run(async (signal) => {
      const saved = await post<Replay>('replay', { id }, token, signal)
      if (!signal.aborted) setReplay(saved)
    })
  }

  function load(before?: number) {
    void run(async (signal) => {
      const page = await post<History>('history', { before }, token, signal)
      if (!signal.aborted)
        setHistory({
          ...page,
          games: before && history ? [...history.games, ...page.games] : page.games,
        })
    })
  }

  useEffect(() => {
    if (token) load()
    return () => pending.current?.abort()
  }, [token])

  async function logout() {
    rememberPass(null)
    setBusy(true)
    forget()
    try {
      await post('logout', {}, token)
      setNote('Signed out. Games already linked will stay in your history.')
    } catch {
      setError('Signed out here. The server could not confirm session revocation.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    void run(async (signal) => {
      const route = mode === 'verify' ? 'register' : mode
      const result = await post<Login | { verify: true } | { ok: true }>(
        route,
        Object.fromEntries(fields),
        undefined,
        signal,
      )
      if (signal.aborted) return
      if ('verify' in result) {
        change(mode === 'forgot' ? 'reset' : 'verify')
      } else if ('token' in result) {
        login(result)
      } else {
        change('login')
        setNote('Password changed. Sign in again on each device.')
      }
    })
  }

  if (!secure)
    return (
      <div className="acct">
        <p>
          Open King Oil over HTTPS or on localhost to protect your password. Guest play is available here.
        </p>
        <button className="cta outline" onClick={close}>
          Continue as guest
        </button>
      </div>
    )

  if (token && replay)
    return <GameReplay replay={replay} exit={() => setReplay(undefined)} back="Game history" />

  if (token)
    return (
      <div className="acct" data-testid="account-history">
        <div className="acct-login">
          <span>{history?.email ?? 'Player account'}</span>
          <button className="acct-link" onClick={logout} data-testid="account-logout">
            <LogOut size={16} aria-hidden /> Sign out
          </button>
        </div>
        {extended && (
          <nav className="acct-tabs" aria-label="Account">
            {(['Games', 'Friends', 'Connections'] as const).map((name) => (
              <button
                key={name}
                data-testid={'tab-' + name}
                aria-pressed={name === tab}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </nav>
        )}
        {extended && tab === 'Friends' ? (
          <Social token={token} close={close} />
        ) : extended && tab === 'Connections' ? (
          <Providers token={token} onLogin={login} />
        ) : (
          <>
            {extended && <Games token={token} close={close} />}
            <h3>
              <Trophy size={20} aria-hidden /> Game history
            </h3>
            {history &&
              (history.games.length ? (
                <ol>
                  {history.games.map((game, i) => (
                    <GameResult key={i} game={game} replay={loadReplay} />
                  ))}
                </ol>
              ) : (
                <p>
                  No completed games yet. Sign in on your player device before a game ends to save your
                  result, even if you sign out during play.
                </p>
              ))}
            {error && <p role="alert">{error}</p>}
            {busy && <p role="status">Loading history…</p>}
            {!busy && (error || history?.next) && (
              <button className="acct-link" onClick={() => load(history?.next)}>
                {error ? 'Try again' : 'Show older games'}
              </button>
            )}
          </>
        )}
        <button className="cta outline" onClick={close}>
          Done
        </button>
      </div>
    )

  return (
    <div className="acct">
      {mode === 'login' || mode === 'register' ? (
        <p>Keep your game history, friends and saved presets across devices.</p>
      ) : mode === 'forgot' ? (
        <p>Enter your account email to request a password reset.</p>
      ) : (
        <p role="status">
          {mode === 'verify'
            ? 'If this address is available, check your inbox for a verification code.'
            : 'If this address has an account, check your inbox for a reset code.'}{' '}
          Use the latest code within 15 minutes.
        </p>
      )}
      {extended && (mode === 'login' || mode === 'register') && (
        <Providers key={mode} register={mode === 'register'} onStep={setProviderStep} onLogin={login} />
      )}
      {!providerStep && (
        <>
          <form onSubmit={submit} method="post">
            <label>
              Email
              <input
                data-testid="account-email"
                required
                name="email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                maxLength={254}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                readOnly={verifying || busy}
              />
            </label>
            {verifying && (
              <label key="code">
                Email code
                <input
                  data-testid="account-code"
                  name="code"
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  maxLength={8}
                  placeholder="8 digits"
                  required
                />
              </label>
            )}
            {mode !== 'forgot' && (
              <label key={mode === 'verify' ? 'register' : mode}>
                {mode === 'reset' ? 'New password' : 'Password'}
                <input
                  data-testid="account-password"
                  type="password"
                  name="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  aria-describedby={mode === 'login' ? undefined : 'acct-password-hint'}
                  minLength={12}
                  maxLength={128}
                  required
                />
                {mode !== 'login' && <small id="acct-password-hint">Use at least 12 characters.</small>}
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            {note && <p role="status">{note}</p>}
            <button className="cta" disabled={busy} data-testid="account-submit">
              {busy ? 'Please wait…' : submitText[mode]}
            </button>
          </form>

          <div className="acct-actions">
            {mode === 'login' ? (
              <>
                <button
                  className="acct-link"
                  data-testid="account-register"
                  disabled={busy}
                  onClick={() => change('register')}
                >
                  Create account
                </button>
                <button
                  className="acct-link"
                  data-testid="account-forgot"
                  disabled={busy}
                  onClick={() => change('forgot')}
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <>
                <button className="acct-link" disabled={busy} onClick={() => change('login')}>
                  Back to sign in
                </button>
                {verifying && (
                  <button
                    className="acct-link"
                    disabled={busy}
                    onClick={() => change(mode === 'verify' ? 'register' : 'forgot')}
                  >
                    Request another code
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
      <button className="cta outline" onClick={close}>
        Continue as guest
      </button>
    </div>
  )
}
