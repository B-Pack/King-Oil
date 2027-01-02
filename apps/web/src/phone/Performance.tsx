import { useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { usePrefs } from '../Help'
import { companyResults, plotResults, reserveRisk } from './economics'
import { counts, money, signed, type Panel } from './shared'
import './performance.css'

const roiLabel = (roi: number | null) =>
  roi === null ? '—' : roi.toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%'

function Change({ amount }: { amount: number }) {
  return <b className={amount < 0 ? 'ph-loss' : amount > 0 ? 'ph-gain' : ''}>{signed(amount)}</b>
}

function Trend({
  points,
  title,
  first,
  last,
}: {
  points: number[]
  title: string
  first: string
  last: string
}) {
  if (!points.length) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const x = (i: number) => (points.length === 1 ? 308 : 12 + (296 * i) / (points.length - 1))
  const y = (n: number) => (min === max ? 43 : 76 - (66 * (n - min)) / (max - min))
  const line = points.map((n, i) => x(i) + ',' + y(n)).join(' ')
  const start = points[0],
    end = points.at(-1)!
  const baseline = min < 0 ? y(Math.min(0, max)) : 82
  return (
    <figure className="ph-trend">
      <figcaption>
        {title}
        <span>
          Low {money(min)} · High {money(max)}
        </span>
      </figcaption>
      <svg
        viewBox="0 0 320 88"
        role="img"
        aria-label={
          title +
          ' from ' +
          money(start) +
          ' to ' +
          money(end) +
          '. Low ' +
          money(min) +
          ', high ' +
          money(max)
        }
      >
        <path d="M2 10H318M2 43H318M2 76H318" stroke="#bdb691" strokeDasharray="3 3" />
        {points.length > 1 && (
          <>
            <polygon points={'12,' + baseline + ' ' + line + ' 308,' + baseline} fill="#35735322" />
            {min < 0 && max >= 0 && <line x1="2" x2="318" y1={baseline} y2={baseline} stroke="#655832" />}
            <polyline fill="none" points={line} stroke="#1a563e" strokeWidth="2.8" strokeLinejoin="round" />
          </>
        )}
        <circle cx={x(0)} cy={y(start)} r="3.5" fill="#1a563e" />
        <circle cx={308} cy={y(end)} r="5" fill="#bf3b24" stroke="#faf3dc" strokeWidth="1.6" />
      </svg>
      <small>
        <span>
          {first} {money(start)}
        </span>
        <span>
          {last} {money(end)}
        </span>
      </small>
    </figure>
  )
}

export function AccountTrend({ room }: Pick<Panel, 'room'>) {
  const [worth, setWorth] = useState(false)
  const values = room.finance?.worth
  return (
    <>
      {!!values?.length && (
        <div className="ph-chart-choice" role="group" aria-label="Account chart">
          <button type="button" aria-pressed={!worth} onClick={() => setWorth(false)}>
            Cash
          </button>
          <button type="button" aria-pressed={worth} onClick={() => setWorth(true)}>
            Net worth
          </button>
        </div>
      )}
      {worth && values?.length ? (
        <Trend
          points={values.map((r) => r.value)}
          title="Net worth history"
          first={values[0].turn ? 'Turn ' + values[0].turn : 'Opening'}
          last="Latest"
        />
      ) : (
        <Trend
          points={room.ledger.map((row) => row.balance).reverse()}
          title="Cash history"
          first="Opening"
          last="Now"
        />
      )}
    </>
  )
}

export function CompanyPerformance({ room, me }: Panel) {
  const { overall, start, recent, ranking, partial } = companyResults(room, me.plots)
  const best = ranking[0]
  const worst = ranking.at(-1)
  return (
    <div className="ph-performance" data-testid="company-performance">
      <div className="ph-result-band">
        <span>
          Total profit<b>{signed(overall.net)}</b>
        </span>
        <span>
          Total ROI<b>{roiLabel(overall.roi)}</b>
        </span>
      </div>
      {!!room.turn && (
        <div className="ph-figure-row">
          <span>{room.turn === 1 ? 'Turn 1' : 'Turns ' + start + '–' + room.turn} · profit</span>
          <Change amount={recent.net} />
        </div>
      )}
      {best && worst && (
        <>
          <div className="ph-figure-row">
            <span>
              {ranking.length === 1
                ? 'Holding · Plot ' + best.plot
                : best.net === worst.net
                  ? 'All holdings · each'
                  : 'Best holding · Plot ' + best.plot}
            </span>
            <Change amount={best.net} />
          </div>
          {best.net !== worst.net && (
            <div className="ph-figure-row">
              <span>Lowest profit · Plot {worst.plot}</span>
              <Change amount={worst.net} />
            </div>
          )}
        </>
      )}
      {partial && (
        <small>Plot rankings need complete production records and individual purchase prices.</small>
      )}
      <details>
        <summary>How returns are calculated</summary>
        <p>
          Profit is income less spending, including land, drilling and construction. It excludes starting
          funds, loans and principal repayments, gifts and bankruptcy transfers. Interest counts as spending.
          Income and Expenses above include transfers and credit flows.
        </p>
        <p>
          ROI divides profit by spending of {money(overall.expenses)}. The recent figure includes up to five
          table turns through this one. Select your land under Properties for each plot’s results.
        </p>
      </details>
    </div>
  )
}

export function PropertyPerformance({ room, me, plot }: Panel & { plot: number }) {
  if (!me.plots.includes(plot)) return null
  const { net, expenses, roi, groups, points, partial } = plotResults(room, plot)
  const { open, blocked } = counts(room, plot)
  return (
    <details className="ph-performance ph-property-performance" data-testid="property-performance">
      <summary>
        Property performance{' '}
        <span>
          <Change amount={net} />
          {partial && ' *'}
        </span>
      </summary>
      {partial && (
        <p>
          * Partial totals. Some production records or individual portfolio prices are missing. ROI is
          unavailable.
        </p>
      )}
      <div className="ph-result-band">
        <span>
          {partial ? 'Known net' : 'Net profit'}
          <b>{signed(net)}</b>
        </span>
        <span>
          ROI<b>{roiLabel(roi)}</b>
        </span>
      </div>
      {groups.size > 0 ? (
        <>
          <Trend points={points} title="Cumulative profit" first="Start" last="Now" />
          {[...groups].map(([label, amount]) => (
            <div key={label} className="ph-figure-row">
              <span>{label}</span>
              <Change amount={amount} />
            </div>
          ))}
        </>
      ) : (
        <small>No individual plot payments yet.</small>
      )}
      <div className="ph-figure-row">
        <span>Unused sites</span>
        <b>
          {open + blocked}
          {blocked ? ' · ' + blocked + ' suspended' : ''}
        </b>
      </div>
      <p>
        Your payments on plot {plot} across all ownership periods. Each point after the start marks a turn
        with activity. Surveys and general company costs are excluded.
        {!partial && !!expenses && ' ROI divides profit by plot expenses of ' + money(expenses) + '.'}
      </p>
    </details>
  )
}

export function RiskNotice({ room, me }: Panel) {
  const { prefs } = usePrefs(room)
  const [dismissed, dismiss] = useState('')
  if (!prefs.hints || room.paused || room.auction || room.planUntil || room.offer) return null
  const risk = reserveRisk(room, me)
  if (!risk) return null
  const notice = [room.turn, me.id, risk.reason].join('/')
  if (dismissed === notice) return null
  const bills = risk.interest
    ? risk.interest === risk.bills
      ? 'bank interest'
      : 'pipeline bills and bank interest'
    : 'pipeline bills'
  return (
    <aside className="ph-financial-risk" role="status" data-testid="financial-risk" data-level={risk.reason}>
      <TriangleAlert size={19} aria-hidden="true" />
      <div>
        <strong>{risk.label}</strong>
        {' · '}
        {risk.reason === 'debt'
          ? 'Raise ' + money(risk.short) + ' to cover the outstanding bill.'
          : risk.reason === 'fine'
            ? 'You are ' + money(risk.short) + ' short of the no-site fine.'
            : risk.reason === 'short'
              ? 'At current rates, you are ' + money(risk.short) + ' short of next turn’s ' + bills + '.'
              : risk.reason === 'thin'
                ? 'After ' +
                  bills +
                  ', ' +
                  money(risk.left) +
                  ' would remain. A dry hole can cost ' +
                  money(risk.reserve) +
                  '.'
                : 'One dry hole can cost ' + money(risk.reserve) + ' on your next drill.'}
      </div>
      <button type="button" aria-label="Dismiss financial warning" onClick={() => dismiss(notice)}>
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  )
}
