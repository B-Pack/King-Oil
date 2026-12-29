import { useEffect, useRef, useState } from 'react'
import { CircleCheck, ExternalLink, Link2, Users } from 'lucide-react'
import { post } from './index'
import './providers.css'

type Login = { token: string; expires: number }
type Provider = 'google' | 'steam'
type State = {
  googleSignup?: boolean
  google: boolean
  steam: boolean
  discovery: boolean
  linkedSteam: boolean
  linkedGoogle: boolean
  password: boolean
  discoverable: boolean
}
type Match = { nickname: string; code: string }
type Prompt = { api: string; challenge: string; provider: Provider }
type Confirmation = { ticket: string; email: string; next: 'link' | 'create'; checkMail: boolean }
type Props = {
  register?: boolean
  onStep?: (active: boolean) => void
  token?: string
  onLogin: (session: Login) => void
}

export default function Providers({ token, onLogin, register, onStep }: Props) {
  const [state, setState] = useState<State>()
  const [confirmation, confirm] = useState<Confirmation>()
  const [prompt, setPrompt] = useState<Prompt>()
  const [matches, setMatches] = useState<Match[]>()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const popup = useRef<Window | null>(null)
  const controller = useRef<AbortController | null>(null)
  const refresh = async (signal: AbortSignal) => {
    const next = await post<State>('providers', {}, token, signal)
    if (!signal.aborted) setState(next)
  }

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    controller.current?.abort()
    const c = new AbortController()
    controller.current = c
    setError('')
    setNote('')
    setBusy(true)
    try {
      await action(c.signal)
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Could not reach the game server.')
    } finally {
      if (!c.signal.aborted) setBusy(false)
    }
  }

  function dismiss() {
    popup.current?.close()
    popup.current = null
    onStep?.(false)
    confirm(undefined)
    setPrompt(undefined)
    setCode('')
  }
  useEffect(() => {
    void run(refresh)
    return () => {
      controller.current?.abort()
      popup.current?.close()
    }
  }, [token])

  function begin(provider: Provider) {
    dismiss()
    const tab = window.open('about:blank', '_blank', 'popup,width=540,height=680')
    if (!tab) return setError('Allow pop-ups for this site to continue.')
    popup.current = tab
    void run(async (signal) => {
      try {
        const { api, url, challenge } = await post<{ api: string; url: string; challenge: string }>(
          'providers/start',
          { provider },
          token,
          signal,
        )
        if (signal.aborted) return
        const target = new URL(url)
        const expected = provider === 'google' ? 'https://accounts.google.com' : 'https://steamcommunity.com'
        if (
          target.origin !== expected ||
          new URL(import.meta.env.VITE_SERVER_URL || location.origin).origin !== api
        )
          throw Error('The account service is not configured for this site.')
        onStep?.(true)
        setPrompt({ api, challenge, provider })
        tab.location.replace(url)
      } catch (e) {
        tab.close()
        throw e
      }
    })
  }
  function finish(proof: string, automatic = false) {
    if (!prompt || busy) return
    // Return focus to the game for any account conflict or sign-in error.
    // Keep the manual form open on typos so the player can correct them.
    if (automatic) dismiss()
    void run(async (signal) => {
      const result = await post<Login | { ok: true } | Confirmation>(
        'providers/finish',
        { challenge: prompt.challenge, proof, interactive: !token && state?.googleSignup ? true : undefined },
        token,
        signal,
      )
      if (signal.aborted) return
      dismiss()
      if ('token' in result) return onLogin(result)
      if ('ticket' in result) {
        confirm(result)
        onStep?.(true)
        return
      }
      await refresh(signal)
      setNote(
        prompt.provider === 'google' ? 'Google sign-in enabled.' : 'Steam linked. Friend discovery is off.',
      )
    })
  }
  useEffect(() => {
    if (!prompt) return
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== prompt.api ||
        event.source !== popup.current ||
        event.data?.type !== 'king-oil-proof'
      )
        return
      if (typeof event.data.proof === 'string' && /^\d{8}$/.test(event.data.proof))
        finish(event.data.proof, true)
      else {
        dismiss()
        setError('Verification was cancelled or expired. Try again.')
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [prompt, busy, token])

  function update(path: string, body: object, message: string) {
    void run(async (signal) => {
      await post('providers/' + path, body, token, signal)
      if (signal.aborted) return
      setMatches(undefined)
      await refresh(signal)
      setNote(message)
    })
  }
  function discover() {
    setMatches(undefined)
    void run(async (signal) => {
      const result = await post<{ suggestions: Match[] }>('providers/suggestions', {}, token, signal)
      if (!signal.aborted) setMatches(result.suggestions)
    })
  }
  function request(match: Match) {
    void run(async (signal) => {
      await post('friends', { type: 'request', code: match.code }, token, signal)
      if (signal.aborted) return
      setMatches((list) => list?.filter((row) => row.code !== match.code))
      setNote('Request sent to ' + match.nickname + '.')
    })
  }

  if (!state)
    return token ? <p role={error ? 'alert' : 'status'}>{error || 'Checking linked accounts…'}</p> : null
  if (!token && !state.google)
    return register ? (
      <small>Google sign-up is unavailable on this server. You can register by email below.</small>
    ) : null
  function link(provider: Provider, linked: boolean) {
    const name = provider === 'steam' ? 'Steam' : 'Google'
    return linked ? (
      <div className="provider-row">
        <span>
          <CircleCheck size={17} aria-hidden /> {name} linked
        </span>
        <button
          type="button"
          disabled={busy || (provider === 'google' && !state?.password)}
          className="acct-link"
          onClick={() => update('unlink', { provider }, name + ' disconnected.')}
        >
          Unlink {name}
        </button>
      </div>
    ) : (
      <button type="button" className="provider-button" disabled={busy} onClick={() => begin(provider)}>
        {token ? 'Link ' + name : register ? 'Sign up with Google' : 'Continue with Google'}
        <ExternalLink size={16} aria-hidden />
      </button>
    )
  }

  return (
    <div className="providers" data-testid="providers">
      {token && (
        <h3>
          <Link2 size={20} aria-hidden /> Linked accounts
        </h3>
      )}
      {confirmation ? (
        <form
          className="provider-confirm"
          method="post"
          onSubmit={(e) => {
            e.preventDefault()
            const fields = new FormData(e.currentTarget)
            const { ticket, next } = confirmation
            void run(async (signal) => {
              try {
                const session = await post<Login>(
                  'providers/confirm',
                  { ticket, next, ...Object.fromEntries(fields) },
                  undefined,
                  signal,
                )
                if (!signal.aborted) onLogin(session)
              } catch (e) {
                if (!signal.aborted && next === 'link') {
                  dismiss()
                  throw Error(
                    (e instanceof Error ? e.message : 'Could not link Google.') +
                      ' Start Google sign-in again.',
                  )
                }
                throw e
              }
            })
          }}
        >
          <b>{confirmation.next === 'link' ? 'Link your King Oil account' : 'Choose your player name'}</b>
          <span className="provider-identity">
            <CircleCheck size={18} />
            {confirmation.email}
          </span>
          {confirmation.next === 'link' ? (
            <>
              <p>
                This email already has a King Oil account. Enter its password once to keep your username,
                games, friends and presets. Both sign-in methods will work.
              </p>
              <input type="hidden" autoComplete="username" value={confirmation.email} />
              <label>
                King Oil password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Custom username
                <input name="nickname" autoComplete="nickname" maxLength={24} required pattern=".*\S.*" />
              </label>
              <small>
                Your nickname is visible to friends. You can change it in Edit profile. No King Oil password
                is needed.
              </small>
              {confirmation.checkMail && (
                <label>
                  Email verification code
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{8}"
                    maxLength={8}
                    required
                  />
                  <small>
                    Google doesn’t manage this mailbox. Enter the eight digits we emailed you before this
                    sign-in expires.
                  </small>
                </label>
              )}
            </>
          )}
          <button className="cta" disabled={busy}>
            {confirmation.next === 'link' ? 'Link Google and sign in' : 'Create my account'}
          </button>
          <button
            type="button"
            disabled={busy}
            className="acct-link"
            onClick={() => {
              dismiss()
              setError('')
            }}
          >
            Cancel
          </button>
        </form>
      ) : prompt ? (
        <div className="provider-section">
          <b>Complete verification with {prompt.provider === 'google' ? 'Google' : 'Steam'}</b>
          <small>Return here after signing in. If the new window stays open, enter the code it shows.</small>
          <label>
            Verification code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              autoComplete="off"
              inputMode="numeric"
              placeholder="8 digits"
            />
          </label>
          <div className="provider-row">
            <button
              type="button"
              className="acct-link"
              disabled={busy}
              onClick={() => {
                dismiss()
                setError('')
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="provider-button"
              disabled={busy || code.length !== 8}
              onClick={() => finish(code)}
            >
              Verify
            </button>
          </div>
        </div>
      ) : (
        <>
          {(state.google || state.linkedGoogle) && (
            <div className="provider-section">
              {link('google', state.linkedGoogle)}
              {!token ? (
                <small>
                  {state.googleSignup
                    ? 'New players can choose a username without creating a password. Already registered? Use the same email to link your account.'
                    : 'Already registered? Sign in by email to link Google.'}
                </small>
              ) : !state.linkedGoogle ? (
                <small>
                  Choose your King Oil email. Your username, game history, friends and presets stay on this
                  account.
                </small>
              ) : !state.password ? (
                <small>To unlink, set a password first through email recovery.</small>
              ) : null}
            </div>
          )}
          {!token && <div className="provider-divider">or use email</div>}
          {token && (state.steam || state.linkedSteam) && (
            <div className="provider-section">
              {link('steam', state.linkedSteam)}
              {!state.linkedSteam ? (
                <small>Link your Steam profile to find friends. Discovery is optional.</small>
              ) : state.discovery || state.discoverable ? (
                <>
                  <label className="provider-consent">
                    <input
                      type="checkbox"
                      checked={state.discoverable}
                      disabled={busy}
                      onChange={(e) =>
                        update(
                          'discovery',
                          { enabled: e.target.checked },
                          e.target.checked ? 'Discovery enabled.' : 'Discovery disabled.',
                        )
                      }
                    />
                    Let Steam friends find me
                  </label>
                  <small>
                    Only other players who opt in can see your nickname and friend code through Steam.
                    Checking your list sends your Steam ID to Steam. King Oil discards the list after
                    matching.
                  </small>
                  {state.discoverable && state.discovery && (
                    <button type="button" className="provider-button" disabled={busy} onClick={discover}>
                      <Users size={18} aria-hidden /> Find Steam friends
                    </button>
                  )}
                  {matches?.length === 0 && <p role="status">No new matches.</p>}
                  {matches?.map((match) => (
                    <div className="provider-row" key={match.code}>
                      <span>
                        {match.nickname} <small>{match.code}</small>
                      </span>
                      <button
                        type="button"
                        className="acct-link"
                        disabled={busy}
                        onClick={() => request(match)}
                      >
                        Send request
                      </button>
                    </div>
                  ))}
                </>
              ) : (
                <small>Steam friend discovery is unavailable on this server.</small>
              )}
            </div>
          )}
          {token && !state.google && !state.steam && !state.linkedGoogle && !state.linkedSteam && (
            <p>
              Google and Steam connections are unavailable on this server. You can still add friends with a
              friend code.
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {(busy || note) && <small role="status">{busy ? 'Please wait…' : note}</small>}
    </div>
  )
}
