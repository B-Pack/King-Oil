import { useEffect, useState } from 'react'
import { regionalText, eventRegistry, victoryLabel, noSiteFee } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { now } from './session'
import './status.css'

function obligation(room: Snapshot) {
  const amount = room.debt?.amount ?? (room.phase === 'fine' && !room.hold ? noSiteFee : 0)
  if (amount) return '$' + amount.toLocaleString('en-US') + ' due'
  if (room.waivedTurn === room.turn) return 'Drilling suspended · No fine'
  if (room.remaining) return room.remaining + (room.remaining === 1 ? ' drill left' : ' drills left')
  if (room.phase === 'fire' && !room.hold) return 'Choose wells to cap'
  if (room.phase === 'removePipes' && !room.hold) return 'Remove unsupported lines'
}

export function TableStatus({ room, tv = false }: { room: Snapshot; tv?: boolean }) {
  const [time, tick] = useState(now)
  const clock = room.endsAt !== undefined || (tv && room.idleDeadline !== undefined)
  useEffect(() => {
    if (!clock || room.paused) return
    const timer = setInterval(() => tick(now()), 500)
    return () => clearInterval(timer)
  }, [clock, room.paused])
  const c = room.config
  if (room.phase === 'lobby' || room.phase === 'finished' || room.hold?.kind === 'drawOrder') return null
  const seats = room.seats.filter((p) => !p.eliminated)
  const index = seats.findIndex((p) => p.id === room.active)
  const candidate = index >= 0 && !room.auction ? seats[(index + 1) % seats.length] : undefined
  // The first regular turn depends on the purchases, including any ties.
  const next = room.phase === 'land' && candidate?.plots.length ? undefined : candidate
  const target = !c || c.victory === 'classic' ? 'Classic scoring' : victoryLabel(c)
  const pending = obligation(room)
  const effects = room.modifiers?.length ?? 0
  const matchTime =
    room.endsAt !== undefined && !room.paused
      ? room.endsAt > time
        ? Math.ceil((room.endsAt - time) / 1000) + 's to time limit'
        : 'Time limit reached. Finish this round.'
      : undefined
  const turnTime =
    tv && room.idleDeadline !== undefined
      ? Math.max(0, Math.ceil((room.idleDeadline - (room.idlePausedAt ?? time)) / 1000))
      : null
  return (
    <details className="table-status">
      <summary>
        {turnTime !== null && (
          <b role="timer">
            {room.idlePausedAt !== undefined && (room.salePending ? 'Sale · Timer paused · ' : 'Paused · ')}
            {turnTime}s ·{' '}
          </b>
        )}
        {room.round && (
          <span>
            Round {room.round} ·{' '}
            {room.turnInRound && (
              <>
                Turn {room.turnInRound}/{room.roundSize} ·{' '}
              </>
            )}
          </span>
        )}
        {pending && <span>{pending} · </span>}
        {next && <span>Next {next.name} · </span>}
        {effects ? effects + (effects === 1 ? ' active effect' : ' active effects') : (matchTime ?? target)}
      </summary>
      <div>
        {room.turn > 0 && <p>Game turn {room.turn} · One round gives each remaining company one turn.</p>}
        {room.timerPausedBy && (
          <p>Turn timer paused by {room.seats.find((p) => p.id === room.timerPausedBy)?.name}.</p>
        )}
        {room.salePending && <p>Turn timer paused while an emergency sale is pending.</p>}
        {c ? victoryLabel(c) : target}.
        {room.endsAt !== undefined && <p>{matchTime ?? 'Match clock paused'}</p>}
        {next && <p>Up next · {next.name}</p>}
        {room.modifiers?.map((m, i) => {
          const notice = regionalText(m, room.plotCount)
          if (notice)
            return (
              <p key={i}>
                <b>{notice.range}</b> · {notice.impact} through turn {m.through}
              </p>
            )
          return (
            <p key={i}>
              <b>{eventRegistry.find((e) => e.id === m.id)?.name}</b> ·{' '}
              {m.id === 'technology' ? (
                (room.seats.find((s) => s.id === m.seatId)?.name ?? 'Player') +
                ' saves up to $' +
                m.value.toLocaleString('en-US') +
                ' on their next drill.'
              ) : (
                <>
                  {m.region !== undefined ? 'Region ' + (m.region + 1) : 'All regions'} ·{' '}
                  {m.id === 'moratorium'
                    ? 'Drilling suspended. Skip drilling without a fine if every unused site is blocked. Ban lasts'
                    : (m.id === 'crash' ? '−' : '+') + m.value + '% on production'}{' '}
                  through turn {m.through}.
                </>
              )}
            </p>
          )
        })}
        {c?.planning && !room.passPlay && <p>Plan actions in Company. Each requires confirmation.</p>}
        {c?.surveys && <p>Check Properties for surveys or survey a plot before an optional purchase.</p>}
      </div>
    </details>
  )
}
