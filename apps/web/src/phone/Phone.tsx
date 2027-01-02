import { TradeNotice } from '../TradeNotice'
import { RegionNotice } from '../RegionNotice'
import { TableStatus } from '../TableStatus'
import { teamNumber, teamSizes } from '@king/config'
import { Team, PlanningClock } from './Team'
import { PrivatePlans, PlannedAction, Queue } from './Planning'
import type { Intent } from './planning'
import { TableSummary } from '../GameOptions'
import { Hints } from '../Help'
import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Check,
  ChevronRight,
  Droplet,
  Landmark,
  History,
  Layers,
  Map,
  SkipForward,
  Waypoints,
  WifiOff,
  X,
} from 'lucide-react'
import { bidStep, openSites, ordinal } from '@king/config'
import type { Action, Seat, Snapshot } from '@king/protocol'
import type { ScreenProps } from '../contract'
import { useReport } from '../Report'
import { FieldMap } from './Map'
import { ActivityLog } from './Activity'
import { skippedRows, changeLocations } from './recap'
import { useRecovery } from './recovery'
import { Header, IdleTimer } from './Header'
import { Bank } from './Bank'
import { RiskNotice } from './Performance'
import { Reserve, RouteMap, RouteSummary } from './RouteReview'
import { Pipelines } from './Pipelines'
import { Auction, Debt, Offer, Properties, Trade } from './Exchange'
import { CardTurn, Fine, Fire, Intermission, Reveal, Selector } from './Turn'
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
  signed,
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
  if (room.planUntil) return 'Company'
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
      case 'refinery':
      case 'agreement':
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
  fine: 'No open sites · Pay fine',
  auction: 'Auction',
  finished: 'Final results',
}

export default function Phone(props: ScreenProps & { boardToggle?: () => void }) {
  const { room, seatId, connected, send, vibration, awaitingDraw, animation } = props
  const [pending, setPending] = useState(false)
  const [history, setHistory] = useState<'recent' | 'skipped' | 'away'>()
  const reviewing = !!history
  function closeHistory() {
    props.reviewBoard?.()
    setHistory(undefined)
  }
  const me = player(room, seatId)
  const live = connected && !room.paused
  const lobby = room.phase === 'lobby'
  const playing = !lobby && room.phase !== 'finished'
  const bidding = !room.hold && room.auction
  const active =
    !awaitingDraw && playing
      ? player(room, room.passPlay ? seatId : bidding ? (bidding.bidder ?? null) : room.active)
      : undefined
  const mine = room.offer ? room.offer.by !== seatId : !!active && active.id === seatId
  const canPause =
    playing &&
    !!(room.solo || room.passPlay || room.inactivity) &&
    (room.solo || room.paused || room.idleDeadline === undefined || room.active !== seatId || !!room.auction)
  const busy = !connected || pending
  const buzz = useRef('')
  const turn = bidding
    ? [room.turn, 'auction', bidding.index, bidding.bid, bidding.passed.length].join('/')
    : room.offer
      ? 'offer/' + room.revision
      : room.turn + '/' + room.active
  useEffect(() => {
    if (!mine || !live || buzz.current === turn) return
    buzz.current = turn
    if (vibration) navigator.vibrate?.([85, 60, 85])
  }, [mine, turn, live, vibration])

  if (!me || me.bot) return null
  async function act(action: Action) {
    if (busy) return
    if (action.type === 'pause') {
      if (!canPause) return
    } else if (action.type === 'pauseTimer') {
      if (!live || room.active === seatId || room.auction) return
    } else if (action.type === 'botSpeed') {
      if (!room.solo || !playing) return
    } else if (action.type === 'skipBots') {
      if (!live || !active?.bot || room.skipping || room.auction || room.offer) return
    } else {
      const choosing = room.hold?.freeSurvey && action.type === 'freeSurvey'
      if (!live || (room.hold && (!mine || animation || (action.type !== 'continue' && !choosing)))) return
    }
    setPending(true)
    try {
      await send(action)
    } finally {
      setPending(false)
    }
  }
  const disabled = !live || pending
  return (
    <div className="ph-shell" data-reduced={props.reduced} data-3d={props.in3D}>
      <div className="ph-controller">
        <span role="status" className="ph-screen-reader">
          {mine &&
            live &&
            'Your turn. ' +
              (room.hold ? 'Review result' : room.offer ? 'Private offer' : prompts[room.phase])}
        </span>
        <Header
          {...props}
          {...{ active, me, canPause, act, busy, reviewing }}
          review={() => {
            if (reviewing) return closeHistory()
            props.reviewBoard?.()
            setHistory('recent')
          }}
        />
        {!live && (
          <div className="ph-notice" role="alert">
            {!connected ? (
              <>
                <WifiOff size={17} />
                Reconnecting to the table…
              </>
            ) : (
              'Game paused'
            )}
          </div>
        )}
        {room.planUntil && <PlanningClock room={room} now={props.now} />}
        {room.idleDeadline !== undefined && (
          <IdleTimer
            vibration={vibration && live}
            room={room}
            now={props.now}
            me={me}
            act={act}
            disabled={disabled}
          />
        )}
        <TableStatus room={room} />

        {lobby && <Hints room={room} seatId={me.id} />}
        <div className="ph-stage">
          <div className="ph-game">
            {lobby ? (
              <div className="ph-scroll">
                <Lobby {...{ room, me, disabled, act }} />
              </div>
            ) : (
              <Game
                {...props}
                {...{ me, active, mine, disabled, act, reviewing }}
                close={closeHistory}
                history={history}
                openHistory={setHistory}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

type GameProps = Omit<Table, 'navigate'> & {
  active?: Seat
  mine: boolean
  reviewing: boolean
  history?: 'recent' | 'skipped' | 'away'
  openHistory: (range: 'skipped' | 'away') => void
  close: () => void
}

function Game(props: GameProps) {
  const { room, active, me, mine, preview, now, awaitingDraw, reviewing, close, animation, disabled } = props
  const { away, dismiss } = useRecovery(room, me.id, props.connected)
  const showAway =
    away &&
    !away.read &&
    away.toTurn === room.turn &&
    props.connected &&
    !reviewing &&
    !awaitingDraw &&
    !room.auction &&
    !room.offer &&
    !room.planUntil
  const changes = showAway ? away.rows.filter((row) => changeLocations(row).length > 0).length : 0
  const [readThrough, markRead] = useState<number>()
  const skipped = skippedRows(room)
  const run = room.lastSkip
  const companies = new Set(skipped.map((row) => row.seatId)).size
  const showSkip =
    run &&
    (!away || run.through > away.through) &&
    companies > 0 &&
    run.stoppedTurn === room.turn &&
    readThrough !== run.through &&
    !reviewing &&
    !room.auction &&
    !room.offer &&
    !room.planUntil &&
    room.phase !== 'finished' &&
    !awaitingDraw
  // Wildcat and Drilling follow the live turn. An explicitly opened reference
  // tab must retain its local filters, selections and scroll even when a hold
  // or another player's action happens to use that very same tab.
  const [queue, setQueue] = useState<Intent[]>([])
  const [planned, setPlanned] = useState<{ step: string; plot: number }>()
  const [chosen, setChosen] = useState<{ tab: Tab; step?: string }>()
  const step = [
    room.turn,
    room.planUntil,
    room.active,
    room.phase,
    room.remaining,
    room.hold?.kind,
    room.hold?.at,
    room.offer?.by,
    room.auction?.index,
    room.auction?.bidder,
  ].join('/')
  const main = turnTab(room)
  const browsing = chosen && (!chosen.step || chosen.step === step) ? chosen.tab : undefined
  const tab = browsing ?? main
  const finished = room.phase === 'finished'
  const following = !browsing && !reviewing
  const bidding = room.auction && !room.hold
  const alert = !!room.planUntil || mine || !!room.offer || !!bidding || finished
  const prompt = room.planUntil
    ? 'Private planning'
    : room.hold
      ? 'Review result'
      : room.offer
        ? 'Private offer'
        : prompts[room.phase]
  const reveal = following && !room.skipping && room.hold?.kind === 'drill' && animation
  const watching = !room.planUntil && !mine && active && !room.offer && !bidding
  const bankrupt =
    room.auction?.bankrupt ??
    room.activity?.findLast((row) => row.kind === 'bankruptcy' && row.turn >= room.turn - 1)?.seatId
  const failed = player(room, bankrupt ?? null)
  function follow() {
    close()
    setChosen(undefined)
  }
  function choosePlot(plot: number) {
    preview(null)
    setPlanned({ step, plot })
    follow()
  }
  function navigate(name: Tab) {
    if (name !== tab && mine) preview(null)
    if (name === main && alert) return follow()
    close()
    setChosen(
      name === main && (name === 'Drilling' || name === 'Wildcat')
        ? undefined
        : { tab: name, step: name === 'Drilling' || name === 'Wildcat' ? step : undefined },
    )
  }
  function act(action: Action) {
    if (
      action.type === 'gift' ||
      action.type === 'pipe' ||
      action.type === 'offer' ||
      action.type === 'refine' ||
      action.type === 'proposeRate'
    )
      follow()
    props.act(action)
  }
  return (
    <>
      <Hints
        room={room}
        seatId={me.id}
        pipelines={() => {
          close()
          setChosen({ tab: 'Pipelines' })
        }}
      />
      <TradeNotice room={room} seatId={me.id} now={now} review={following ? undefined : follow} />
      {!finished &&
        tab !== 'Bank' &&
        room.config?.finance &&
        !room.auction &&
        (me.eliminated || room.loanOffers?.some((o) => o.borrower === me.id)) && (
          <button className="ph-return" onClick={() => navigate('Bank')}>
            {me.eliminated ? 'Watching · Open Bank for recovery' : 'Loan offered · Review in Bank'}
            <ChevronRight size={18} />
          </button>
        )}
      {!following && <RegionNotice room={room} viewer={me} compact />}
      {failed && (
        <div className="ph-notice ph-bankrupt ko-insolvency" role="status" data-testid="bankruptcy-notice">
          {failed.id === me.id ? 'You went bankrupt' : failed.name + ' went bankrupt'}
          {room.auction &&
            ' · Plot ' +
              room.auction.lots[room.auction.index] +
              ' at auction · ' +
              (room.auction.index + 1) +
              '/' +
              room.auction.lots.length}
        </div>
      )}
      {watching && (
        <div className="ph-computer-turn" data-testid={active.bot ? 'computer-turn' : 'watching-turn'}>
          {following ? (
            <span aria-live="polite">
              {reveal
                ? 'Drilling site ' + reveal.siteId
                : room.hold
                  ? watchingEvent(room, active)
                  : watchingPhase[room.phase]}
            </span>
          ) : (
            <button onClick={follow}>
              Follow {active.name}
              <ChevronRight size={17} />
            </button>
          )}
          {room.canSkipTurn && (
            <button className="ph-skip" data-testid="admin-options" onClick={props.settings}>
              <SkipForward size={16} /> Admin
            </button>
          )}
          {active.bot && !room.auction && (
            <button
              className="ph-skip"
              data-testid="skip-bots"
              onClick={() => props.act({ type: 'skipBots' })}
              disabled={disabled || room.skipping}
            >
              <SkipForward size={16} />
              {room.skipping ? 'Skipping…' : 'Skip computers'}
            </button>
          )}
        </div>
      )}
      {!awaitingDraw && alert && !following && !room.tradeNotice && (
        <button className="ph-return" data-testid="return-action" data-mine={mine} onClick={follow}>
          {room.auction && !room.hold ? (
            <>
              {mine
                ? 'Your bid ' + money(room.auction.bid + bidStep)
                : 'Auction · Plot ' + room.auction.lots[room.auction.index]}
              {' · '}
              <Countdown auction={room.auction} now={now} />
            </>
          ) : (
            <>
              {mine && !room.offer ? 'Your turn · ' : ''}
              {prompt}
            </>
          )}
          <ChevronRight size={18} />
        </button>
      )}
      {showAway && (
        <div className="ph-skip-review ph-away">
          <button
            type="button"
            data-testid="review-away"
            onClick={() => {
              dismiss()
              props.openHistory('away')
            }}
          >
            <History size={20} />
            <span>
              While you were away
              <small>
                {away.partial
                  ? 'Recent activity'
                  : changes
                    ? changes + (changes === 1 ? ' board change' : ' board changes')
                    : 'Turn update'}{' '}
                · {signed(away.received - away.paid)} cash
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button type="button" aria-label="Dismiss return recap" onClick={dismiss}>
            <X size={17} />
          </button>
        </div>
      )}
      {showSkip && !showAway && (
        <div className="ph-skip-review">
          <button
            type="button"
            data-testid="review-skip"
            onClick={() => {
              markRead(run.through)
              props.openHistory('skipped')
            }}
          >
            <SkipForward size={17} />
            Review skipped moves · {companies === 1 ? '1 company' : companies + ' companies'}
            <ChevronRight size={18} />
          </button>
          <button type="button" aria-label="Dismiss computer recap" onClick={() => markRead(run.through)}>
            <X size={17} />
          </button>
        </div>
      )}
      {props.review?.route && <RouteSummary route={props.review.route} close={() => props.reviewBoard?.()} />}
      <RouteMap.Provider value={props.reviewBoard}>
        <PrivatePlans.Provider value={[queue, setQueue]}>
          <div className="ph-content" data-browsing={!following}>
            <main
              className="ph-scroll"
              key={browsing ? 'browse/' + tab : step}
              aria-label={tab}
              inert={!!reveal || reviewing}
            >
              {tab !== 'Bank' && !reviewing && !reveal && <RiskNotice room={room} me={me} />}
              {(following || (!reviewing && tab === 'Company')) && (
                <PlannedAction {...props} follow={follow} choosePlot={choosePlot} />
              )}
              <Page
                {...props}
                disabled={disabled || reviewing || !!room.planUntil}
                act={act}
                navigate={navigate}
                plannedPlot={planned?.step === step ? planned.plot : undefined}
                tab={tab}
                follow={!browsing}
              />
            </main>
            {reviewing && (
              <ActivityLog
                initial={props.history}
                away={away}
                dismissAway={dismiss}
                skipped={skipped}
                review={props.review}
                reviewBoard={props.reviewBoard}
                key={me.id}
                room={room}
                me={me}
                close={close}
              />
            )}
            {reveal && <Reveal key={reveal.at} {...props} strike={reveal} />}
          </div>
        </PrivatePlans.Provider>
      </RouteMap.Provider>
      <nav className="ph-nav" aria-label="Game">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            data-testid={'phone-' + name.toLowerCase()}
            aria-current={tab === name && !reviewing ? 'page' : undefined}
            disabled={awaitingDraw}
            onClick={() => navigate(name)}
          >
            <Icon size={20} />
            {name}
            {name === 'Company' && tab !== 'Company' && room.teamSignals?.some((s) => s.from !== me.id) && (
              <span className="ph-turn-alert" aria-label="Team signal" />
            )}
            {name === main && !following && alert && !awaitingDraw && (
              <span className="ph-turn-alert" aria-label="Action available" />
            )}
          </button>
        ))}
      </nav>
    </>
  )
}

function Page(props: Table & { tab: Tab; follow: boolean; plannedPlot?: number }) {
  const { room, me, tab, follow } = props
  if (follow) {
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
        return <Selector key={props.plannedPlot} {...props} />
      case 'purchase':
        return <Purchase {...props} />
      case 'fine':
        return <Fine {...props} />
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
  const complete =
    (!room.config?.teamSize || teamSizes(room.seats.length).includes(room.config.teamSize)) &&
    room.seats.length >= 2 &&
    humans.every((s) => s.ready && s.connected)
  const first = humans[0]?.id === me.id
  return (
    <section className="ph-section ph-lobby">
      <Intro
        label={'Room ' + room.code}
        title={room.rematchLobby ? 'Rematch' : room.inviteOnly ? 'Invite-only table' : 'At the table'}
      >
        <p>
          2–{room.config?.maxPlayers ?? 4} players · {room.seats.length} joined
        </p>
      </Intro>
      {!me.ready && room.events.length > 0 && <p role="status">{room.events.at(-1)}</p>}
      <TableSummary room={room} />
      <FieldMap room={room} target={null} />
      <div className="ph-roster">
        {room.seats.map((s) => (
          <div key={s.id} className="ph-row">
            <b>
              <Piece seat={s} />
              {room.seats.length > 4 && room.seats.indexOf(s) + 1 + ' · '}
              {teamNumber(room, s.id) > 0 && 'T' + teamNumber(room, s.id) + ' · '}
              {s.name}
              {s.id === me.id && ' (you)'}
              {room.adminId === s.id && ' · Admin'}
              {s.company && ' · ' + s.company}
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

function Company(props: Table) {
  const { room, me, exit } = props
  const report = useReport((s) => s.open)
  const places = room.report?.places
  const final = room.phase === 'finished'
  const seats = places ? [...room.seats].sort((a, b) => places[a.id] - places[b.id]) : room.seats
  return (
    <section className="ph-section ph-details">
      <Intro
        label={room.passPlay ? 'Pass & play' : room.solo ? 'Solo game' : 'Room ' + room.code}
        title={me.company || 'Companies'}
      >
        <Reserve amount={room.bank} reduced={props.reduced} />
      </Intro>
      {final && (
        <>
          {places?.[me.id] && (
            <h2 data-testid="final-placement">
              {room.config?.teamSize ? 'Your team' : 'You'} finished {ordinal(places[me.id])}
            </h2>
          )}
          <button className="ph-action" data-testid="back-to-lobby" onClick={exit}>
            Back to Lobby
          </button>
          <button className="ph-secondary" data-testid="view-report" onClick={report}>
            View report
          </button>
        </>
      )}
      <Queue {...props} />
      <Team {...props} />
      {seats.map((s) => (
        <article key={s.id}>
          <div className="ph-row">
            <b>
              <Piece seat={s} />
              {room.seats.length > 4 && room.seats.indexOf(s) + 1 + ' · '}
              {s.name}
              {s.id === me.id && ' (you)'}
            </b>
            {s.bot ? <Computer bot={s.bot} /> : <span>{s.connected ? 'Online' : 'Offline'}</span>}
          </div>
          {places?.[s.id] && <b>{ordinal(places[s.id])} place</b>}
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
      {!final && (
        <button className="ph-link" onClick={exit}>
          Back to home
        </button>
      )}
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
