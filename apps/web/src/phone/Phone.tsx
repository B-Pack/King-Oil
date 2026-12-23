import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Droplet,
  Landmark,
  Map,
  Settings,
  WifiOff,
  X,
} from 'lucide-react'
import { bands, colours, plots, sites, startingCash } from '@king/config'
import type { Action, Preview, Seat, Snapshot, Strike } from '@king/protocol'
import type { ScreenProps } from '../contract'
import { FieldMap } from './Map'
import './phone.css'

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const money = (amount: number | null) => (amount == null ? 'Private' : currency.format(amount))
const ownerOf = (room: Snapshot, id: string | null) => room.seats.find((s) => s.id === id)
const symbols = { red: '●', blue: '◆', yellow: '▲', white: '■' }
const results = { shallow: 'Shallow oil', medium: 'Medium oil', deep: 'Deep oil', dry: 'Dry hole' }
const plotOf = (id: number | null) => plots.find((p) => p.id === id)
const holesOf = (id: number | null) => sites.filter((s) => s.plot === id)

function Piece({ seat }: { seat: Seat }) {
  return (
    <span role="img" aria-label={seat.colour} className="ph-piece" style={{ color: colours[seat.colour] }}>
      {symbols[seat.colour]}
    </span>
  )
}

type View = 'Play' | 'Company' | 'Bank'

export default function Phone(props: ScreenProps) {
  const { room, seatId, connected, rules, settings, animation, send, preview } = props
  const [tab, setTab] = useState<View>('Play')
  const [pending, setPending] = useState(false)
  const me = ownerOf(room, seatId)
  const live = connected && !room.paused
  const myTurn = me && room.active === me.id
  const lobby = room.phase === 'lobby'
  if (!me) return null

  async function act(action: Action) {
    if (!live || pending) return
    setPending(true)
    try {
      await send(action)
    } finally {
      setPending(false)
    }
  }

  function navigate(view: View) {
    if (view !== tab && myTurn) preview(null)
    setTab(view)
  }

  return (
    <div className="ph-shell">
      <div className="ph-controller" inert={!!animation}>
        <header className="ph-header">
          <div className="ph-bar">
            <div className="ph-logo">KING OIL</div>
            <button onClick={rules}>
              <BookOpen size={17} />
              Rules
            </button>
            <button onClick={settings} aria-label="Settings">
              <Settings size={19} />
            </button>
          </div>
          <div className="ph-identity">
            <div>
              <span className="ph-meta">
                <i
                  role="img"
                  aria-label={connected ? 'Connected' : 'Offline'}
                  className={connected ? 'ph-online' : 'ph-offline'}
                />
                Room {room.code}
              </span>
              <strong>
                <Piece seat={me} />
                {me.name}
              </strong>
            </div>
            <div>
              <span className="ph-meta">Cash</span>
              <strong data-testid="cash">{money(me.cash)}</strong>
            </div>
          </div>
        </header>
        {!live && (
          <div className="ph-notice" role="alert">
            {!connected ? (
              <>
                <WifiOff size={17} />
                Reconnecting to the table…
              </>
            ) : (
              'Game paused by the host'
            )}
          </div>
        )}
        <div className="ph-scroll" key={tab + '-' + room.phase}>
          {lobby ? (
            <Lobby
              room={room}
              me={me}
              disabled={!live || pending}
              ready={() => act({ type: 'ready', ready: !me.ready })}
            />
          ) : tab === 'Bank' ? (
            <Bank room={room} me={me} />
          ) : tab === 'Company' ? (
            <Company room={room} me={me} exit={props.exit} />
          ) : (
            <Play {...props} key={room.revision + '-' + live} me={me} disabled={!live || pending} act={act} />
          )}
        </div>
        {!lobby && (
          <nav className="ph-nav" aria-label="Game">
            {(
              [
                ['Play', Map],
                ['Company', Building2],
                ['Bank', Landmark],
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                data-testid={'phone-' + name.toLowerCase()}
                aria-current={tab === name ? 'page' : undefined}
                onClick={() => navigate(name)}
              >
                <Icon size={22} />
                {name}
                {name === 'Play' && myTurn && tab !== 'Play' && (
                  <span className="ph-turn-alert" aria-label="Your turn" />
                )}
              </button>
            ))}
          </nav>
        )}
      </div>
      {animation && <Reveal key={animation.at} {...props} strike={animation} />}
    </div>
  )
}

type Panel = { room: Snapshot; me: Seat }

function Lobby({ room, me, disabled, ready }: Panel & { disabled: boolean; ready: () => void }) {
  const complete = room.seats.length === 2 && room.seats.every((s) => s.ready && s.connected)
  return (
    <section className="ph-section ph-lobby">
      <div className="ph-intro">
        <span className="ph-eyebrow">Room {room.code}</span>
        <h1>At the table</h1>
        <p>Two players · One drill per turn</p>
      </div>
      <FieldMap room={room} target={null} />
      <div className="ph-roster">
        {[0, 1].map((i) => {
          const player = room.seats[i]
          return (
            <div key={i} className="ph-row">
              {player ? (
                <>
                  <b>
                    <Piece seat={player} />
                    {player.name}
                    {me.id === player.id && ' (you)'}
                  </b>
                  <span>
                    {!player.connected ? (
                      'Offline'
                    ) : player.ready ? (
                      <>
                        <Check size={16} /> Ready
                      </>
                    ) : (
                      'Joined'
                    )}
                  </span>
                </>
              ) : (
                <span>Waiting for player {i + 1}…</span>
              )}
            </div>
          )
        })}
      </div>
      <p aria-live="polite">
        {complete
          ? 'The host can now start the game.'
          : me.ready
            ? 'Waiting for the other player.'
            : 'Ready up to start buying land.'}
      </p>
      <button className="ph-action" data-testid="ready" disabled={disabled} onClick={ready}>
        {me.ready ? (
          'Undo ready'
        ) : (
          <>
            <Check size={22} />
            I’m ready
          </>
        )}
      </button>
    </section>
  )
}

function Play({
  room,
  me,
  act,
  preview,
  target,
  disabled,
  exit,
  animation,
}: ScreenProps & {
  me: Seat
  disabled: boolean
  act: (a: Action) => void
}) {
  const [selected, setSelected] = useState<Preview>(null)
  const active = ownerOf(room, room.active)
  const mine = active?.id === me.id
  const buying = room.phase === 'land'
  const ended = room.phase === 'finished'
  const plot = plotOf(buying ? (selected?.plot ?? null) : me.plot)
  const holes = holesOf(plot?.id ?? null)
  const open = holes.filter((h) => !room.strikes.some((s) => s.siteId === h.id))
  const last = animation ? undefined : room.strikes.at(-1)
  const title = ended
    ? 'Session complete'
    : !mine
      ? active?.name + '’s turn'
      : buying
        ? 'Choose a property'
        : 'Drill plot ' + me.plot
  const message = ended
    ? 'This short game has ended.'
    : !mine
      ? buying
        ? 'Waiting for a land purchase.'
        : 'Waiting for a drill site.'
      : buying
        ? 'Tap a plot to see its price and open sites.'
        : 'One drill per turn · ' + open.length + ' open sites'

  function choose(p: Preview) {
    if (!mine || disabled) return
    setSelected(p)
    preview(p)
  }

  function cycle(step: number) {
    const choices = buying
      ? plots.filter((p) => !room.seats.some((s) => s.plot === p.id)).map((p) => ({ plot: p.id }))
      : open.map((s) => ({ plot: s.plot, siteId: s.id }))
    const index = choices.findIndex(
      (p: NonNullable<Preview>) => p.plot === selected?.plot && p.siteId === selected.siteId,
    )
    const next =
      index < 0 ? (step > 0 ? 0 : choices.length - 1) : (index + step + choices.length) % choices.length
    if (choices[next]) choose(choices[next])
  }

  function confirm() {
    if (selected?.siteId) act({ type: 'drill', siteId: selected.siteId })
    else if (selected && buying) act({ type: 'buy', plot: selected.plot })
  }

  return (
    <section className="ph-section">
      <div className="ph-intro" aria-live="polite">
        <span className="ph-eyebrow" data-testid="active-player" data-seat={room.active}>
          {ended ? 'Final results' : buying ? 'Land purchase' : 'Turn ' + room.turn}
          {mine && !ended && ' · Your turn'}
        </span>
        <h1>{title}</h1>
        {last && mine && !ended ? <Result room={room} strike={last} compact /> : <p>{message}</p>}
      </div>
      <FieldMap
        room={room}
        focus={mine && !buying && !ended ? (me.plot ?? undefined) : undefined}
        target={mine ? selected : target}
        choose={mine && !ended && !disabled ? choose : undefined}
      />
      {mine && !ended ? (
        <div className="ph-picker">
          <div className="ph-selection">
            <button onClick={() => cycle(-1)} disabled={disabled} aria-label="Previous choice">
              <ChevronLeft />
            </button>
            <div aria-live="polite">
              <b>
                {!selected
                  ? buying
                    ? 'Select a plot'
                    : 'Select a site · ' + open.length + ' open'
                  : buying
                    ? 'Plot ' + selected.plot
                    : 'Site ' + selected.siteId}
              </b>
              <small>
                {buying
                  ? selected && plot
                    ? holes.length + ' sites · ' + money(plot.price)
                    : 'Highest purchase drills first'
                  : 'Cost $2,000–$6,000'}
              </small>
            </div>
            <button onClick={() => cycle(1)} disabled={disabled} aria-label="Next choice">
              <ChevronRight />
            </button>
          </div>
          <div className="ph-confirm">
            {selected && (
              <button
                aria-label="Cancel selection"
                data-testid="cancel"
                className="ph-cancel"
                onClick={() => choose(null)}
                disabled={disabled}
              >
                <X />
              </button>
            )}
            <button
              className="ph-action"
              data-testid={buying ? 'buy' : 'drill'}
              onClick={confirm}
              disabled={disabled || !selected}
            >
              {buying ? (plot ? 'Buy for ' + money(plot.price) : 'Buy property') : 'Confirm drill'}
            </button>
          </div>
        </div>
      ) : (
        !ended &&
        !last && (
          <div className="ph-wait">
            <CircleDot size={18} />
            {me.plot ? 'You own plot ' + me.plot : 'You’ll choose a property next.'}
          </div>
        )
      )}
      {last && (!mine || ended) && <Result room={room} strike={last} />}
      {ended && (
        <button className="ph-action" onClick={exit}>
          Back to home
        </button>
      )}
    </section>
  )
}

function Result({ room, strike, compact = false }: { room: Snapshot; strike: Strike; compact?: boolean }) {
  const count = bands[strike.outcome]
  return (
    <div className={compact ? 'ph-result ph-compact' : 'ph-result'} data-testid="last-result">
      <div className="ph-bands" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={count >= n ? 'lit' : ''} />
        ))}
      </div>
      <div>
        {compact && 'Last drill · '}
        <strong>
          {results[strike.outcome]} · {money(strike.cost)}
        </strong>
        <small>
          {!compact && ownerOf(room, strike.seatId)?.name} · {count} {count === 1 ? 'band' : 'bands'}
          {!compact && ' exposed'}
        </small>
      </div>
    </div>
  )
}

function Reveal({ strike, room, duration, now, skip }: ScreenProps & { strike: Strike }) {
  const revealAt = strike.at + duration / 2
  const [revealed, setRevealed] = useState(() => now() >= revealAt)
  const button = useRef<HTMLButtonElement>(null)
  const [delay] = useState(() => Math.min(0, strike.at - now()))
  useEffect(() => {
    const timer = setTimeout(() => setRevealed(true), Math.max(0, revealAt - now()))
    return () => clearTimeout(timer)
  }, [revealAt, now])
  useEffect(() => {
    button.current?.focus()
  }, [])
  const player = ownerOf(room, strike.seatId)
  return (
    <div className="ph-reveal" role="dialog" aria-label="Drilling" aria-modal="true">
      <div>
        <span className="ph-eyebrow">
          Plot {player?.plot} · Site {strike.siteId}
        </span>
        <h1>{player?.name} is drilling</h1>
        <div aria-live="polite">
          {revealed ? (
            <Result room={room} strike={strike} />
          ) : (
            <div className="ph-gauge" aria-label="Lowering the plunger">
              <i
                style={{
                  animationDuration: duration / 2 + 'ms',
                  animationDelay: delay + 'ms',
                  transform: `translateY(${(3 - bands[strike.outcome]) * 26}px)`,
                }}
              />
            </div>
          )}
        </div>
        <button className="ph-action" ref={button} onClick={skip} data-testid="skip">
          {revealed ? 'Continue' : 'Skip animation'}
        </button>
      </div>
    </div>
  )
}

function Company({ room, me, exit }: Panel & { exit: () => void }) {
  return (
    <section className="ph-section ph-details">
      <div className="ph-intro">
        <span className="ph-eyebrow">Room {room.code}</span>
        <h1>Companies</h1>
        <p>One drill per turn</p>
      </div>
      {room.seats.map((s) => {
        const drills = room.strikes.filter((d) => d.seatId === s.id)
        const producing = drills.filter((d) => d.outcome !== 'dry').length
        return (
          <article key={s.id}>
            <div className="ph-row">
              <b>
                <Piece seat={s} />
                {s.name}
                {s.id === me.id && ' (you)'}
              </b>
              <span>{s.connected ? 'Online' : 'Offline'}</span>
            </div>
            <div className="ph-row">
              <span>{s.plot ? 'Plot ' + s.plot : 'No land yet'}</span>
              {money(s.cash)}
            </div>
            <div className="ph-row">
              <span>
                <Droplet size={16} />
                {producing} producing
              </span>
              {drills.length - producing} capped
            </div>
          </article>
        )
      })}
      <button className="ph-link" onClick={exit}>
        Back to home
      </button>
    </section>
  )
}

function Bank({ room, me }: Panel) {
  const plot = plotOf(me.plot)
  const drills = room.strikes.filter((d) => d.seatId === me.id).reverse()
  return (
    <section className="ph-section ph-details">
      <div className="ph-intro">
        <span className="ph-eyebrow">Company account</span>
        <h1>{money(me.cash)}</h1>
        <p>Bank reserves · {money(room.bank)}</p>
      </div>
      <article>
        <h2>Transactions</h2>
        {drills.map((d) => (
          <div className="ph-row" key={d.siteId}>
            <span>
              {results[d.outcome]} · Site {d.siteId}
            </span>
            −{money(d.cost)}
          </div>
        ))}
        {plot && (
          <div className="ph-row">
            <span>Plot {plot.id}</span>−{money(plot.price)}
          </div>
        )}
        <div className="ph-row">
          <span>Opening balance</span>
          {money(startingCash)}
        </div>
      </article>
    </section>
  )
}
