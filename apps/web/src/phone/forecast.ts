import {
  boardFor,
  routes,
  refineryReach,
  refineryIncome,
  owner,
  refinedPlots,
  refineryPrice,
  refiningBonus,
  wells,
} from '@king/config'
import type { Snapshot } from '@king/protocol'

export function pipelineTotals(room: Snapshot, id: string, transfer?: Parameters<typeof routes>[1]) {
  const lines = routes(room, transfer).filter((r) => r.source === id || r.target === id)
  const income = lines.reduce((sum, r) => sum + (r.source === id ? r.amount : 0), 0)
  const expenses = lines.reduce((sum, r) => sum + (r.target === id ? r.amount : 0), 0)
  return { income, expenses, lines }
}

export function refineryForecast(room: Snapshot, id: string, hub: number) {
  const covered = refinedPlots(room)
  const extra = hub ? refineryReach(room, hub).filter((plot) => !covered.has(plot)) : []
  const beneficiaries = room.seats.map((seat) => ({
    seat,
    bonus: extra
      .filter((plot) => seat.plots.includes(plot))
      .reduce((sum, plot) => sum + wells(room, plot) * refiningBonus, 0),
  }))
  const bonus = beneficiaries.find((row) => row.seat.id === id)?.bonus ?? 0
  return {
    extra,
    bonus,
    draws: bonus ? Math.ceil(refineryPrice / bonus) : null,
    others: beneficiaries.filter((row) => row.seat.id !== id && row.bonus > 0),
  }
}

// Compare the same destination production with and without one more line.
// Recomputing routes also retires any discount tied to the previous line count.
export function lineForecast(room: Snapshot, company: string, from: number, to: number, extra: number) {
  const before = routes(room)
  const expanded = { ...room, pipes: [...room.pipes, { id: 'preview', from, to }] }
  const after = routes(expanded)
  const old = before.find((r) => r.from === from && r.to === to)
  const line = after.find((r) => r.from === from && r.to === to)
  if (!line) return null
  const unused = boardFor(room).sites.filter(
    (s) => s.plot === to && !room.strikes.some((hit) => hit.siteId === s.id),
  ).length
  const gain = line.amount - (old?.amount ?? 0)
  const added = Math.min(unused, Math.max(0, Math.floor(extra)))
  const projected = gain + added * (line.rate - (old?.rate ?? 0))
  const income = after.reduce((sum, r) => sum + (r.source === company ? r.amount : 0), 0)
  const bills = after.reduce((sum, r) => sum + (r.target === company ? r.amount : 0), 0)
  const competition = before.filter((r) => r.to === to && r.source !== company && !r.idle)
  const coverage = refinedPlots(expanded)
  const refinery = room.config?.refineries
    ? [from, to].map((plot) => {
        const served = coverage.has(plot)
        const delta = refineryIncome(expanded, [plot]) - refineryIncome(room, [plot])
        return { plot, served, delta, name: owner(room, plot)?.name }
      })
    : []
  return { old, unused, projected, income, bills, added, competition, refinery }
}
