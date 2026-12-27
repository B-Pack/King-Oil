import { boardFor, routes } from '@king/config'
import type { Snapshot } from '@king/protocol'

// Compare the same destination production with and without one more line.
// Recomputing routes also retires any discount tied to the previous line count.
export function lineForecast(room: Snapshot, company: string, from: number, to: number, extra: number) {
  const before = routes(room)
  const after = routes({ ...room, pipes: [...room.pipes, { id: 'preview', from, to }] })
  const old = before.find(r => r.from === from && r.to === to)
  const line = after.find(r => r.from === from && r.to === to)
  if (!line) return null
  const unused = boardFor(room).sites.filter(s => s.plot === to && !room.strikes.some(hit => hit.siteId === s.id)).length
  const gain = line.amount - (old?.amount ?? 0)
  const added = Math.min(unused, Math.max(0, Math.floor(extra)))
  const projected = gain + added * (line.rate - (old?.rate ?? 0))
  const income = after.reduce((sum,r) => sum + (r.source === company ? r.amount : 0), 0)
  const bills = after.reduce((sum,r) => sum + (r.target === company ? r.amount : 0), 0)
  return { old, unused, projected, income, bills, added }
}
