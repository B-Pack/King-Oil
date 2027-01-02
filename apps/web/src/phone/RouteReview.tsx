import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Route, X } from 'lucide-react'
import type { BoardReview, ScreenProps } from '../contract'
import type { LedgerRow } from '@king/protocol'
import { money } from './shared'
import './review.css'

export const RouteMap = createContext<ScreenProps['reviewBoard']>(undefined)
type Trace = NonNullable<BoardReview['route']>
type Bill = Pick<LedgerRow, 'plot' | 'fromPlot' | 'count' | 'rate' | 'wells' | 'turn' | 'amount' | 'category'>

export function PaymentLink({ bill }: { bill: Bill }) {
  const { fromPlot, plot, count, rate, wells, turn, amount, category } = bill
  if (category !== 'payment' || !fromPlot || !plot) return null
  return (
    <RouteLink trace={{ from: fromPlot, to: plot, amount: Math.abs(amount), turn, count, rate, wells }} />
  )
}

export function RouteLink({ trace, eligible }: { trace: Trace; eligible?: number[] }) {
  const open = useContext(RouteMap)
  if (!open) return null
  const { from, to, planned } = trace
  return (
    <button
      className="ph-trace-link"
      type="button"
      data-testid={planned ? 'plan-route' : 'trace-payment'}
      aria-label={
        planned
          ? 'Preview line from plot ' + from + ' to ' + to
          : 'Trace payment from plot ' + to + ' to ' + from
      }
      onClick={() => open({ target: { plot: from }, plots: [from, ...(eligible ?? [to])], route: trace })}
    >
      <Route size={17} aria-hidden="true" />
      {planned ? 'Preview in 3D' : 'Trace payment'} · {planned ? from : to} → {planned ? to : from}
    </button>
  )
}

export function RouteSummary({ route, close }: { route: Trace; close: () => void }) {
  const { from, to, count, rate, wells, turn, amount, planned } = route
  return (
    <aside className="ph-trace-summary" data-testid="route-summary">
      <div role="status">
        <b>
          {planned
            ? 'Planned line · ' + from + ' → ' + to
            : 'Turn ' + turn + ' · Plot ' + to + ' paid plot ' + from}
        </b>
        <small>
          {count !== undefined && rate !== undefined && wells !== undefined
            ? count +
              (count === 1 ? ' line' : ' lines') +
              ' · ' +
              wells +
              (wells === 1 ? ' well' : ' wells') +
              ' × ' +
              money(rate) +
              ' = '
            : ''}
          {money(amount)}
          {planned ? ' per payment' : ' · Paid'}
        </small>
      </div>
      <button type="button" aria-label="Close route review" onClick={close}>
        <X size={20} />
      </button>
    </aside>
  )
}

// Animate only the presentation. The accessible value always reflects settled cash.
export function Reserve({ amount, reduced }: { amount: number; reduced: boolean }) {
  const current = useRef(amount)
  const [shown, setShown] = useState(amount)
  useEffect(() => {
    const start = current.current
    if (start === amount || reduced || document.hidden) {
      setShown(amount)
      current.current = amount
      return
    }
    const begin = performance.now()
    let id: number
    function frame(t: number) {
      const x = Math.max(0, Math.min(1, (t - begin) / 550))
      current.current = Math.round(amount + (start - amount) * (1 - x) ** 3)
      setShown(current.current)
      if (x < 1) id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [amount, reduced])
  return (
    <p>
      Bank reserves ·{' '}
      <span aria-hidden="true" className="ph-reserve">
        {money(reduced ? amount : shown)}
      </span>
      <span className="ph-screen-reader">{money(amount)}</span>
    </p>
  )
}
