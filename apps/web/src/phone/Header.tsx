import { CompanyLogo } from '../CompanyLogo'
import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Box,
  FastForward,
  History,
  Map,
  Pause,
  Play,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { teamNumber, drillingOdds, inactivityFee } from '@king/config'
import type { Seat } from '@king/protocol'
import type { ScreenProps } from '../contract'
import { Computer, Piece, difficulties, money, type Controls } from './shared'

type HeaderProps = Pick<Controls, 'me' | 'act' | 'room'> &
  Pick<ScreenProps, 'rules' | 'settings' | 'connected' | 'in3D' | 'awaitingDraw' | 'notices'> & {
    active?: Seat
    busy: boolean
    boardToggle?: () => void
    canPause: boolean
    reviewing: boolean
    review: () => void
  }

export function Header({
  me,
  active,
  room,
  act,
  busy,
  boardToggle,
  connected,
  in3D,
  awaitingDraw,
  settings,
  rules,
  canPause,
  reviewing,
  notices,
  review,
}: HeaderProps) {
  const [status, showStatus] = useState(false)
  const fast = room.botSpeed === 'fast'
  const level = room.drilling ?? 'hard'
  const odds = room.odds ?? drillingOdds[level]
  const person = active ?? me
  const roomName = room.passPlay ? 'Pass & play' : room.solo ? 'Solo game' : 'Room ' + room.code
  const title = person.company || (active?.bot ? 'Computer · ' + difficulties[active.bot] : roomName)
  const identity = [person.name, person.company].filter(Boolean).join(' · ')
  return (
    <header className="ph-header" data-testid="active-player" data-seat={active?.id} data-phase={room.phase}>
      <div className={canPause ? 'ph-bar ph-solo' : 'ph-bar'}>
        {canPause ? (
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
        ) : (
          <div className="ph-logo">KING OIL</div>
        )}
        {canPause && room.solo && (
          <button
            data-testid="phone-solo-speed"
            aria-pressed={fast}
            aria-label="Fast bots"
            title={fast ? 'Switch to normal computer speed' : 'Speed up computer turns'}
            disabled={busy}
            onClick={() => act({ type: 'botSpeed', speed: fast ? 'normal' : 'fast' })}
          >
            <FastForward size={17} />
            <span>Fast bots</span>
          </button>
        )}
        {boardToggle && (
          <button
            data-testid={in3D ? 'back-to-controls' : 'solo-board'}
            onClick={boardToggle}
            aria-label={in3D ? 'Back to 2D controls' : 'View 3D board'}
          >
            {in3D ? <Map size={17} /> : <Box size={17} />}
            {in3D ? '2D' : '3D'}
          </button>
        )}
        {room.phase !== 'lobby' && (
          <button
            data-testid="turn-history"
            aria-label="Turn history"
            title="Turn history"
            aria-expanded={reviewing}
            disabled={awaitingDraw}
            onClick={() => {
              showStatus(false)
              review()
            }}
          >
            <History size={20} />
            <span>History</span>
          </button>
        )}
        <button onClick={rules} aria-label="Rules">
          <BookOpen size={17} />
          <span>Rules</span>
        </button>
        <button className="ph-settings" onClick={settings} aria-label="Settings">
          {!!notices && <span className="new-social">{notices}</span>}
          <Settings size={19} />
        </button>
      </div>
      <div className="ph-identity">
        <button
          className="ph-id"
          aria-label={['Connection', connected ? 'Connected' : 'Offline', roomName, identity].join(' · ')}
          aria-expanded={status}
          title={identity}
          onClick={() => showStatus(!status)}
        >
          <span className="ph-meta">
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
            <span>{title}</span>
          </span>
          <strong>
            <Piece seat={person} />
            {person.mark && <CompanyLogo size={17} mark={person.mark} />}
            <span>
              {teamNumber(room, person.id) > 0 && 'T' + teamNumber(room, person.id) + ' · '}
              {person.name}
            </span>
          </strong>
        </button>
        <div
          data-testid="drill-odds"
          title={'Chance of oil · ' + difficulties[level] + (level === 'hard' ? ' · Original' : '')}
        >
          <span className="ph-meta">{difficulties[level]} · Oil</span>
          <strong>{odds}%</strong>
        </div>
        <div>
          <span className="ph-meta">Your cash</span>
          <strong data-testid="cash">{money(me.cash)}</strong>
        </div>
      </div>
      {status && (
        <div className="ph-status">
          <div className="ph-row">
            <b>
              {roomName} · {connected ? 'Connected' : 'Offline'} · {room.publicCash ? 'Public' : 'Private'}{' '}
              cash
            </b>
            <button aria-label="Close connection details" onClick={() => showStatus(false)}>
              <X size={18} />
            </button>
          </div>
          {room.seats.map((s, i) => (
            <div key={s.id} className="ph-row">
              <b>
                <Piece seat={s} />
                {room.seats.length > 4 && i + 1 + ' · '}
                {teamNumber(room, s.id) > 0 && 'T' + teamNumber(room, s.id) + ' · '}
                {s.name}
                {s.id === me.id && ' (you)'}
                {s.company && ' · ' + s.company}
              </b>
              {s.bot ? <Computer bot={s.bot} /> : s.connected ? 'Online' : 'Offline'}
            </div>
          ))}
        </div>
      )}
    </header>
  )
}

export function IdleTimer({
  room,
  now,
  me,
  act,
  disabled,
  vibration,
}: Pick<ScreenProps, 'room' | 'now' | 'vibration'> & Pick<Controls, 'me' | 'act' | 'disabled'>) {
  const [time, setTime] = useState(now)
  useEffect(() => {
    if (room.idlePausedAt !== undefined) return
    const timer = setInterval(() => setTime(now()), 500)
    return () => clearInterval(timer)
  }, [now, room.idlePausedAt])
  const pausedBy = room.seats.find((seat) => seat.id === room.timerPausedBy)
  const frozen = room.idlePausedAt !== undefined
  const canHelp = !room.auction && !room.passPlay && !me.eliminated && room.active !== me.id
  const seconds = Math.max(0, Math.ceil((room.idleDeadline! - (room.idlePausedAt ?? time)) / 1000))
  const warning =
    !frozen && !room.paused && !room.auction && room.active === me.id && seconds > 0
      ? seconds <= 10
        ? 10
        : !room.config?.turnSeconds && seconds <= 60
          ? 60
          : 0
      : 0
  const announced = useRef('')
  useEffect(() => {
    if (!warning || !vibration) return
    const key = [room.turn, room.idleDeadline, warning].join('/')
    if (announced.current === key) return
    announced.current = key
    navigator.vibrate?.(warning === 10 ? [120, 70, 120] : 85)
  }, [warning, vibration, room.turn, room.idleDeadline])
  return (
    <div
      className="ph-clock"
      data-testid="idle-timer"
      data-urgent={!frozen && seconds <= (room.config?.turnSeconds ? 10 : 60)}
    >
      <b role="timer">
        {frozen && 'Paused · '}
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </b>
      <span>
        {warning > 0 && (
          <strong role="alert" data-testid="turn-warning">
            {warning === 10 ? 'Final 10 seconds' : 'Final minute'} ·{' '}
          </strong>
        )}
        {room.salePending
          ? 'Emergency sale pending'
          : pausedBy
            ? 'Timer stopped by ' + pausedBy.name
            : room.auction
              ? 'Until the auction continues'
              : room.config?.turnSeconds
                ? 'Turn limit · Forfeit on expiry'
                : 'Inactivity costs ' + money(inactivityFee) + ' and forfeits the turn'}
      </span>
      {canHelp && !room.salePending && (
        <button
          className="clock-help"
          disabled={disabled}
          onClick={() => act({ type: 'pauseTimer', paused: !room.timerPausedBy })}
        >
          {room.timerPausedBy ? 'Resume timer' : 'Pause timer'}
        </button>
      )}
    </div>
  )
}
