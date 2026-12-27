import { useEffect, useState, type ReactNode } from 'react'
import { Bot } from 'lucide-react'
import { regionalDraw, suspended, bands, colours, fireLoss, boardFor, plotOfSite, wells } from '@king/config'
import type { Action, Auction, Difficulty, Seat, Snapshot, Strike } from '@king/protocol'
import type { ScreenProps } from '../contract'
import { marks as symbols } from '../PlayerKey'

export type Tab = 'Company' | 'Wildcat' | 'Drilling' | 'Properties' | 'Pipelines' | 'Bank'
export type Panel = { room: Snapshot; me: Seat }
export type Controls = Panel & {
  disabled: boolean
  act: (action: Action) => void
  navigate: (tab: Tab) => void
}
export type Table = Controls & ScreenProps

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
export const money = (amount: number | null) => (amount == null ? 'Private' : currency.format(amount))
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n))
export const player = (room: Snapshot, id: string | null) => room.seats.find((s) => s.id === id)
export const plotOf = (id: number, room: Snapshot) => boardFor(room).plots[id - 1]
export const holesOf = (plot: number, room: Snapshot) => boardFor(room).sites.filter((s) => s.plot === plot)
export const wellCount = (room: Snapshot, seat: Seat) =>
  seat.plots.reduce((sum, plot) => sum + wells(room, plot), 0)
export const watchingPhase: Record<Snapshot['phase'], string> = {
  lobby: 'Waiting for players',
  land: 'Choosing a property',
  draw: 'Drawing a Wildcat',
  declare: 'Choosing a drill count',
  drill: 'Choosing a drill site',
  purchase: 'Considering a purchase',
  end: 'Finishing the turn',
  fire: 'Choosing wells to cap',
  removePipes: 'Removing excess lines',
  fine: 'Paying the no-site fine',
  debt: 'Settling a bill',
  auction: 'Auction',
  finished: 'Final results',
}
// A fire card addresses its owner directly. Other seats see who must act.
export function watchingEvent(room: Snapshot, active: Seat) {
  if (regionalDraw(room)) return active.name + ' drew a regional Wildcat.'
  if (room.card?.kind === 'fire' && (room.hold?.kind === 'card' || (!room.hold && room.phase === 'fire'))) {
    const loss = fireLoss(wellCount(room, active))
    if (loss) return active.name + ' must cap ' + loss + (loss === 1 ? ' well.' : ' wells.')
  }
  return room.hold?.message ?? room.events.at(-1)
}
export const isProducing = (strike: Pick<Strike, 'outcome' | 'capped'>) =>
  !strike.capped && strike.outcome !== 'dry'
export function counts(room: Snapshot, plot: number) {
  const drilled = room.strikes.filter((s) => plotOfSite(s.siteId) === plot).length
  const producing = wells(room, plot)
  const holes = holesOf(plot, room)
  const unused = holes.length - drilled
  const blocked = suspended(room, holes[0]?.region) ? unused : 0
  return { producing, capped: drilled - producing, open: unused - blocked, blocked }
}
export const tradingPhase = ({ room, me }: Panel) =>
  room.active === me.id &&
  !room.offer &&
  !room.hold &&
  ['draw', 'declare', 'drill', 'purchase', 'end', 'debt'].includes(room.phase)

const results = { shallow: 'Shallow oil', medium: 'Medium oil', deep: 'Deep oil', dry: 'Dry hole' }
export const difficulties = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
export const computerLabel = (bot: Difficulty) => 'Computer · ' + difficulties[bot]
export function Computer({ bot }: { bot: Difficulty }) {
  return (
    <span className="ph-computer">
      <Bot size={17} aria-hidden="true" />
      {computerLabel(bot)}
    </span>
  )
}

export function Piece({ seat }: { seat: Seat }) {
  return (
    <span role="img" aria-label={seat.colour} className="ph-piece" style={{ color: colours[seat.colour] }}>
      {symbols[seat.colour]}
    </span>
  )
}

export function Intro({
  label,
  title,
  children,
}: {
  label: ReactNode
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="ph-intro">
      <span className="ph-eyebrow">{label}</span>
      <h1>{title}</h1>
      {children}
    </div>
  )
}

export function Result({
  room,
  strike,
  compact = false,
}: {
  room: Snapshot
  strike: Strike
  compact?: boolean
}) {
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
          {!compact && player(room, strike.seatId)?.name} · {count} {count === 1 ? 'band' : 'bands'}
          {!compact && ' exposed'}
        </small>
      </div>
    </div>
  )
}

export function Countdown({ auction, now }: { auction: Auction; now: ScreenProps['now'] }) {
  const [time, setTime] = useState(now)
  useEffect(() => {
    if (auction.pausedAt !== null) return
    const timer = setInterval(() => setTime(now()), 200)
    return () => clearInterval(timer)
  }, [now, auction.pausedAt])
  const seconds = Math.max(0, Math.ceil((auction.deadline - (auction.pausedAt ?? time)) / 1000))
  return (
    <span role="timer" className={seconds <= 5 ? 'ph-loss' : ''}>
      {auction.pausedAt !== null && 'Paused · '}
      {seconds}s
    </span>
  )
}
