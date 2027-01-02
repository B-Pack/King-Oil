import { plotOfSite } from '@king/config'
import { pipelineTotals } from './forecast'
import { type Panel, counts, money, signed } from './shared'

export function LotAnalysis({
  room,
  me,
  plot,
  price,
  eligible,
}: Panel & { plot: number; price: number; eligible: boolean }) {
  const { producing, open, blocked } = counts(room, plot)
  const dry = room.strikes.filter((s) => plotOfSite(s.siteId) === plot && s.outcome === 'dry').length
  const before = pipelineTotals(room, me.id)
  const after = pipelineTotals(room, me.id, { plot, buyer: me.id })
  const change = after.income - after.expenses - (before.income - before.expenses)
  const lot = after.lines.filter((line) => line.from === plot || line.to === plot)
  return (
    <details className="ph-lot" data-testid="lot-analysis">
      <summary>
        Lot finances ·{' '}
        {room.auctionProduction === undefined
          ? 'Past revenue unavailable'
          : money(room.auctionProduction) + ' in royalties'}
      </summary>
      <div className="ph-network">
        <span>
          {producing} producing · {dry} dry · {open + blocked} undrilled
        </span>
        {room.auctionProduction !== undefined && (
          <small>Across all owners{room.config?.refineries ? ' including refinery bonuses' : ''}.</small>
        )}
        {eligible && (
          <>
            <b>Your position at {money(price)}</b>
            <span>
              Cash after bid and one set of pipeline bills · {signed((me.cash ?? 0) - price - after.expenses)}
            </span>
            <span>Change to net pipeline cash per cycle · {signed(change)}</span>
            {lot.map((r) => (
              <span key={r.from + '-' + r.to}>
                {r.from} → {r.to} ·{' '}
                {r.idle
                  ? 'Idle while you own both plots'
                  : (r.source === me.id ? 'Receive ' : 'Pay ') + money(r.amount)}
              </span>
            ))}
            <small>
              Estimates use current wells. Cash excludes future receipts and other expenses.
              {room.config?.agreements && ' New ownership ends negotiated rates on this lot.'}
            </small>
          </>
        )}
      </div>
    </details>
  )
}
