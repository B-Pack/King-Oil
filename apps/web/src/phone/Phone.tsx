import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Box,
  Building2,
  Check,
  ChevronRight,
  Droplet,
  FastForward,
  Landmark,
  Layers,
  Map,
  Pause,
  Play,
  Settings,
  Waypoints,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { bidStep, openSites } from '@king/config'
import type { Action, Snapshot } from '@king/protocol'
import type { ScreenProps } from '../contract'
import { useReport } from '../Report'
import { FieldMap } from './Map'
import { Bank } from './Bank'
import { Pipelines } from './Pipelines'
import { Auction, Debt, Offer, Properties, Trade } from './Exchange'
import { CardTurn, Fire, Intermission, Reveal, Selector } from './Turn'
import {
  type Controls,
  type Panel,
  type Tab,
  type Table,
  Computer,
  Countdown,
  Intro,
  Piece,
  Result,
  money,
  player,
  watchingEvent,
  watchingPhase,
  wellCount,
} from './shared'
import './phone.css'

const tabs = [
  ['Company', Building2],
  ['Wildcat', Layers],
  ['Drilling', Droplet],
  ['Properties', Map],
  ['Pipelines', Waypoints],
  ['Bank', Landmark],
] as const

function turnTab(room: Snapshot): Tab {
  if (room.hold) {
    switch (room.hold.kind) {
      case 'card':
        return 'Wildcat'
      case 'drill':
      case 'fire':
        return 'Drilling'
      case 'payment':
      case 'fee':
        return 'Bank'
      case 'pipe':
        return 'Pipelines'
      default:
        return 'Properties'
    }
  }
  if (room.offer || room.auction) return 'Properties'
  switch (room.phase) {
    case 'land':
    case 'purchase':
      return 'Properties'
    case 'fire':
    case 'drill':
      return 'Drilling'
    case 'removePipes':
      return 'Pipelines'
    case 'debt':
    case 'finished':
      return 'Company'
    default:
      return 'Wildcat'
  }
}

const prompts: Record<Snapshot['phase'], string> = {
  lobby: 'Lobby',
  land: 'Choose a property',
  draw: 'Draw a Wildcat',
  declare: 'Declare your drills',
  drill: 'Choose a site',
  purchase: 'Buy land or end turn',
  end: 'End your turn',
  fire: 'Choose wells to cap',
  removePipes: 'Remove excess lines',
  debt: 'Settle your bill',
  auction: 'Auction',
  finished: 'Final results',
}

export default function Phone(props: ScreenProps & { boardToggle?: () => void }) {
  const { room, seatId, connected, rules, settings, animation, send, vibration, awaitingDraw, boardToggle } =
    props
  const [pending, setPending] = useState(false)
  const [status, showStatus] = useState(false)
  const me = player(room, seatId)
  const live = connected && !room.paused
  const mine = room.active === seatId && !awaitingDraw
  const lobby = room.phase === 'lobby'
  const soloControls = room.solo && !lobby && room.phase !== 'finished'
  const fast = room.botSpeed === 'fast'
  const busy = !connected || pending
  const buzz = useRef('')
  useEffect(() => {
    const key = room.turn + '/' + room.active
    if (!mine || !live || buzz.current === key) return
    buzz.current = key
    if (vibration) navigator.vibrate?.([85, 60, 85])
  }, [mine, room.turn, room.active, live, vibration])
  if (!me || me.bot) return null
  async function act(action: Action) {
    if (busy) return
    // Solo controls remain available during holds and while play is paused.
    if (action.type === 'pause' || action.type === 'botSpeed') {
      if (!soloControls) return
    } else if (!live || (room.hold && (action.type !== 'continue' || !mine || animation))) return
    setPending(true)
    try {
      await send(action)
    } finally {
      setPending(false)
    }
  }
  const disabled = !live || pending
  // Follow the current action on entry and after each interruption. Refreshes
  // and reconnects use the same server-owned hold as an uninterrupted turn.
  const step = [
    room.turn,
    room.active,
    room.phase,
    room.hold?.kind,
    room.hold?.at,
    room.offer?.by,
    room.auction?.index,
  ].join('/')
  const follow =
    room.active === seatId ||
    room.offer ||
    room.auction ||
    room.hold?.kind === 'drawOrder' ||
    room.phase === 'finished'
  const reveal = animation && <Reveal key={animation.at} {...props} strike={animation} />
  return (
    <div className="ph-shell" data-reduced={props.reduced}>
      <div className="ph-controller" inert={!!animation && !room.solo}>
        <span role="status" className="ph-screen-reader">
          {mine &&
            live &&
            !lobby &&
            room.phase !== 'finished' &&
            'Your turn. ' + (room.hold ? 'Review result' : prompts[room.phase])}
        </span>
        <header
          className="ph-header"
          data-testid="active-player"
          data-seat={awaitingDraw ? undefined : room.active}
          data-phase={room.phase}
        >
          <div className={soloControls ? 'ph-bar ph-solo' : 'ph-bar'}>
            {soloControls ? (
              <>
                <button
                  data-testid="solo-pause"
                  className="ph-pause"
                  aria-label={room.paused ? 'Resume play' : 'Pause game'}
                  disabled={busy}
                  onClick={() => act({ type: 'pause', paused: !room.paused })}
                >
                  {room.paused ? <Play size={17} /> : <Pause size={17} />}
                  {room.paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  data-testid="phone-solo-speed"
                  aria-pressed={fast}
                  title={fast ? 'Switch to normal computer speed' : 'Speed up computer turns'}
                  disabled={busy}
                  onClick={() => act({ type: 'botSpeed', speed: fast ? 'normal' : 'fast' })}
                >
                  <FastForward size={17} />
                  Fast bots
                </button>
              </>
            ) : (
              <div className="ph-logo">KING OIL</div>
            )}
            {boardToggle && (
              <button data-testid="solo-board" onClick={boardToggle} aria-label="View 3D board">
                <Box size={17} />
                3D
              </button>
            )}
            <button onClick={rules} aria-label="Rules">
              <BookOpen size={17} />
              <span>Rules</span>
            </button>
            <button onClick={settings} aria-label="Settings">
              <Settings size={19} />
            </button>
          </div>
          <div className="ph-identity">
            <button
              className="ph-id"
              aria-label={
                'Connection · ' +
                (connected ? 'Connected' : 'Offline') +
                (room.solo ? ' · Solo game' : ' · Room ' + room.code) +
                ' · ' +
                me.name
              }
              aria-expanded={status}
              onClick={() => showStatus(!status)}
            >
              <span className="ph-meta">
                {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
                {room.solo ? 'King Oil · Solo' : 'Room ' + room.code}
              </span>
              <strong>
                <Piece seat={me} />
                {me.name}
              </strong>
            </button>
            <div>
              <span className="ph-meta">Cash</span>
              <strong data-testid="cash">{money(me.cash)}</strong>
            </div>
          </div>
          {status && (
            <div className="ph-status">
              <div className="ph-row">
                <b>
                  {connected ? 'Connected' : 'Offline'} · {room.publicCash ? 'Public' : 'Private'} cash
                </b>
                <button aria-label="Close connection details" onClick={() => showStatus(false)}>
                  <X size={18} />
                </button>
              </div>
              {room.seats.map((s) => (
                <div key={s.id} className="ph-row">
                  <b>
                    <Piece seat={s} />
                    {s.name}
                  </b>
                  {s.bot ? <Computer bot={s.bot} /> : s.connected ? 'Online' : 'Offline'}
                </div>
              ))}
            </div>
          )}
        </header>
        {!live && (
          <div className="ph-notice" role="alert">
            {!connected ? (
              <>
                <WifiOff size={17} />
                Reconnecting to the table…
              </>
            ) : room.solo ? (
              'Game paused'
            ) : (
              'Game paused by the host'
            )}
          </div>
        )}
        <div className="ph-stage">
          <div className="ph-game" inert={!!animation}>
            {lobby ? (
              <div className="ph-scroll">
                <Lobby {...{ room, me, disabled, act }} />
              </div>
            ) : (
              <Game key={follow ? step : 'watch'} {...props} {...{ me, disabled, act }} />
            )}
          </div>
          {room.solo && reveal}
        </div>
      </div>
      {!room.solo && reveal}
    </div>
  )
}

function Game(props: Omit<Table, 'navigate'>) {
  const { room, me, preview, now, awaitingDraw } = props
  const [chosen, setChosen] = useState<Tab>()
  const main = turnTab(room)
  const tab = chosen ?? main
  const mine = room.active === me.id
  const active = player(room, room.active)
  const alert = !!room.offer || !!room.auction || mine
  const prompt = room.hold ? 'Review result' : room.offer ? 'Private offer' : prompts[room.phase]
  function navigate(name: Tab) {
    if (name !== tab && mine) preview(null)
    setChosen(name === main ? undefined : name)
  }
  return (
    <>
      {!awaitingDraw && active?.bot && !room.offer && (
        <div className="ph-computer-turn" data-testid="computer-turn">
          <b aria-live="polite">
            <Piece seat={active} />
            {active.name}’s turn
          </b>
          {tab === main || alert ? (
            <Computer bot={active.bot} />
          ) : (
            <button onClick={() => navigate(main)}>
              Follow turn <ChevronRight size={17} />
            </button>
          )}
        </div>
      )}
      {!awaitingDraw && alert && tab !== main && (
        <button className="ph-return" data-testid="return-action" onClick={() => navigate(main)}>
          {room.auction && !room.hold ? (
            <>
              Bid {money(room.auction.bid + bidStep)} · <Countdown auction={room.auction} now={now} />
            </>
          ) : (
            <>
              {mine ? 'Your turn · ' : ''}
              {prompt}
            </>
          )}
          <ChevronRight size={18} />
        </button>
      )}
      <main
        className="ph-scroll"
        key={tab + (tab === main ? (room.hold?.kind ?? room.phase) : '')}
        aria-label={tab}
      >
        <Page {...props} navigate={navigate} tab={tab} main={main} />
      </main>
      <nav className="ph-nav" aria-label="Game">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            data-testid={'phone-' + name.toLowerCase()}
            aria-current={tab === name ? 'page' : undefined}
            disabled={awaitingDraw}
            onClick={() => navigate(name)}
          >
            <Icon size={20} />
            {name}
            {name === main && tab !== main && alert && !awaitingDraw && (
              <span className="ph-turn-alert" aria-label="Action available" />
            )}
          </button>
        ))}
      </nav>
    </>
  )
}

function Page(props: Table & { tab: Tab; main: Tab }) {
  const { room, me, tab, main } = props
  if (tab === main) {
    if (room.hold) return <Intermission {...props} />
    if (room.offer) return <Offer {...props} />
    if (room.auction) return <Auction {...props} />
    if (room.active !== me.id && room.phase !== 'finished')
      return tab === 'Wildcat' ? <CardTurn {...props} /> : <Watching {...props} />
    switch (room.phase) {
      case 'fire':
      case 'removePipes':
        return <Fire {...props} />
      case 'land':
      case 'drill':
        return <Selector {...props} />
      case 'purchase':
        return <Purchase {...props} />
      case 'debt':
        return <Debt {...props} />
    }
  }
  switch (tab) {
    case 'Bank':
      return <Bank {...props} />
    case 'Company':
      return <Company {...props} />
    case 'Properties':
      return <Properties {...props} />
    case 'Pipelines':
      return <Pipelines {...props} />
    case 'Drilling':
      return <Watching {...props} />
    case 'Wildcat':
      return <CardTurn {...props} />
  }
}

function Purchase(props: Table) {
  const [trading, setTrading] = useState(false)
  if (!trading)
    return (
      <Selector
        {...props}
        trade={() => {
          props.preview(null)
          setTrading(true)
        }}
      />
    )
  return (
    <section className="ph-section ph-details">
      <button className="ph-secondary" onClick={() => setTrading(false)}>
        Back to optional purchase
      </button>
      <Trade {...props} />
    </section>
  )
}

function Lobby({ room, me, disabled, act }: Panel & Pick<Controls, 'act' | 'disabled'>) {
  const humans = room.seats.filter((s) => !s.bot)
  const complete = room.seats.length >= 2 && humans.every((s) => s.ready && s.connected)
  const first = humans[0]?.id === me.id
  return (
    <section className="ph-section ph-lobby">
      <Intro label={'Room ' + room.code} title="At the table">
        <p>2–4 players · {room.seats.length} joined</p>
      </Intro>
      <FieldMap room={room} target={null} />
      <div className="ph-roster">
        {room.seats.map((s) => (
          <div key={s.id} className="ph-row">
            <b>
              <Piece seat={s} />
              {s.name}
              {s.id === me.id && ' (you)'}
            </b>
            {s.bot ? (
              <Computer bot={s.bot} />
            ) : (
              <span>
                {!s.connected ? (
                  'Offline'
                ) : s.ready ? (
                  <>
                    <Check size={16} />
                    Ready
                  </>
                ) : (
                  'Joined'
                )}
              </span>
            )}
          </div>
        ))}
        {room.seats.length === 1 && (
          <div className="ph-row">
            <span>Waiting for another player…</span>
          </div>
        )}
      </div>
      <p aria-live="polite">
        {complete
          ? first
            ? 'Everyone is ready. Draw for first pick.'
            : humans[0].name + ' or the TV host can start.'
          : me.ready
            ? 'Everyone must be online and ready.'
            : 'Tap ready when you’re set to play.'}
      </p>
      <div className="ph-buttons">
        <button
          className={me.ready ? 'ph-secondary' : 'ph-action'}
          data-testid="ready"
          disabled={disabled}
          onClick={() => act({ type: 'ready', ready: !me.ready })}
        >
          {me.ready ? (
            'Undo ready'
          ) : (
            <>
              <Check size={22} />
              I’m ready
            </>
          )}
        </button>
        {first && (
          <button
            className="ph-action"
            data-testid="start"
            disabled={disabled || !complete}
            onClick={() => act({ type: 'start' })}
          >
            Start game
          </button>
        )}
      </div>
    </section>
  )
}

function Company({ room, me, exit }: Table) {
  const report = useReport((s) => s.open)
  return (
    <section className="ph-section ph-details">
      <Intro label={room.solo ? 'Solo game' : 'Room ' + room.code} title={me.company || 'Companies'}>
        <p>Bank reserves · {money(room.bank)}</p>
      </Intro>
      {room.phase === 'finished' && (
        <button className="ph-action" data-testid="view-report" onClick={report}>
          View report
        </button>
      )}
      {room.seats.map((s) => (
        <article key={s.id}>
          <div className="ph-row">
            <b>
              <Piece seat={s} />
              {s.name}
              {s.id === me.id && ' (you)'}
            </b>
            {s.bot ? <Computer bot={s.bot} /> : <span>{s.connected ? 'Online' : 'Offline'}</span>}
          </div>
          {s.company && <p>{s.company}</p>}
          <div className="ph-row">
            <span>
              {s.eliminated ? 'Bankrupt' : s.plots.length ? 'Plots ' + s.plots.join(', ') : 'No property'}
            </span>
            {money(s.cash)}
          </div>
          <div className="ph-row">
            <span>
              <Droplet size={16} />
              {wellCount(room, s)} producing
            </span>
            {openSites(room, s.id).length} open · {room.pipes.filter((p) => s.plots.includes(p.from)).length}{' '}
            lines
          </div>
        </article>
      ))}
      <button className="ph-link" onClick={exit}>
        Back to home
      </button>
      {!!room.events.length && (
        <article>
          <h2>At the table</h2>
          {room.events
            .slice()
            .reverse()
            .map((event, i) => (
              <div key={i} className="ph-row">
                {event}
              </div>
            ))}
        </article>
      )}
    </section>
  )
}

function Watching({ room, me, target, animation }: Table) {
  const active = player(room, room.active)
  const mine = room.active === me.id
  const last = !animation && room.strikes.at(-1)
  const title =
    mine || !active ? 'Drill sites' : active.bot ? watchingPhase[room.phase] : active.name + '’s turn'
  const open = openSites(room, me.id).length
  return (
    <section className="ph-section">
      <Intro label={room.turn ? 'Turn ' + room.turn : 'Opening round'} title={title}>
        <p>
          {mine || room.phase === 'finished'
            ? open + (open === 1 ? ' open site' : ' open sites') + ' on your properties'
            : room.phase === 'drill'
              ? room.remaining + (room.remaining === 1 ? ' drill' : ' drills') + ' remaining'
              : active?.bot
                ? watchingEvent(room, active)
                : watchingPhase[room.phase]}
        </p>
      </Intro>
      <FieldMap room={room} target={target} />
      {last && <Result room={room} strike={last} />}
      <p>
        {me.eliminated
          ? 'Bankrupt · Watching the table'
          : me.plots.length
            ? 'Your properties · ' + me.plots.join(', ')
            : 'You own no properties.'}
      </p>
    </section>
  )
}
