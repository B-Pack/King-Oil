import { ReturnOffer } from './ReturnOffer'
import { TradeNotice } from './TradeNotice'
import { GameOptions, TableSummary, useTableSetup } from './GameOptions'
import { useExpansion } from './useExpansion'
import { accountToken } from './account'
import { usePlayTogether, useV5 } from './useV5'
import { useEffect, useRef, useState } from 'react'
import {
  UsersRound,
  ArrowRight,
  BookOpen,
  Check,
  Bot,
  Plus,
  UserRound,
  House,
  Monitor,
  Tv,
  Radio,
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
import { Lots, Settlement } from './Settlement'
import { regionalDraw } from '@king/config'
import { RegionNotice } from './RegionNotice'
import { TableStatus } from './TableStatus'
import { reasonLabels } from './PlayerKey'
import { bands, colours, boardFor, routes, wells, fireLoss, bidStep } from '@king/config'
import type { Auction, Hold, Phase, Snapshot, Seat, Strike, Preview } from '@king/protocol'
import { open, resumable, resume, saved, send, useSession, now } from './session'
import { Engraving } from './Engraving'
import { DrawOrder, useDrawing, Wildcat } from './DrawOrder'
import { useReport } from './Report'
import { DrillingLevel, BotOptions, ComputerSpeed, marks, playStyle } from './Setup'
import './table.css'
import { TableLinks } from './Watch'
import { CompanyLogo } from './CompanyLogo'

export const money = (amount: number) => '$' + amount.toLocaleString('en-US')
export function Title({
  extended,
  rules,
  publicCash,
  account,
  notices,
}: {
  extended: boolean
  notices: number
  rules: () => void
  publicCash: boolean
  account: () => void
}) {
  const setup = useTableSetup()
  const expanded = useExpansion()
  const shared = useV5()
  const together = usePlayTogether()
  const [locked, lock] = useState(false)
  const signedIn = together && !!accountToken()
  const busy = useSession((s) => s.busy)
  const [last, show] = useState<ReturnType<typeof saved>>(null)
  useEffect(() => {
    const previous = saved()
    let disposed = false
    if (previous)
      void resumable(previous).then((ok) => {
        if (ok && !disposed && saved()?.token === previous.token) show(previous)
      })
    const closed = () => show(null)
    window.addEventListener('king-oil:save-closed', closed)
    return () => {
      disposed = true
      window.removeEventListener('king-oil:save-closed', closed)
    }
  }, [])
  return (
    <section className="paper titlecard">
      <div className="eyeline">
        <span>★</span> 1974 EDITION <span>★</span>
      </div>
      <h1>KING OIL</h1>
      {together ? <ReturnOffer /> : <Engraving />}
      <div className="players">
        {expanded ? (
          <>
            1–12 PLAYERS <b>◆</b> UP TO 11 COMPUTERS
          </>
        ) : (
          <>
            1–4 PLAYERS <b>◆</b> UP TO 3 COMPUTERS
          </>
        )}
      </div>
      <a className="cta" href="#/solo" data-testid="play-solo">
        <UserRound /> Play solo
      </a>
      <div className="multiplayer">
        <button
          className="cta outline"
          disabled={busy}
          onClick={() =>
            open({
              type: 'create',
              publicCash,
              setup,
              ...(locked ? { inviteOnly: true as const } : {}),
            })
          }
        >
          <Monitor /> Host game
        </button>
        <a className="cta outline" href="#/join">
          <Smartphone /> Join game
        </a>
      </div>
      {(signedIn || locked) && (
        <label className="idle-choice">
          <input type="checkbox" checked={locked} onChange={(e) => lock(e.target.checked)} />
          Host by invitation only
        </label>
      )}
      <GameOptions />
      {shared && (
        <a href="#/pass" className="share-table" data-testid="play-shared">
          <UsersRound size={19} /> Pass &amp; play <small>One device</small>
        </a>
      )}
      {last && (
        <button className="plain resume" onClick={() => resume(last)} disabled={busy}>
          <Play size={16} />
          Resume {last.code}
        </button>
      )}
      <div className="home-tools">
        {extended && (
          <a href="#/watch" className="plain" data-testid="watch-game">
            <Tv size={18} />
            Watch
          </a>
        )}
        <button className="plain account-link" data-testid="account-open" onClick={account}>
          <UserRound size={18} />
          Account &amp; history {notices > 0 && <span className="new-social">{notices}</span>}
        </button>
      </div>
      <button className="plain" onClick={rules}>
        <BookOpen size={18} />
        How to play
      </button>
    </section>
  )
}

function Code({ code, watch = false }: { code: string; watch?: boolean }) {
  const enlarged = useRef<HTMLDialogElement>(null)
  const [src, setSrc] = useState('')
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    async function generate() {
      const { default: QR } = await import('qrcode')
      const origin = import.meta.env.VITE_SERVER_URL
        ? undefined
        : await fetch('/health')
            .then((r) => r.json())
            .then((info) => info.lanOrigin)
            .catch(() => undefined)
      const link = new URL(location.href)
      if (origin) link.host = new URL(origin).host
      link.search = ''
      link.hash = '/join/' + code
      const png = await QR.toDataURL(link.href, {
        width: watch ? 960 : 384,
        margin: 4,
        color: { dark: '#133e32', light: '#fffdf1' },
      })
      if (live) {
        setSrc(png)
        setUrl(link.href)
      }
    }
    void generate().catch(() => {}) // The manual room code still works offline.
    return () => {
      live = false
    }
  }, [code, watch])
  if (watch)
    return (
      <div className="watch-join" data-testid="watch-join">
        <h2>Scan to join the game</h2>
        {src && (
          <button
            className="watch-qr"
            aria-label="Enlarge join QR code"
            aria-haspopup="dialog"
            onClick={() => enlarged.current?.showModal()}
          >
            <img alt="Scan to join" src={src} />
            <span>Enlarge QR code</span>
          </button>
        )}
        <div>
          Player code <strong data-testid="room-code">{code}</strong>
        </div>
        <dialog ref={enlarged} aria-label="Join the game">
          <form method="dialog">
            <button aria-label="Close join QR code">
              <X /> Close
            </button>
          </form>
          <h2>Scan to join the game</h2>
          {src && <img alt="Large player invitation" src={src} />}
          <div>
            Player code <strong>{code}</strong>
          </div>
        </dialog>
      </div>
    )
  return (
    <div className="invite">
      {src && (
        <a href={url} target="_blank" rel="noreferrer">
          <img width="148" height="148" alt="Scan to join" src={src} />
        </a>
      )}
      <div>
        Room code<strong data-testid="room-code">{code}</strong>
        {url && <small>{new URL(url).host}</small>}
      </div>
    </div>
  )
}

function count(n: number, word: string) {
  return n + ' ' + word + (n === 1 ? '' : 's')
}

function producing(room: Snapshot, seat: Seat) {
  return seat.plots.reduce((sum, plot) => sum + wells(room, plot), 0)
}

function Roster({ room, compact = false }: { room: Snapshot; compact?: boolean }) {
  const [inspected, inspect] = useState<string>()

  const { connected, busy } = useSession()
  const capacity = room.config?.maxPlayers ?? 4
  const lobby = room.phase === 'lobby' && !room.viewer
  const bidding = room.phase === 'auction' && !room.hold
  const current = bidding ? room.auction?.leader : room.active
  return (
    <div className="roster" data-compact={compact}>
      {compact && (
        <ol className="tv-seats" aria-label="All companies">
          {room.seats.map((seat, i) => (
            <li key={seat.id}>
              <button
                className={seat.id === current ? 'active' : ''}
                aria-expanded={inspected === seat.id}
                title={seat.name + ' · Show company details'}
                onClick={() => inspect(inspected === seat.id ? undefined : seat.id)}
              >
                <span className="marker" style={{ color: colours[seat.colour] }}>
                  {marks[seat.colour]}
                </span>
                <span>
                  {i + 1} · {seat.name}
                </span>
                {seat.eliminated ? (
                  <X size={14} aria-label="Bankrupt" />
                ) : !seat.connected ? (
                  <WifiOff size={14} aria-label="Disconnected" />
                ) : (
                  lobby && seat.ready && <Check size={14} aria-label="Ready" />
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
      {room.seats.map((seat, index) => {
        if (compact && inspected !== seat.id) return null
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
              <strong title={seat.name}>
                {seat.mark && <CompanyLogo size={16} mark={seat.mark} />}
                {room.seats.length > 4 && index + 1 + ' · '}
                {seat.name}
                {!lobby && seat.bot && (
                  <span className="bot-level">
                    <Bot size={15} aria-label="Computer" /> {seat.bot}
                    {seat.personality && ' · ' + seat.personality}
                  </span>
                )}
              </strong>
              {lobby &&
                (seat.bot ? (
                  <small>
                    <Bot size={15} aria-hidden />{' '}
                    {seat.personality ? playStyle[seat.personality] : 'Computer'}
                  </small>
                ) : (
                  seat.company && <small title={seat.company}>{seat.company}</small>
                ))}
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
            {!seat.bot && !seat.connected && <WifiOff size={18} aria-label="Disconnected" />}
            {lobby ? (
              <>
                {seat.bot ? (
                  <BotOptions
                    name={seat.name}
                    level={seat.bot}
                    style={seat.personality}
                    disabled={!connected || busy}
                    change={(difficulty, personality) =>
                      send({ type: 'setBot', seatId: seat.id, difficulty, personality })
                    }
                  />
                ) : (
                  seat.connected && (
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
                  )
                )}
                <button
                  aria-label={'Remove ' + seat.name}
                  className="remove"
                  disabled={!connected || busy}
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
      {lobby && room.seats.length < capacity && (
        <div className="empty-seat">
          {count(capacity - room.seats.length, 'seat')} open
          {room.seats.filter((seat) => seat.bot).length < capacity - 1 && (
            <button
              className="add-computer"
              data-testid="add-bot"
              disabled={!connected || busy}
              onClick={() => send({ type: 'addBot', difficulty: 'medium' })}
            >
              <Plus size={16} /> Add computer
            </button>
          )}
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
  fine: 'No open sites',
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
  gift: 'Team transfer',
  agreement: 'Pipeline agreement',
  refinery: 'Refinery built',
  sale: 'Property sold',
  lot: 'Auction won',
  retire: 'Property closed',
  fee: 'No open sites',
}

function nextAction(room: Snapshot, active?: Seat) {
  if (active?.bot && room.phase !== 'finished') return null
  if (room.viewer && active && room.phase !== 'finished') {
    if (!active.connected) return 'Waiting for ' + active.name + ' to reconnect.'
    switch (room.phase) {
      case 'land':
        return 'Choosing a first property.'
      case 'draw':
        return 'Waiting for the next Wildcat.'
      case 'declare':
        return 'Deciding how many wells to drill.'
      case 'drill':
        return 'Choosing a site · ' + count(room.remaining, 'drill') + ' left.'
      case 'purchase':
        return 'Considering a property purchase.'
      case 'end':
        return 'Reviewing the turn.'
      case 'fire':
        return 'Choosing wells to cap.'
      case 'removePipes':
        return 'Choosing pipelines to remove.'
      case 'debt':
        return 'Settling a debt of ' + money(room.debt?.amount ?? 0) + '.'
    }
  }
  switch (room.phase) {
    case 'land':
      return 'Choose your first property on your device.'
    case 'draw':
      return 'Draw the next Wildcat on your device.'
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
    case 'fine':
      return 'One drill is required. No sites remain, so the player owes $10,000.'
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
      return room.report ? reasonLabels[room.report.reason] : 'Final scores'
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

export function SoloBoardStatus({ room }: { room: Snapshot }) {
  const active = room.seats.find((seat) => seat.id === room.active)
  const drawing = useDrawing(room)
  const phase = room.hold ? headings[room.hold.kind] : phases[room.phase]
  return (
    <span className="solo-status" role="status">
      {room.paused ? (
        'Game paused'
      ) : drawing ? (
        'Drawing seats…'
      ) : room.offer ? (
        'Private offer'
      ) : room.auction && !room.hold ? (
        <>
          Auction · <TimeLeft auction={room.auction} />
        </>
      ) : room.phase === 'finished' ? (
        phase
      ) : active?.bot ? (
        <>
          <Bot size={17} aria-hidden /> {active.name}’s turn · {phase}
        </>
      ) : (
        'Your turn · ' + phase
      )}
    </span>
  )
}

function Lot({ room, auction }: { room: Snapshot; auction: Auction }) {
  const plot = auction.lots[auction.index]
  const leader = room.seats.find((s) => s.id === auction.leader)
  const holes = boardFor(room).sites.filter((s) => s.plot === plot)
  const open = holes.filter((s) => !room.strikes.some((strike) => strike.siteId === s.id)).length
  const n = wells(room, plot)
  const lines = leader ? routes(room, { plot, buyer: leader.id }) : routes(room)
  const sum = (from: boolean) =>
    lines.reduce((total, line) => total + ((from ? line.from : line.to) === plot ? line.amount : 0), 0)
  return (
    <div className="tv-lot" data-testid="tv-auction">
      {auction.bankrupt && (
        <strong className="tv-danger">
          {room.seats.find((s) => s.id === auction.bankrupt)?.name} went bankrupt. Assets at auction
        </strong>
      )}
      {auction.bidder && (
        <strong>{room.seats.find((s) => s.id === auction.bidder)?.name} has the bid window</strong>
      )}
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
      <Lots room={room} />
      {!room.viewer && <p>Bid or pass on your phone.</p>}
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
      ) : regionalDraw(room) ? (
        <RegionNotice room={room} />
      ) : (
        hold.kind !== 'drawOrder' && <p className="tv-message">{hold.message}</p>
      )}
      <Settlement room={room} />
      {idle.length > 0 && (
        <small>{idle.map((r) => r.from + ' → ' + r.to).join(', ')} · Idle · same owner · $0</small>
      )}
      {!drawing && active && !active.bot && (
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
  account,
}: {
  account: () => void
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
  const humans = seats.filter((s) => !s.bot)
  const ready = seats.length >= 2 && humans.length > 0 && humans.every((s) => s.ready && s.connected)
  const active = seats.find((s) => s.id === room.active)
  const ended = phase === 'finished' && !hold
  const auction = phase === 'auction' && !hold ? room.auction : null
  const winners = seats.filter((s) => room.report?.winners.includes(s.id))
  const heading = animation
    ? 'Drilling'
    : hold
      ? hold.kind === 'payment' && !hold.fromPlot
        ? 'Bank interest'
        : headings[hold.kind]
      : phases[phase]
  const title = ended
    ? winners.map((s) => s.name).join(' & ') +
      (room.report?.teams ? ' · winning team members' : winners.length > 1 ? ' tie' : ' wins')
    : auction
      ? 'Plot ' + auction.lots[auction.index]
      : drawing
        ? 'Drawing seats…'
        : active?.name
  const danger =
    phase === 'fire' || hold?.kind === 'fire' || (hold?.kind === 'card' && room.card?.kind === 'fire')
  const focus = hold?.kind === 'drawOrder' || hold?.kind === 'card' || auction
  const recent = room.events.at(-1) === hold?.message ? room.events.slice(0, -1) : room.events
  const speed = !room.viewer && !ended && seats.some((s) => s.bot) && (
    <ComputerSpeed
      testId="bot-speed"
      value={room.botSpeed ?? 'normal'}
      disabled={!connected || busy}
      change={(speed) => send({ type: 'botSpeed', speed })}
    />
  )
  const computerTurn = active?.bot && !auction && !drawing && !ended
  const compact = seats.length > 4 || !!animation || !!focus
  const prompt = room.tradeNotice ? 'Waiting for a private reply.' : nextAction(room, active)
  return (
    <section className={'paper gamepanel tv-panel' + (reduced ? ' tv-static' : '')}>
      <header>
        <span className="smallbrand">KING OIL</span>
        {room.viewer ? (
          <small className="watch-live" data-testid="watching">
            <Radio size={16} />
            Watching · {room.viewers}{' '}
          </small>
        ) : (
          phase !== 'lobby' && <small>Room {code}</small>
        )}
        <button aria-label="Back to home" onClick={exit}>
          <House size={20} />
        </button>
      </header>
      {(compact || room.tradeNotice) && (
        <div className="tv-summary">
          <TradeNotice room={room} />
          {compact && <Roster room={room} compact />}
        </div>
      )}
      {!connected && <strong role="status">Reconnecting…</strong>}
      {room.watchCode && !ended && (
        <TableLinks
          code={room.watchCode}
          count={room.viewers ?? 0}
          invite={phase === 'lobby' && !room.rematchLobby ? account : undefined}
          restricted={room.inviteOnly || room.rematchLobby}
        />
      )}
      {phase === 'lobby' && room.viewer ? (
        <>
          {connected && room.joinCode ? (
            <Code key={room.joinCode} code={room.joinCode} watch />
          ) : (
            <h2>{seats.length >= (room.config?.maxPlayers ?? 4) ? 'Table full' : 'Waiting for play'}</h2>
          )}
          <p>The host or first player can start when everyone is ready.</p>
          <TableSummary room={room} />
          {!compact && <Roster room={room} />}
          <small>Watch only · TV code {code}</small>
        </>
      ) : phase === 'lobby' ? (
        <>
          <h2>{room.rematchLobby ? 'Rematch' : room.inviteOnly ? 'Private table' : 'Join the table'}</h2>
          {room.rematchLobby ? (
            <p>Return from results or the home screen in the same tab. Everyone must ready up again.</p>
          ) : room.inviteOnly ? (
            <p>
              Use Invite friends to fill seats. To play, sign in with the host account on another device and
              enter this code.
            </p>
          ) : (
            <p>Scan or enter the code on each phone or desktop.</p>
          )}
          {room.canConfigure && (
            <GameOptions
              lobby={{
                room,
                disabled: !connected || busy,
                apply: (setup, publicCash) => send({ type: 'configure', setup, publicCash }),
              }}
            />
          )}
          {room.inviteOnly ? (
            <strong data-testid="room-code">{code}</strong>
          ) : (
            !room.rematchLobby && <Code code={code} />
          )}
          <TableSummary room={room} />
          {!compact && <Roster room={room} />}
          <DrillingLevel
            disabled={!connected || busy}
            value={room.drilling ?? 'hard'}
            change={(drilling) => send({ type: 'options', drilling, inactivity: !!room.inactivity })}
          />
          {!room.config?.turnSeconds && (
            <label className="idle-choice">
              <input
                type="checkbox"
                data-testid="idle-option"
                checked={!!room.inactivity}
                disabled={!connected || busy}
                onChange={(e) =>
                  send({ type: 'options', inactivity: e.target.checked, drilling: room.drilling ?? 'hard' })
                }
              />
              <span>
                5-minute inactivity limit<small>Forfeit turn and pay $10,000 · 2+ humans only</small>
              </span>
            </label>
          )}
          {speed}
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
              ? 'Start here or on ' + humans[0].name + '’s device.'
              : !humans.length
                ? 'At least one player must join by code.'
                : seats.length < 2
                  ? 'Add a computer or invite another player.'
                  : 'All players must be online and ready.'}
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
          <TableStatus room={room} tv />
          {active?.company && !drawing && (
            <b className="tv-company" key={active.id}>
              {active.company}
            </b>
          )}
          {room.odds !== undefined && !ended && <small>Oil odds · {room.odds}%</small>}
          {computerTurn && (
            <div className="computer-turn" data-testid="computer-turn">
              <Bot size={18} aria-hidden /> Computer turn · {active.bot}
              {!room.auction && !room.viewer && (
                <button
                  className="skip-cpu"
                  disabled={busy || !connected || paused || room.skipping}
                  onClick={() => send({ type: 'skipBots' })}
                >
                  {room.skipping ? 'Skipping…' : 'Skip computers'}
                </button>
              )}
            </div>
          )}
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
            prompt && <p className="tv-next">{prompt}</p>
          )}
          {!animation && (
            <>
              {!compact && <Roster room={room} />}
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
          {speed}
          {ended ? (
            <>
              <button className="cta" onClick={exit}>
                Back to lobby
              </button>
              <button className="plain" onClick={() => showReport()}>
                View report
              </button>
            </>
          ) : room.viewer ? (
            <button className="plain" onClick={exit}>
              Stop watching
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
  const { plots, sites } = boardFor(room ?? {})
  const plot = plots[target.plot - 1]
  if (!plot) return null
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
