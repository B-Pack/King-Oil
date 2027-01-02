import type { Activity, Snapshot } from '@king/protocol'

function counts() {
  return { oil: 0, dry: 0, land: 0, pipes: 0, unknown: 0 }
}

export function highlights({ oil, dry, land, pipes }: ReturnType<typeof counts>) {
  return [
    oil && oil + ' oil',
    dry && dry + ' dry',
    land && land + (land === 1 ? ' deal' : ' deals'),
    pipes && pipes + (pipes === 1 ? ' line' : ' lines'),
  ]
    .filter(Boolean)
    .join(' · ')
}

// Only an actual turn opening sets a boundary. Bids and off-turn deals do not.
export function previousTurn(rows: Activity[], turn: number, seat: string | null) {
  return rows.findLast((row) => row.beginsTurn && row.seatId === seat && row.turn < turn)?.turn
}

// A handoff can record the outgoing computer and incoming human at the
// same revision. Only count the computer side, including opening purchases.
export function skippedRows(
  room: Pick<Snapshot, 'lastSkip' | 'activity' | 'skipping'> & {
    seats: Pick<Snapshot['seats'][number], 'id' | 'bot'>[]
  },
) {
  const range = room.lastSkip
  if (!range || room.skipping) return []
  const bots = new Set(room.seats.filter((s) => s.bot).map((s) => s.id))
  return (room.activity ?? []).filter(
    (row) => row.revision >= range.from && row.revision <= range.through && bots.has(row.seatId),
  )
}

// Before v0.9.9 a public payment omitted its plot numbers. Recover an
// unambiguous personal invoice without guessing from today's ownership.
function withRoutes(row: Activity, seat: string, ledger?: Snapshot['ledger']) {
  if (!ledger || !row.payments.some((p) => p.category === 'payment' && !p.fromPlot)) return row
  const payments = row.payments.map((payment) => {
    const { from, to, amount, category } = payment
    if (category !== 'payment' || payment.fromPlot || (from !== seat && to !== seat)) return payment
    const matches = ledger.filter(
      (e) =>
        e.revision === row.revision &&
        e.turn === row.turn &&
        e.category === category &&
        e.amount === (from === seat ? -amount : amount) &&
        e.counterparty === (from === seat ? to : from),
    )
    if (matches.length !== 1) return payment
    const { plot, fromPlot, count, rate, wells } = matches[0]
    return fromPlot && plot ? { ...payment, plot, fromPlot, count, rate, wells } : payment
  })
  return { ...row, payments }
}

export function recap(
  room: Pick<Snapshot, 'turn' | 'activity' | 'strikes'> & Partial<Pick<Snapshot, 'ledger'>>,
  seat: string,
  all: boolean,
) {
  const rows = room.activity ?? []
  const previous = previousTurn(rows, room.turn, seat)
  const turns = new Map<number, { rows: Activity[]; changes: ReturnType<typeof counts> }>()
  const transfers: {
    turn: number
    route?: Pick<Snapshot['ledger'][number], 'plot' | 'fromPlot' | 'count' | 'rate' | 'wells'>
    other: string
    amount: number
    category: Activity['payments'][number]['category']
  }[] = []
  let received = 0,
    paid = 0
  const total = counts()
  for (const entry of rows) {
    const row = withRoutes(entry, seat, room.ledger)
    if (!all && previous !== undefined && row.turn <= previous) continue
    let group = turns.get(row.turn)
    if (!group) {
      group = { rows: [], changes: counts() }
      turns.set(row.turn, group)
    }
    group.rows.push(row)
    const { changes } = group
    if (row.siteId && row.kind === 'drill') {
      // Older saves may have retired a lot and removed its strikes. Do not
      // guess its result from a log message or from current ownership.
      const outcome = row.discovery ?? room.strikes.find((s) => s.siteId === row.siteId)?.outcome
      if (!outcome) changes.unknown++
      else if (outcome === 'dry') changes.dry++
      else changes.oil++
    }
    for (const payment of row.payments) {
      const { from, to, amount, category } = payment
      if (category === 'land' || category === 'auction' || category === 'trade') changes.land++
      if (category === 'pipeline') changes.pipes++
      if (from !== seat && to !== seat) continue
      const income = to === seat
      if (income) received += amount
      else paid += amount
      transfers.push({
        turn: row.turn,
        ...(payment.fromPlot && {
          route: {
            plot: payment.plot ?? null,
            fromPlot: payment.fromPlot,
            rate: payment.rate,
            count: payment.count,
            wells: payment.wells,
          },
        }),
        other: income ? from : to,
        amount: income ? amount : -amount,
        category,
      })
    }
  }
  for (const { changes } of turns.values()) {
    total.oil += changes.oil
    total.dry += changes.dry
    total.land += changes.land
    total.pipes += changes.pipes
    total.unknown += changes.unknown
  }
  return {
    previous,
    turns: Array.from(turns).reverse(),
    transfers: transfers.reverse(),
    received,
    paid,
    ...total,
  }
}

// Payments can link a route without changing it. Never infer geometry from
// free-form messages, company names or an outstanding private proposal.
export function locations(row: Activity) {
  return [...new Set([...(row.plot ? [row.plot] : []), ...(row.relatedPlots ?? [])])]
}

const changesBoard = new Set([
  'drill',
  'sale',
  'lot',
  'retire',
  'land',
  'pipe',
  'fire',
  'refinery',
  'agreement',
])
export function changeLocations(row: Activity) {
  return changesBoard.has(row.kind) ? locations(row) : []
}

export function changedPlots(turns: ReturnType<typeof recap>['turns']) {
  const plots = new Set<number>()
  for (const [, { rows }] of turns)
    for (const row of rows) for (const plot of changeLocations(row)) plots.add(plot)
  return [...plots].sort((a, b) => a - b)
}
