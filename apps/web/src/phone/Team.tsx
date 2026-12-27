import { useEffect, useState } from 'react'
import { teamNumber, bidStep, rosterTeams, wells } from '@king/config'
import { money, tradingPhase, type Table } from './shared'

export function PlanningClock({ room, now }: Pick<Table, 'room' | 'now'>) {
  const [time, tick] = useState(now)
  useEffect(() => {
    const timer = setInterval(() => tick(now()), 250)
    return () => clearInterval(timer)
  }, [now])
  const left = Math.max(0, Math.ceil((room.planUntil! - (room.planPausedAt ?? time)) / 1000))
  return (
    <div className="ph-clock" data-testid="planning-clock">
      <b>
        Round {room.round} · Plan together · {left}s
      </b>
      Company → Private plans
    </div>
  )
}

export function Team({ room, me, act, disabled }: Table) {
  const [selected, set] = useState('')
  const [amount, change] = useState('500')
  const number = teamNumber(room, me.id)
  if (!number) return null
  const group = rosterTeams(room.seats, room.config?.teamSize)[number - 1]
  const members = room.seats.filter((s) => group.includes(s.id) && !s.eliminated)
  const others = members.filter((s) => s !== me && s.id !== me.id)
  const target = others.find((s) => s.id === selected) ?? others[0]
  const value = Number(amount)
  return (
    <article className="ph-stack">
      <h2>Team {number}</h2>
      <p>
        {members.map((s) => s.name).join(' · ')} ·{' '}
        {members.flatMap((s) => s.plots).reduce((n, id) => n + wells(room, id), 0)} producing wells
      </p>
      {room.report?.teams?.map((t, i) => (
        <p key={i}>
          Team {i + 1} · Place {t.place} · {money(t.worth)} · {t.producing} wells
        </p>
      ))}
      {room.config?.teamGifts &&
        target &&
        !room.planUntil &&
        tradingPhase({ room, me }) &&
        room.phase !== 'debt' &&
        room.giftTurn !== room.turn && (
          <>
            <label>
              Teammate
              <select value={target.id} onChange={(e) => set(e.target.value)}>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Cash transfer ($500 increments)
              <input
                type="number"
                min={bidStep}
                step={bidStep}
                value={amount}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <small>One voluntary transfer per turn. Everyone sees the amount.</small>
            <button
              data-testid="team-gift"
              className="ph-secondary"
              disabled={
                disabled ||
                !Number.isSafeInteger(value) ||
                value <= 0 ||
                value % bidStep !== 0 ||
                value > (me.cash ?? 0)
              }
              onClick={() => {
                if (window.confirm('Send ' + money(value) + ' to ' + target.name + ' permanently?'))
                  act({ type: 'gift', recipient: target.id, amount: value })
              }}
            >
              Send to {target.name}
            </button>
          </>
        )}
    </article>
  )
}
