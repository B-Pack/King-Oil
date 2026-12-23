import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  House,
  Monitor,
  Pause,
  Play,
  Smartphone,
  X,
  WifiOff,
  Landmark,
} from 'lucide-react'
import { bands, colours, plots, sites } from '@king/config'
import type { Colour, Snapshot, Seat, Strike, Preview } from '@king/protocol'
import { open, resume, saved, send, useSession, now } from './session'
import { Engraving } from './Engraving'

export const money = (amount: number) => '$' + amount.toLocaleString('en-US')
const marks = { red: '●', blue: '◆', yellow: '▲', white: '■' }
export function Join({ code }: { code: string }) {
  const [colour, set] = useState<Colour>('red')
  const [name, setName] = useState('')
  const [invite, setCode] = useState(code)
  const { busy } = useSession()
  const last = saved()
  return (
    <form
      className="paper join"
      onSubmit={(e) => {
        e.preventDefault()
        open({ type: 'join', name: name.trim(), code: invite, colour })
      }}
    >
      <div className="smallbrand">KING OIL</div>
      <h1>Join a game</h1>
      <label>
        Room code
        <input
          autoComplete="off"
          name="code"
          placeholder="ABC123"
          pattern="[A-Z2-9]{6}"
          value={invite}
          onChange={(e) =>
            setCode(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z2-9]/g, '')
                .slice(0, 6),
            )
          }
          required
        />
      </label>
      <label>
        Player name
        <input
          autoComplete="nickname"
          name="name"
          maxLength={24}
          value={name}
          placeholder="Your name"
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>
      <fieldset>
        <legend>Player colour</legend>
        <div className="swatches">
          {Object.keys(marks).map((key) => {
            const value = key as Colour
            return (
              <button
                type="button"
                key={key}
                aria-pressed={value === colour}
                aria-label={key}
                onClick={() => set(value)}
              >
                <span style={{ color: colours[value] }}>{marks[value]}</span>
                {key}
              </button>
            )
          })}
        </div>
      </fieldset>
      <button className="cta" disabled={busy || !name.trim() || invite.length !== 6}>
        Join room <ArrowRight />
      </button>
      {last?.seatId && last.code === invite && (
        <button className="plain" type="button" onClick={() => resume(last)}>
          Resume my seat
        </button>
      )}
      <a href="#/" className="plain">
        Back to home
      </a>
    </form>
  )
}

export function Title({ rules, publicCash }: { rules: () => void; publicCash: boolean }) {
  const busy = useSession((s) => s.busy)
  const last = saved()
  return (
    <section className="paper titlecard">
      <div className="eyeline">
        <span>★</span> 1974 EDITION <span>★</span>
      </div>
      <h1>KING OIL</h1>
      <Engraving />
      <div className="players">
        2 PLAYERS <b>◆</b> 1 TV <b>◆</b> 2 PHONES
      </div>
      <button className="cta" disabled={busy} onClick={() => open({ type: 'create', publicCash })}>
        <Monitor /> Host game
      </button>
      <a className="cta outline" href="#/join">
        <Smartphone /> Join game
      </a>
      {last && (
        <button className="plain resume" onClick={() => resume(last)} disabled={busy}>
          <Play size={16} />
          Resume {last.code}
        </button>
      )}
      <button className="plain" onClick={rules}>
        <BookOpen size={18} />
        How to play
      </button>
    </section>
  )
}

function Code({ code }: { code: string }) {
  const [src, setSrc] = useState('')
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    async function generate() {
      const { default: QR } = await import('qrcode')
      const origin = await fetch('/health')
        .then((r) => r.json())
        .then((info) => info.lanOrigin)
        .catch(() => undefined)
      const link = new URL(location.href)
      if (origin) link.host = new URL(origin).host
      link.hash = '/join/' + code
      const png = await QR.toDataURL(link.href, {
        width: 384,
        margin: 3,
        color: { dark: '#133e32', light: '#fffdf1' },
      })
      if (live) {
        setSrc(png)
        setUrl(link.href)
      }
    }
    void generate()
    return () => {
      live = false
    }
  }, [code])
  return (
    <div className="invite">
      {src && (
        <a href={url} target="_blank" rel="noreferrer">
          <img width="148" height="148" alt="Scan to join" src={src} />
        </a>
      )}
      <div>
        Room code<strong data-testid="room-code">{code}</strong>
      </div>
      {url && <small>{new URL(url).host}</small>}
    </div>
  )
}

function Roster({ room }: { room: Snapshot }) {
  const lobby = room.phase === 'lobby'
  const wells = (seat: Seat) => room.strikes.filter((s) => s.seatId === seat.id && s.outcome !== 'dry').length
  return (
    <div className="roster">
      {[0, 1].map((i) => {
        const seat = room.seats[i]
        if (!seat)
          return (
            <div key={i} className="empty-seat">
              Waiting for player {i + 1}…
            </div>
          )
        return (
          <div className={seat.id === room.active ? 'active' : ''} key={seat.id}>
            <span className="marker" style={{ color: colours[seat.colour] }}>
              {marks[seat.colour]}
            </span>
            <div>
              <strong>{seat.name}</strong>
              {!lobby && (
                <small>
                  {seat.plot ? 'Plot ' + seat.plot : 'No land'} · {wells(seat)}{' '}
                  {wells(seat) === 1 ? 'well' : 'wells'}
                </small>
              )}
            </div>
            {!seat.connected ? (
              <WifiOff size={18} />
            ) : lobby ? (
              <small>
                {seat.ready ? (
                  <>
                    <Check size={15} />
                    Ready
                  </>
                ) : (
                  'Joined'
                )}
              </small>
            ) : seat.cash !== null ? (
              money(seat.cash)
            ) : (
              'Private'
            )}
            {lobby && (
              <button
                aria-label={'Remove ' + seat.name}
                className="remove"
                onClick={() => send({ type: 'remove', seatId: seat.id })}
              >
                <X size={16} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function Result({ strike }: { strike: Strike }) {
  const n = bands[strike.outcome]
  return (
    <div className="result" data-testid="tv-result">
      <div className="gauge" aria-hidden>
        {['#2866d0', '#dd3c2b', '#f5bd2a'].map((background, i) => (
          <i key={i} style={{ background: i < n ? background : '#c9c1a9' }} />
        ))}
      </div>
      <div>
        <b>
          {strike.outcome === 'dry' ? 'Dry hole' : strike.outcome + ' oil'} · {money(strike.cost)}
        </b>
        <small>
          Site {strike.siteId} · {n} {n === 1 ? 'band' : 'bands'} exposed
        </small>
      </div>
    </div>
  )
}

export function GamePanel({
  room,
  exit,
  animation,
  duration,
  skip,
}: {
  room: Snapshot
  exit: () => void
  animation: Strike | null
  duration: number
  skip: () => void
}) {
  const { busy, connected } = useSession()
  const [shown, reveal] = useState(0)
  useEffect(() => {
    if (!animation) return
    const t = setTimeout(() => reveal(animation.at), Math.max(0, animation.at + duration / 2 - now()))
    return () => clearTimeout(t)
  }, [animation, duration])
  const { phase, code, seats, bank, paused } = room
  const active = seats.find((s) => s.id === (animation?.seatId ?? room.active))
  const ended = phase === 'finished'
  const last = room.strikes.at(-1)
  return (
    <section className="paper gamepanel">
      <header>
        <span className="smallbrand">KING OIL</span>
        <button aria-label="Back to home" onClick={exit}>
          <House size={20} />
        </button>
      </header>
      {!connected && <strong role="status">Reconnecting…</strong>}
      {phase === 'lobby' ? (
        <>
          <h2>Join the table</h2>
          <p>Scan on each phone or enter the room code.</p>
          <Code code={code} />
          <Roster room={room} />
          <button
            className="cta"
            onClick={() => send({ type: 'start' })}
            disabled={!connected || busy || seats.length !== 2 || seats.some((s) => !s.ready || !s.connected)}
          >
            <Play />
            Start game
          </button>
          <small>
            {seats.length === 2 && seats.every((s) => s.connected && s.ready)
              ? 'Both players are ready.'
              : 'Both players must be ready.'}
          </small>
        </>
      ) : (
        <>
          <div className="eyeline">
            {animation
              ? 'Drilling'
              : ended
                ? 'Practice complete'
                : phase === 'land'
                  ? 'Land purchase'
                  : 'Turn ' + room.turn}
          </div>
          <h2 data-testid="tv-turn">{paused ? 'Game paused' : (active?.name ?? 'Session over')}</h2>
          {!ended && (
            <p>
              {paused
                ? 'Resume when everyone is ready.'
                : animation
                  ? 'Testing site ' + animation.siteId + '…'
                  : phase === 'land'
                    ? 'Choose a property on your phone.'
                    : 'Choose a drill site on your phone.'}
            </p>
          )}
          {animation ? (
            <div className="drilling" aria-live="polite">
              {shown === animation.at ? (
                <Result strike={animation} />
              ) : (
                <div className="waiting">Lowering the plunger…</div>
              )}
              <button className="plain" onClick={skip}>
                Skip animation <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <>
              <Roster room={room} />
              <div className="reserve">
                <Landmark size={18} /> Bank <b>{money(bank)}</b>
              </div>
              {last && <Result strike={last} />}
              <div className="log">
                <b>Recent activity</b>
                {room.events
                  .slice(-3)
                  .reverse()
                  .map((event, i) => (
                    <p key={i}>{event}</p>
                  ))}
              </div>
              {ended ? (
                <button className="cta" onClick={exit}>
                  Back to home
                </button>
              ) : (
                <button
                  className="cta outline"
                  disabled={busy || !connected}
                  onClick={() => send({ type: 'pause', paused: !paused })}
                >
                  {paused ? <Play /> : <Pause />}
                  {paused ? 'Resume play' : 'Pause game'}
                </button>
              )}
            </>
          )}
          <small>Room {code} · One drill per turn</small>
        </>
      )}
    </section>
  )
}

export function Inspect({
  target,
  seat,
  clear,
}: {
  target: NonNullable<Preview>
  seat?: Seat
  clear?: () => void
}) {
  const plot = plots[target.plot - 1]
  return (
    <div className="inspect" data-testid="inspect">
      <b>Plot {plot.id}</b> · {money(plot.price)} ·{' '}
      {target.siteId ? 'Site ' + target.siteId : sites.filter((s) => s.plot === plot.id).length + ' sites'}
      {seat && <strong> · {seat.name}</strong>}
      {clear && (
        <button onClick={clear} aria-label="Clear selection">
          <X size={16} />
        </button>
      )}
    </div>
  )
}
