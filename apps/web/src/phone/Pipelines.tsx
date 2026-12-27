import { Infrastructure } from './Infrastructure'
import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { canPipe, capacity, owner, pipePrice, pipeRates, boardFor, routes, wells } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { FieldMap } from './Map'
import { type Controls, type Panel, Intro, money, tradingPhase } from './shared'

type Route = ReturnType<typeof routes>[number]

export function Calculation({
  room,
  route,
}: {
  room: Snapshot
  route: Pick<Route, 'from' | 'to' | 'count' | 'rate' | 'amount' | 'wells' | 'idle'>
}) {
  return (
    <div className="ph-route">
      <b>
        Plot {route.from} → Plot {route.to}
      </b>
      <p>
        {route.idle
          ? 'Idle · same owner · $0'
          : route.count +
            (route.count === 1 ? ' line' : ' lines') +
            ' · ' +
            money(route.rate) +
            ' × ' +
            route.wells +
            (route.wells === 1 ? ' well' : ' wells') +
            ' = ' +
            money(route.amount)}
      </p>
      <FieldMap room={room} route={route} target={null} />
    </div>
  )
}

export function FlowSummary({
  room,
  me,
  transfer,
}: Panel & { transfer?: { plot: number; plots?: number[]; buyer: string } }) {
  const lines = routes(room, transfer).filter((r) => r.source === me.id || r.target === me.id)
  const income = lines.reduce((sum, r) => sum + (r.source === me.id ? r.amount : 0), 0)
  const expenses = lines.reduce((sum, r) => sum + (r.target === me.id ? r.amount : 0), 0)
  const idle = lines.filter((r) => r.idle)
  const newlyIdle = transfer ? idle.filter((r) => r.from === transfer.plot || r.to === transfer.plot) : []
  return (
    <div className="ph-stack">
      <div className="ph-values">
        <div>
          <small>To receive</small>
          <b>{money(income)}</b>
        </div>
        <div>
          <small>To pay</small>
          <b>{money(expenses)}</b>
        </div>
      </div>
      {!!newlyIdle.length && (
        <small>Idle · same owner · $0 on {newlyIdle.map((r) => r.from + ' → ' + r.to).join(', ')}</small>
      )}
    </div>
  )
}

export function Commitments({ room, me }: Panel) {
  const [selected, setSelected] = useState<string>()
  const involved = routes(room).filter((r) => r.source === me.id || r.target === me.id)
  return (
    <article>
      <h2>Pipeline commitments</h2>
      <FlowSummary room={room} me={me} />
      <p>Each payer settles at the start of their turn. Receipts come separately.</p>
      {involved.map((r) => {
        const key = r.from + '-' + r.to
        const expanded = key === selected
        const receiving = r.source === me.id
        return (
          <div key={key} className="ph-rule">
            <button
              className="ph-line"
              aria-expanded={expanded}
              data-testid={'route-' + key}
              onClick={() => setSelected(expanded ? undefined : key)}
            >
              <span>
                Plot {r.from} → {r.to}
                <small>
                  {r.idle
                    ? 'Idle · same owner · $0'
                    : (receiving ? 'Receive from ' : 'Pay ') + owner(room, receiving ? r.to : r.from)?.name}
                </small>
              </span>
              <b>{money(r.amount)}</b>
              {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
            {expanded && <Calculation room={room} route={r} />}
          </div>
        )
      })}
    </article>
  )
}

export function Pipelines({ room, me, act, disabled, navigate }: Controls) {
  const [source, setSource] = useState<number>()
  const [destination, setDestination] = useState<number>()
  const allowed = tradingPhase({ room, me }) && room.phase !== 'debt'
  const eligible = me.plots
    .map((id) => ({ id, targets: boardFor(room).plots.filter((p) => canPipe(room, id, p.id)) }))
    .filter((p) => p.targets.length)
  const origin = eligible.find((p) => p.id === source) ?? eligible[0]
  const from = origin?.id
  const to = origin?.targets.find((p) => p.id === destination)?.id ?? origin?.targets[0].id
  const outgoing = room.pipes.filter((p) => p.from === from && p.to === to)
  const count = outgoing.length + 1
  const rate = pipeRates[count]
  const producing = wells(room, to)
  const canAfford = (me.cash ?? 0) >= pipePrice
  return (
    <section className="ph-section ph-details">
      <Intro label="Oil transport" title="Pipelines">
        <p>Four, five or six producing wells on a single plot support one, two or three outgoing lines.</p>
      </Intro>
      <Infrastructure {...{ room, me, act, disabled, navigate }} />
      {origin ? (
        <div className="ph-stack">
          <div className="ph-fields">
            <label>
              From
              <select
                value={from}
                data-testid="pipe-from"
                onChange={(e) => {
                  setSource(Number(e.target.value))
                  setDestination(undefined)
                }}
              >
                {eligible.map((p) => (
                  <option key={p.id} value={p.id}>
                    Plot {p.id}
                  </option>
                ))}
              </select>
            </label>
            <label>
              To
              <select
                value={to}
                data-testid="pipe-to"
                onChange={(e) => setDestination(Number(e.target.value))}
              >
                {origin.targets.map((p) => (
                  <option key={p.id} value={p.id}>
                    Plot {p.id}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p>
            {owner(room, to)?.name} would owe you {money(rate * producing)} per turn on this route.
          </p>
          <Calculation
            room={room}
            route={{ from, to, wells: producing, rate, count, idle: false, amount: rate * producing }}
          />
          <button
            className="ph-action"
            data-testid="pipe"
            disabled={!allowed || disabled || !canAfford}
            onClick={() => act({ type: 'pipe', from, to })}
          >
            Buy line for {money(pipePrice)}
          </button>
          {!allowed && <small>Buy during your turn, after settlement and any mandatory choices.</small>}
          {!canAfford && <small>You need {money(pipePrice - (me.cash ?? 0))} more.</small>}
        </div>
      ) : (
        <div className="ph-callout">
          No eligible routes. A new line costs {money(pipePrice)} and must cross a shared edge into another
          company’s plot without reversing an existing route.
        </div>
      )}
      {!!me.plots.length && (
        <article>
          <h2>Outgoing capacity</h2>
          {me.plots.map((plot) => {
            const n = wells(room, plot)
            return (
              <div className="ph-row" key={plot}>
                <b>Plot {plot}</b>
                <span>
                  {n} {n === 1 ? 'well' : 'wells'}
                </span>
                <span>
                  {room.pipes.filter((p) => p.from === plot).length} / {capacity(n)} used
                </span>
              </div>
            )
          })}
        </article>
      )}
      <Commitments room={room} me={me} />
    </section>
  )
}
