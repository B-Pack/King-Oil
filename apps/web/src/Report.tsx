import { useState } from 'react'
import { create } from 'zustand'
import { ChevronLeft, ChevronRight, Table2, ChartNoAxesCombined, Play } from 'lucide-react'
import { ordinal, colours, wellValue, pipePrice } from '@king/config'
import type { Frame, Seat, Snapshot, Standing } from '@king/protocol'
import { GameReplay } from './GameReplay'
import { marks as symbol, reasonLabels } from './PlayerKey'
import { leave } from './session'
import './report.css'

export const useReport = create<{ visible: boolean; open: () => void; close: () => void }>((set) => ({
  visible: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
}))
const cash = (v: number) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US')
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 }).format
const line: Record<Seat['colour'], string> = {
  red: '',
  blue: '9 4',
  yellow: '3 4',
  white: '12 4 2 4',
  green: '7 3 7 6',
  purple: '4 2 2 2',
  orange: '17 5',
  teal: '2 3',
  pink: '5 6',
  charcoal: '2 4 9 4 2 4',
  lime: '12 4 6 4',
  sky: '8 2 3 2 3 2',
}
const graphInk = {
  ...colours,
  green: '#6dda85',
  teal: '#2ac7be',
  charcoal: '#bbb7d0',
  purple: '#ba95ff',
  blue: '#699fea',
}
const metrics = {
  worth: 'Net worth',
  cash: 'Cash held',
  assets: 'Property, wells and pipes',
  netPipes: 'Net pipeline payments',
}
type Metric = keyof typeof metrics

function Graph({
  players,
  history,
  step,
  metric,
}: {
  players: Seat[]
  history: Frame[]
  step: number
  metric: Metric
}) {
  const data = players.map((p) => {
    const end = history.findIndex((f) => f.players.some((s) => s.seatId === p.id && s.eliminated))
    return {
      p,
      values: history.slice(0, end < 0 ? undefined : end + 1).map((f) => {
        const point = f.players.find((s) => s.seatId === p.id)
        if (!point) return 0
        return metric === 'worth' ? worth(point) : point[metric]
      }),
    }
  })
  const all = data.flatMap((d) => d.values)
  const min = all.reduce((a, b) => Math.min(a, b), 0),
    max = all.reduce((a, b) => Math.max(a, b), 1000)
  // Give each turn equal width. Actions within one turn retain their order.
  const counts = new Map<number, number>()
  for (const f of history) counts.set(f.turn, (counts.get(f.turn) ?? 0) + 1)
  const turns = [...counts.keys()]
  const stepWidth = 430 / turns.length
  const ranks = new Map(turns.map((turn, i) => [turn, i]))
  let index = 0
  const positions = history.map((f, i) => {
    index = history[i - 1]?.turn === f.turn ? index + 1 : 0
    return 58 + stepWidth * (ranks.get(f.turn)! + (index + 0.5) / counts.get(f.turn)!)
  })
  const y = (v: number) => 126 - (108 * (v - min)) / (max - min)
  return (
    <figure>
      <figcaption>{metrics[metric]}</figcaption>
      <svg
        viewBox="0 0 500 154"
        role="img"
        aria-label={metrics[metric] + ' by turn. Switch to the table for every value.'}
      >
        {[...new Set([min, 0, max])].map((v) => (
          <g key={v}>
            <text x="48" textAnchor="end" y={y(v) + 5}>
              {compact(v)}
            </text>
            <path d={'M54 ' + y(v) + 'h435'} stroke={v === 0 ? '#f3e9c8' : '#ffffff44'} />
          </g>
        ))}
        {turns.map((turn, i) =>
          i % Math.ceil(turns.length / 7) === 0 ? (
            <text key={turn} x={58 + (i + 0.5) * stepWidth} y="148" textAnchor="middle">
              {turn ? 'T' + turn : 'Land'}
            </text>
          ) : null,
        )}
        {history.map(
          (f, i) =>
            /won plot|declared bankruptcy|went bankrupt/.test(f.event) && (
              <text key={i} textAnchor="middle" x={positions[i]} y="13">
                {f.event.includes('won plot') ? '★' : '×'}
                <title>{f.event}</title>
              </text>
            ),
        )}
        {data.map(({ p, values }) => (
          <g key={p.id} stroke={graphInk[p.colour]} fill={graphInk[p.colour]}>
            <title>{p.name}</title>
            <polyline
              strokeWidth={players.length > 6 ? 2 : 3}
              fill="none"
              strokeLinejoin="round"
              strokeDasharray={line[p.colour]}
              points={values.map((v, i) => positions[i] + ',' + y(v)).join(' ')}
            />
            {step < values.length && <circle r="4.5" cx={positions[step]} cy={y(values[step])} />}
          </g>
        ))}
        <path stroke="#fff9d3" strokeDasharray="2 3" d={'M' + positions[step] + ' 12v120'} />
      </svg>
    </figure>
  )
}

const worth = (p: Standing) => p.cash + p.assets + p.unpaid
const bands = [
  ['shallow', 'Shallow', '#f2ca58'],
  ['medium', 'Medium', '#ed785e'],
  ['deep', 'Deep', '#78b9ed'],
  ['dry', 'Dry', '#f6edd1'],
] as const
function Outcomes({ players, history }: { players: Seat[]; history: Frame[] }) {
  const drills = history.flatMap((f) => f.drills ?? [])
  const rows = players.map((player) => {
    const attempts = drills.filter((d) => d.seatId === player.id)
    const values = bands.map(([key]) => attempts.filter((d) => d.outcome === key).length)
    return { player, values, total: attempts.length }
  })
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    <figure className="drill-chart">
      <figcaption>Drilling results to this point</figcaption>
      <div className="drill-legend">
        {bands.map(([key, label, colour]) => (
          <span key={key}>
            <i style={{ background: colour }} />
            {label}
          </span>
        ))}
      </div>
      {rows.map(({ player, values, total }) => (
        <div key={player.id} className="drill-row">
          <span>{player.name}</span>
          <div
            className="drill-bar"
            role="img"
            aria-label={player.name + ' · ' + values.map((n, i) => bands[i][1] + ' ' + n).join(', ')}
          >
            {values.map(
              (n, i) =>
                n > 0 && (
                  <span
                    key={i}
                    title={bands[i][1] + ' · ' + n}
                    style={{ width: (100 * n) / max + '%', background: bands[i][2] }}
                  >
                    {n}
                  </span>
                ),
            )}
          </div>
          <b>{total}</b>
        </div>
      ))}
    </figure>
  )
}

export function Report({ room }: { room: Snapshot }) {
  const report = room.report!
  const history = report.history
  const [step, setStep] = useState(history.length - 1)
  const [filter, setFilter] = useState<string[]>([])
  const [table, setTable] = useState(false)
  const [details, setDetails] = useState(false)
  const [watching, setWatching] = useState(false)
  if (watching)
    return (
      <GameReplay
        replay={{ seats: room.seats, history, plotCount: room.plotCount, terrain: room.terrain }}
        exit={() => setWatching(false)}
        back="Results"
      />
    )
  const names = (ids: string[]) =>
    room.seats
      .filter((s) => ids.includes(s.id))
      .map((s) => s.name)
      .join(' & ')
  const seats = room.seats.filter((s) => !filter.includes(s.id))
  const current = history[step]
  return (
    <div className="report">
      <p className="report-kicker">
        {report.teams && report.reason === 'solvent' ? 'Last solvent team' : reasonLabels[report.reason]} ·{' '}
        {room.turn} {room.turn === 1 ? 'turn' : 'turns'}
      </p>
      <h3>
        {names(report.winners)}{' '}
        {report.teams ? ' · winning team members' : report.winners.length === 1 ? 'wins' : 'tie'}
      </h3>
      {report.teams?.map((t, i) => (
        <p key={i}>
          {ordinal(t.place)} · Team {i + 1} · {names(t.members)} · ${t.worth.toLocaleString('en-US')} ·{' '}
          {t.producing} wells
        </p>
      ))}
      <div className="report-actions">
        <button
          className="cta end-lobby"
          data-testid="report-lobby"
          onClick={() => {
            useReport.getState().close()
            leave()
          }}
        >
          Back to lobby
        </button>
        {history[0]?.board && (
          <button
            type="button"
            className="cta outline end-lobby"
            data-testid="report-replay"
            onClick={() => setWatching(true)}
          >
            <Play /> Replay game
          </button>
        )}
      </div>
      <div className="score-grid">
        {history
          .at(-1)!
          .players.slice()
          .sort(
            (a, b) =>
              (report.places?.[a.seatId] ?? 0) - (report.places?.[b.seatId] ?? 0) ||
              Number(a.eliminated) - Number(b.eliminated) ||
              worth(b) - worth(a),
          )
          .map((p) => (
            <article key={p.seatId}>
              <b>
                {report.places && ordinal(report.places[p.seatId]) + ' · '}
                {names([p.seatId])}
              </b>
              <strong>{p.eliminated ? 'Bankrupt' : cash(worth(p))}</strong>
              {!p.eliminated && (
                <>
                  <div>
                    {cash(p.cash)} cash · {cash(p.land)} land
                  </div>
                  <div>
                    {cash(p.wells * wellValue)} wells · {cash(p.pipes * pipePrice)} pipes
                  </div>
                  <div>{cash(p.unpaid)} unpaid award</div>
                </>
              )}
            </article>
          ))}
      </div>
      <div className="selectors">
        {room.seats.map((s, i) => (
          <button
            key={s.id}
            aria-pressed={!filter.includes(s.id)}
            disabled={seats.length === 1 && seats[0] === s}
            onClick={() =>
              setFilter(filter.includes(s.id) ? filter.filter((i) => i !== s.id) : [...filter, s.id])
            }
          >
            <span style={{ color: graphInk[s.colour] }}>
              {symbol[s.colour]}{' '}
              <svg width="28" height="6">
                <path d="M0 3H28" strokeWidth="3" stroke="currentColor" strokeDasharray={line[s.colour]} />
              </svg>
            </span>{' '}
            {room.seats.length > 4 && i + 1 + ' · '}
            {s.name}
          </button>
        ))}
        <button
          aria-pressed={details && !table}
          onClick={() => {
            setDetails(table || !details)
            setTable(false)
          }}
        >
          {details && !table ? 'Finances' : 'Drilling & value'}
        </button>
        <button onClick={() => setTable(!table)}>
          {table ? <ChartNoAxesCombined size={16} /> : <Table2 size={16} />} {table ? 'Charts' : 'Table'}
        </button>
      </div>
      <div className="scrubber">
        <button aria-label="Previous action" disabled={!step} onClick={() => setStep(step - 1)}>
          <ChevronLeft />
        </button>
        <input
          type="range"
          aria-label="Action"
          value={step}
          min="0"
          max={history.length - 1}
          onChange={(e) => setStep(+e.target.value)}
        />
        <button
          aria-label="Next action"
          disabled={step === history.length - 1}
          onClick={() => setStep(step + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <p aria-live="polite">
        <b>
          {current.turn ? 'Turn ' + current.turn : 'Setup'} · {cash(current.bank)} in bank
        </b>{' '}
        · {current.event}
      </p>
      <div className="report-table" tabIndex={0}>
        <table>
          <caption>{table ? 'Every action in settlement order' : 'At this action'}</caption>
          <thead>
            <tr>
              {[
                'Turn',
                'Player',
                'Cash',
                'Assets',
                'Net worth',
                'Plots',
                'Wells',
                'Pipes',
                'Net pipes',
                ...(table ? ['Activity'] : []),
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(table ? history : [current]).map((f) =>
              f.players
                .filter((p) => !filter.includes(p.seatId))
                .map((p) => (
                  <tr key={f.revision + p.seatId} className={f === current ? 'marked' : ''}>
                    <td>{f.turn}</td>
                    <th scope="row">{names([p.seatId])}</th>
                    {p.eliminated ? (
                      <td colSpan={7}>Bankrupt</td>
                    ) : (
                      <>
                        <td>{cash(p.cash)}</td>
                        <td>{cash(p.assets)}</td>
                        <td>{cash(worth(p))}</td>
                        <td>{p.plots}</td>
                        <td>{p.wells}</td>
                        <td>{p.pipes}</td>
                        <td>{cash(p.netPipes)}</td>
                      </>
                    )}
                    {table && <td>{f.event}</td>}
                  </tr>
                )),
            )}
          </tbody>
        </table>
      </div>
      {!table && (
        <>
          <div className="report-graphs">
            {details ? (
              <>
                <Graph metric="worth" history={history} players={seats} step={step} />
                <Outcomes players={seats} history={history.slice(0, step + 1)} />
              </>
            ) : (
              (['cash', 'assets', 'netPipes'] as const).map((m) => (
                <Graph key={m} metric={m} history={history} players={seats} step={step} />
              ))
            )}
          </div>
          <p>
            ★ Auction win · × Bankruptcy ·{' '}
            {details
              ? 'Net worth includes unpaid awards. Results stay with the original driller.'
              : 'Net pipes tracks receipts less payments.'}
          </p>
        </>
      )}
    </div>
  )
}
