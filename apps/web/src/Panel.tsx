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
  Timer,
  Gavel,
  Flame,
} from 'lucide-react'
import { bands, colours, plots, sites, routes, wells, fireLoss, bidStep } from '@king/config'
import type { Auction, Colour, Hold, Phase, Snapshot, Seat, Strike, Preview } from '@king/protocol'
import { open, resume, saved, send, useSession, now } from './session'
import { Engraving } from './Engraving'
import { DrawOrder, useDrawing, Wildcat } from './DrawOrder'
import { useReport } from './Report'
import './table.css'

export const money = (amount: number) => '$' + amount.toLocaleString('en-US')
const marks = { red: '●', blue: '◆', yellow: '▲', white: '■' }
export function Join({ code }: { code: string }) {
  const [colour, set] = useState<Colour>('red')
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [invite, setCode] = useState(code)
  const { busy } = useSession()
  const last = saved()
  return (
    <form
      className="paper join"
      onSubmit={(e) => {
        e.preventDefault()
        open({ type: 'join', name: name.trim(), company: company.trim() || undefined, code: invite, colour })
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
      <label>
        Company name (optional)
        <input
          autoComplete="organization"
          name="company"
          maxLength={40}
          value={company}
          placeholder="Your company"
          onChange={(e) => setCompany(e.target.value)}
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
        2–4 PLAYERS <b>◆</b> 1 TV <b>◆</b> 2–4 PHONES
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

function count(n: number, word: string) {
  return n + ' ' + word + (n === 1 ? '' : 's')
}

function producing(room: Snapshot, seat: Seat) {
  return seat.plots.reduce((sum, plot) => sum + wells(room, plot), 0)
}

function Roster({ room }: { room: Snapshot }) {
  const lobby = room.phase === 'lobby'
  const bidding = room.phase === 'auction' && !room.hold
  const current = bidding ? room.auction?.leader : room.active
  return (
    <div className="roster">
      {room.seats.map((seat) => {
        const land = seat.plots.length === 1 ? 'Plot ' + seat.plots[0] : count(seat.plots.length, 'plot')
        const pipes = room.pipes.filter((p) => seat.plots.includes(p.from)).length
        const status = seat.eliminated
          ? 'Bankrupt'
          : bidding && room.auction?.passed.includes(seat.id)
            ? 'Passed'
            : bidding && seat.id === current
              ? 'High bid'
              : null
        return (
          <div className={seat.id === current ? 'active' : ''} key={seat.id}>
            <span className="marker" style={{ color: colours[seat.colour] }} aria-label={seat.colour}>
              {marks[seat.colour]}
            </span>
            <div>
              <strong title={seat.name}>{seat.name}</strong>
              {lobby && seat.company && <small title={seat.company}>{seat.company}</small>}
              {!lobby && (
                <small title={seat.plots.length ? 'Plots ' + seat.plots.join(', ') : undefined}>
                  {status ?? (
                    <>
                      {land} · {count(producing(room, seat), 'well')}
                      {pipes > 0 && ' · ' + count(pipes, 'line')}
                    </>
                  )}
                </small>
              )}
            </div>
            {!seat.connected && <WifiOff size={18} aria-label="Disconnected" />}
            {lobby ? (
              <>
                {seat.connected && (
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
                )}
                <button
                  aria-label={'Remove ' + seat.name}
                  className="remove"
                  onClick={() => send({ type: 'remove', seatId: seat.id })}
                >
                  <X size={16} />
                </button>
              </>
            ) : (
              !seat.eliminated && (seat.cash !== null ? money(seat.cash) : 'Private')
            )}
          </div>
        )
      })}
      {lobby && room.seats.length < 4 && (
        <div className="empty-seat">
          {room.seats.length < 2
            ? 'Waiting for player ' + (room.seats.length + 1) + '…'
            : count(4 - room.seats.length, 'seat') + ' available'}
        </div>
      )}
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

const phases: Record<Phase, string> = {
  lobby: 'Join the table',
  land: 'Land purchase',
  draw: 'Draw a Wildcat',
  declare: 'Declare drills',
  drill: 'Choose a site',
  purchase: 'Optional purchase',
  end: 'End of turn',
  fire: 'Well fire',
  removePipes: 'Remove pipelines',
  debt: 'Payment due',
  auction: 'Property auction',
  finished: 'Final results',
}
const headings: Record<Hold['kind'], string> = {
  drawOrder: 'Who buys first?',
  land: 'Land purchased',
  card: 'Wildcat',
  drill: 'Drilling result',
  fire: 'Well fire',
  payment: 'Pipeline payment',
  pipe: 'New pipeline',
  sale: 'Property sold',
  lot: 'Auction won',
  retire: 'Property closed',
  fee: 'No open sites',
}

function nextAction(room: Snapshot, active?: Seat) {
  switch (room.phase) {
    case 'land':
      return 'Choose your first property on your phone.'
    case 'draw':
      return 'Draw the next Wildcat on your phone.'
    case 'declare':
      return 'Choose how many sites to drill this turn.'
    case 'drill':
      return count(room.remaining, 'drill') + ' left. Choose an open site.'
    case 'purchase':
      return 'Buy one available property or end your turn.'
    case 'end':
      return 'Finish your turn on your phone.'
    case 'fire': {
      const n = active ? fireLoss(producing(room, active)) : 0
      return 'Choose ' + count(n, 'well') + ' to cap permanently.'
    }
    case 'removePipes':
      return 'Choose which unsupported pipelines to remove.'
    case 'debt': {
      const creditor = room.seats.find((s) => s.id === room.debt?.to)?.name ?? 'the bank'
      return (
        money(room.debt?.amount ?? 0) +
        ' owed to ' +
        creditor +
        '. Settle the debt or sell land to raise funds.'
      )
    }
    case 'finished':
      return room.report?.reason === 'bank' ? 'The bank is empty.' : 'Last solvent player.'
    default:
      return null
  }
}

function TimeLeft({ auction }: { auction: Auction }) {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (auction.pausedAt !== null) return
    const timer = setInterval(() => refresh((n) => n + 1), 250)
    return () => clearInterval(timer)
  }, [auction.pausedAt])
  const seconds = Math.max(0, Math.ceil((auction.deadline - (auction.pausedAt ?? now())) / 1000))
  return (
    <strong role="timer" className={seconds <= 5 ? 'closing' : ''}>
      <Timer aria-hidden size={18} /> {seconds}s
    </strong>
  )
}

function Lot({ room, auction }: { room: Snapshot; auction: Auction }) {
  const plot = auction.lots[auction.index]
  const leader = room.seats.find((s) => s.id === auction.leader)
  const holes = sites.filter((s) => s.plot === plot)
  const open = holes.filter((s) => !room.strikes.some((strike) => strike.siteId === s.id)).length
  const n = wells(room, plot)
  const lines = leader ? routes(room, { plot, buyer: leader.id }) : routes(room)
  const sum = (from: boolean) =>
    lines.reduce((total, line) => total + ((from ? line.from : line.to) === plot ? line.amount : 0), 0)
  return (
    <div className="tv-lot" data-testid="tv-auction">
      <div>
        <span>
          <Gavel size={18} /> Lot {auction.index + 1} of {auction.lots.length}
        </span>
        <TimeLeft auction={auction} />
      </div>
      <p>
        {count(n, 'well')} · {count(holes.length - open - n, 'cap')} · {open} open
      </p>
      <p>
        {leader ? 'If sold' : 'Current'} · Receives {money(sum(true))} · Owes {money(sum(false))}
      </p>
      <div key={auction.bid}>
        <strong>{leader ? leader.name + ' · ' + money(auction.bid) : 'No bids'}</strong>
        <b>Next {money(auction.bid + bidStep)}</b>
      </div>
      <p>Bid or pass on your phone.</p>
    </div>
  )
}

function HeldEvent({ room, active, drawing }: { room: Snapshot; active?: Seat; drawing: boolean }) {
  const hold = room.hold!
  const strike = hold.kind === 'drill' ? room.strikes.at(-1) : undefined
  const idle =
    hold.plot && (hold.kind === 'sale' || hold.kind === 'lot')
      ? routes(room).filter((line) => line.idle && [line.from, line.to].includes(hold.plot!))
      : []
  return (
    <div className="tv-event" data-testid="tv-hold" aria-live="polite">
      {hold.kind === 'drawOrder' && <DrawOrder room={room} />}
      {hold.kind === 'card' && room.card && <Wildcat card={room.card} />}
      {strike ? (
        <>
          <Result strike={strike} />
          {room.remaining > 0 && <p>{count(room.remaining, 'drill')} left this turn</p>}
        </>
      ) : (
        hold.kind !== 'drawOrder' && <p className="tv-message">{hold.message}</p>
      )}
      {idle.length > 0 && (
        <small>{idle.map((r) => r.from + ' → ' + r.to).join(', ')} · Idle · same owner · $0</small>
      )}
      {!drawing && active && (
        <div className="tv-wait">
          {active.connected ? <Smartphone aria-hidden size={16} /> : <WifiOff aria-hidden size={16} />}
          <span>
            Waiting for <strong>{active.name}</strong> to {active.connected ? 'tap Continue' : 'reconnect'}.
          </span>
        </div>
      )}
    </div>
  )
}

export function GamePanel({
  room,
  exit,
  animation,
  duration,
  skip,
  reduced = false,
}: {
  room: Snapshot
  exit: () => void
  animation: Strike | null
  duration: number
  skip: () => void
  reduced?: boolean
}) {
  const { busy, connected } = useSession()
  const drawing = useDrawing(room)
  const showReport = useReport((s) => s.open)
  const [shown, reveal] = useState(0)
  useEffect(() => {
    if (!animation) return
    const t = setTimeout(() => reveal(animation.at), Math.max(0, animation.at + duration / 2 - now()))
    return () => clearTimeout(t)
  }, [animation, duration])
  const { phase, code, seats, bank, paused, hold } = room
  const ready = seats.length >= 2 && seats.length <= 4 && seats.every((s) => s.ready && s.connected)
  const active = seats.find((s) => s.id === room.active)
  const ended = phase === 'finished' && !hold
  const auction = phase === 'auction' && !hold ? room.auction : null
  const winners = seats.filter((s) => room.report?.winners.includes(s.id))
  const heading = animation ? 'Drilling' : hold ? headings[hold.kind] : phases[phase]
  const title = ended
    ? winners.map((s) => s.name).join(' & ') + (winners.length > 1 ? ' tie' : ' wins')
    : auction
      ? 'Plot ' + auction.lots[auction.index]
      : drawing
        ? 'Drawing seats…'
        : active?.name
  const danger =
    phase === 'fire' || hold?.kind === 'fire' || (hold?.kind === 'card' && room.card?.kind === 'fire')
  const focus = hold?.kind === 'drawOrder' || hold?.kind === 'card' || auction
  const recent = room.events.at(-1) === hold?.message ? room.events.slice(0, -1) : room.events
  return (
    <section className={'paper gamepanel tv-panel' + (reduced ? ' tv-static' : '')}>
      <header>
        <span className="smallbrand">KING OIL</span>
        {phase !== 'lobby' && <small>Room {code}</small>}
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
            disabled={!connected || busy || !ready}
          >
            <Play />
            Start game
          </button>
          <small>
            {ready
              ? 'Everyone is ready. Start here or on ' + seats[0].name + '’s phone.'
              : '2–4 players. Everyone must be ready.'}
          </small>
        </>
      ) : (
        <>
          <div className={'eyeline' + (danger ? ' tv-danger' : '')}>
            {danger && <Flame size={18} />}
            {room.turn > 0 && !animation && !ended && !auction && !hold && 'Turn ' + room.turn + ' · '}
            {heading}
          </div>
          <h2 data-testid="tv-turn">{title}</h2>
          {paused && (
            <strong role="status" className="tv-danger">
              Game paused
            </strong>
          )}
          {animation ? (
            <div className="drilling" aria-live="polite">
              {shown === animation.at ? (
                <Result strike={animation} />
              ) : (
                <div className="waiting">Testing site {animation.siteId}…</div>
              )}
              <button className="plain" onClick={skip}>
                Skip animation <ArrowRight size={16} />
              </button>
            </div>
          ) : hold ? (
            <HeldEvent key={hold.at} room={room} active={active} drawing={drawing} />
          ) : auction ? (
            <Lot room={room} auction={auction} />
          ) : (
            <p className="tv-next">{nextAction(room, active)}</p>
          )}
          {!animation && (
            <>
              {hold?.kind !== 'drawOrder' && <Roster room={room} />}
              <div className="reserve">
                <Landmark size={18} /> Bank <b>{money(bank)}</b>
              </div>
              {!focus && recent.length > 0 && (
                <div className="log">
                  <b>Recent activity</b>
                  {recent
                    .slice(-3)
                    .reverse()
                    .map((event, i) => (
                      <p key={i} title={event}>
                        {event}
                      </p>
                    ))}
                </div>
              )}
            </>
          )}
          {ended ? (
            <button className="cta" onClick={() => showReport()}>
              View report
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
  const room = useSession((state) => state.room)
  const plot = plots[target.plot - 1]
  const strike = room?.strikes.find((s) => s.siteId === target.siteId)
  const closed = room?.closed.includes(plot.id)
  const lines = room ? routes(room).filter(({ from, to }) => from === plot.id || to === plot.id) : []
  const holes = sites.filter((s) => s.plot === plot.id)
  const open = holes.filter((s) => !room?.strikes.some((strike) => strike.siteId === s.id)).length
  const n = room ? wells(room, plot.id) : 0
  return (
    <div className="inspect tv-inspect" data-testid="inspect">
      <div>
        <b>Plot {plot.id}</b> · {money(plot.price)}
        {seat && <strong> · {seat.name}</strong>}
        {closed ? (
          ' · Closed'
        ) : target.siteId ? (
          <>
            {' '}
            · Site {target.siteId} ·{' '}
            {!strike ? 'Open' : strike.capped || strike.outcome === 'dry' ? 'Capped' : 'Producing'}
          </>
        ) : (
          <>
            {' '}
            · {open} open · {count(n, 'well')} · {count(holes.length - open - n, 'cap')}
          </>
        )}
        {lines.map(({ from, to, count: amount, idle, amount: charge }) => (
          <small key={from + '-' + to}>
            {from} → {to} · {count(amount, 'line')} ·{' '}
            {idle ? 'Idle · same owner · $0' : money(charge) + ' per turn'}
          </small>
        ))}
      </div>
      {clear && (
        <button onClick={clear} aria-label="Clear selection">
          <X size={16} />
        </button>
      )}
    </div>
  )
}
