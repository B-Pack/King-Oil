import { bankTerms, drillPrice, noSiteFee, propertyFlows, routes } from '@king/config'
import type { Category, LedgerRow, Seat, Snapshot } from '@king/protocol'

type Accounts = Pick<Snapshot, 'turn' | 'ledger' | 'finance'>
const funding = new Set<Category>([
  'allocation',
  'opening',
  'return',
  'loan',
  'repayment',
  'gift',
  'bankruptcy',
  'bailout',
])

export function profit(rows: Pick<LedgerRow, 'amount'>[]) {
  let income = 0
  let expenses = 0
  for (const { amount } of rows) {
    if (amount > 0) income += amount
    else expenses -= amount
  }
  const net = income - expenses
  return { income, expenses, net, roi: expenses ? (100 * net) / expenses : null }
}

export function plotAccounts({ finance, ledger }: Accounts) {
  // One portfolio price has no individual property allocation. Avoid
  // suggesting a bargain on the strength of missing acquisition costs.
  const partial =
    !finance || !!finance.incomplete || ledger.some((row) => row.category === 'trade' && !row.plot)
  const flows = propertyFlows(ledger, finance?.production ?? [])
  const byPlot = new Map<number, typeof flows>()
  for (const row of flows) {
    const rows = byPlot.get(row.plot) ?? []
    rows.push(row)
    byPlot.set(row.plot, rows)
  }
  return { partial, byPlot }
}

export function companyResults(room: Accounts, holdings: number[]) {
  const operating = room.ledger.filter((r) => !funding.has(r.category))
  const start = Math.max(1, room.turn - 4)
  const recent = profit(operating.filter((r) => r.turn >= start))
  const { byPlot, partial } = plotAccounts(room)
  const ranking = partial
    ? []
    : holdings
        .filter((plot) => byPlot.has(plot))
        .map((plot) => ({ plot, net: profit(byPlot.get(plot)!).net }))
        .sort((a, b) => b.net - a.net || a.plot - b.plot)
  return { overall: profit(operating), start, recent, ranking, partial }
}

export function plotResults(room: Accounts, plot: number) {
  const { byPlot, partial } = plotAccounts(room)
  const rows = byPlot.get(plot) ?? []
  const totals = profit(rows)
  const groups = new Map<string, number>()
  const turns = new Map<number, number>()
  for (const { category, amount, turn } of rows) {
    const label =
      category === 'royalty'
        ? 'Production'
        : category === 'drill'
          ? 'Drilling'
          : category === 'pipeline'
            ? 'Line construction'
            : category === 'refinery'
              ? 'Refinery'
              : category === 'contract' || category === 'payment'
                ? amount > 0
                  ? 'Pipeline receipts'
                  : 'Pipeline charges'
                : amount > 0
                  ? 'Sale proceeds'
                  : 'Land purchase'
    groups.set(label, (groups.get(label) ?? 0) + amount)
    turns.set(turn, (turns.get(turn) ?? 0) + amount)
  }
  const points = [0]
  for (const turn of [...turns.keys()].sort((a, b) => a - b)) points.push(points.at(-1)! + turns.get(turn)!)
  return { ...totals, roi: partial ? null : totals.roi, partial, groups, points }
}

type RiskTable = Pick<
  Snapshot,
  | 'active'
  | 'turn'
  | 'phase'
  | 'debt'
  | 'hold'
  | 'loans'
  | 'seats'
  | 'strikes'
  | 'pipes'
  | 'contracts'
  | 'modifiers'
  | 'config'
>

// Never use anticipated income to cover a bill. A forecast is advisory
// until the engine enters a payment phase and actually posts the charge.
export function reserveRisk(room: RiskTable, me: Pick<Seat, 'id' | 'cash' | 'eliminated'>) {
  const cash = me.cash
  if (
    cash === null ||
    me.eliminated ||
    !room.turn ||
    room.phase === 'finished' ||
    (room.hold?.kind === 'drill' && me.id === room.active)
  )
    return
  if (room.active === me.id) {
    if (room.debt) {
      if (cash < room.debt.amount)
        return { label: 'Bankruptcy imminent', reason: 'debt', short: room.debt.amount - cash } as const
      return
    }
    if (room.phase === 'fine' && room.hold?.kind !== 'fee' && cash < noSiteFee)
      return { label: 'Critical', reason: 'fine', short: noSiteFee - cash } as const
  }
  const pipes = routes(room).reduce((total, r) => total + (r.target === me.id ? r.amount : 0), 0)
  const principal =
    room.loans?.find((loan) => loan.borrower === me.id && loan.lender === 'bank')?.principal ?? 0
  const interest = bankTerms(principal).due
  const bills = pipes + interest
  if (cash < bills)
    return { label: 'Critical', reason: 'short', short: bills - cash, bills, interest } as const
  const technology = room.modifiers?.find((m) => m.id === 'technology' && m.seatId === me.id)
  const reserve = Math.max(0, drillPrice.dry - (technology?.value ?? 0))
  if (cash - bills < reserve)
    return bills
      ? ({ label: 'At risk', reason: 'thin', left: cash - bills, bills, interest, reserve } as const)
      : ({ label: 'Low reserves', reason: 'low', reserve } as const)
}
