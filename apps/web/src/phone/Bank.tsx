import { AccountTrend, CompanyPerformance, RiskNotice } from './Performance'
import { PaymentLink, Reserve } from './RouteReview'
import { labels } from './paymentLabels'
import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { LedgerRow, Snapshot } from '@king/protocol'
import { Calculation, Commitments } from './Pipelines'
import { Finance } from './Finance'
import { type Controls, Intro, money, player, signed } from './shared'
import { FieldMap } from './Map'

type Direction = 'all' | 'income' | 'expense'
const directionOf = (entry: LedgerRow): Direction =>
  entry.category === 'allocation' || entry.category === 'opening' || entry.category === 'return'
    ? 'all'
    : entry.amount < 0
      ? 'expense'
      : 'income'

function Transaction({ room, row }: { room: Snapshot; row: LedgerRow }) {
  const [expanded, setExpanded] = useState(false)
  const { category, amount, balance, turn, counterparty, plot, fromPlot, count, rate, wells } = row
  const who = player(room, counterparty)
  const descriptor = [
    turn ? 'Turn ' + turn : 'Setup',
    who?.name,
    plot ? (fromPlot ? fromPlot + ' → ' + plot : 'Plot ' + plot) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const details = (
    <>
      <span>
        {labels[category]}
        <small>{descriptor}</small>
      </span>
      <span>
        <b className={amount < 0 ? 'ph-loss' : 'ph-gain'}>{signed(amount)}</b>
        <small>Bal. {money(balance)}</small>
      </span>
    </>
  )
  return (
    <div className="ph-rule" data-testid={'entry-' + row.sequence}>
      {fromPlot && plot ? (
        <>
          <button className="ph-line" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {details}
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {expanded &&
            (count !== undefined && rate !== undefined && wells !== undefined ? (
              <Calculation
                room={room}
                route={{
                  from: fromPlot,
                  to: plot,
                  count,
                  rate,
                  wells,
                  idle: false,
                  amount: Math.abs(amount),
                }}
              />
            ) : (
              <div className="ph-route">
                <b>
                  Plot {fromPlot} → Plot {plot} · {money(Math.abs(amount))}
                </b>
                <FieldMap room={room} route={{ from: fromPlot, to: plot }} target={null} />
              </div>
            ))}
          {expanded && <PaymentLink bill={row} />}
        </>
      ) : (
        <div className="ph-line">{details}</div>
      )}
    </div>
  )
}

export function Bank(props: Controls & { reduced: boolean }) {
  const { room, me } = props
  const [filter, setFilter] = useState<Direction>('all')
  const [category, setCategory] = useState('all')
  const rows = room.ledger
  const income = rows.filter((row) => directionOf(row) === 'income').reduce((sum, r) => sum + r.amount, 0)
  const expenses = rows.filter((row) => directionOf(row) === 'expense').reduce((sum, r) => sum - r.amount, 0)
  const categories = Array.from(new Set(rows.map((row) => row.category)))
  const filtered = rows.filter(
    (row) =>
      (filter === 'all' || filter === directionOf(row)) && (category === 'all' || category === row.category),
  )
  return (
    <section className="ph-section ph-details ph-bank">
      <Intro label="Company account" title={money(me.cash)}>
        <Reserve amount={room.bank} reduced={props.reduced} />
        {!!me.unpaid && <p>Unpaid bank award · {money(me.unpaid)}</p>}
      </Intro>
      <RiskNotice room={room} me={me} />
      <Finance {...props} />
      <div>
        <AccountTrend room={room} />
        <div className="ph-values">
          <div>
            <small>Income</small>
            <b className="ph-gain">{money(income)}</b>
          </div>
          <div>
            <small>Expenses</small>
            <b className="ph-loss">{money(expenses)}</b>
          </div>
        </div>
        <CompanyPerformance room={room} me={me} />
        <details>
          <summary>Totals by category</summary>
          <small>Excludes starting cash</small>
          {categories
            .filter((c) => c !== 'allocation' && c !== 'opening' && c !== 'return')
            .map((c) => {
              const matching = rows.filter((r) => r.category === c)
              const credit = matching.reduce((sum, r) => sum + Math.max(r.amount, 0), 0)
              const debit = matching.reduce((sum, r) => sum + Math.min(r.amount, 0), 0)
              return (
                <div className="ph-row" key={c}>
                  <span>{labels[c]}</span>
                  <div>
                    {!!credit && <b className="ph-gain">{signed(credit)}</b>}
                    {!!debit && <b className="ph-loss">{signed(debit)}</b>}
                  </div>
                </div>
              )
            })}
        </details>
      </div>
      <article>
        <h2>Transactions</h2>
        <div className="ph-fields">
          <label>
            Type
            <select
              data-testid="bank-type"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Direction)}
            >
              <option value="all">All entries</option>
              <option value="income">Income</option>
              <option value="expense">Expenses</option>
            </select>
          </label>
          <label>
            Category
            <select
              data-testid="bank-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {labels[c]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {filtered.length
            ? 'Newest first · Balance after each entry'
            : 'No transactions match these filters.'}
        </p>
        {filtered.map((row) => (
          <Transaction key={row.sequence} row={row} room={room} />
        ))}
      </article>
      <Commitments room={room} me={me} />
    </section>
  )
}
