import { boardFor, pipeSegment, type Point } from '@king/config'
import type { Snapshot } from '@king/protocol'
import type { BoardReview } from '../contract'
import { plotFrame } from './navigation'
import { deedKinds } from './scene'

export type Trace = NonNullable<BoardReview['route']>
type Endpoint = { title: string; point: Point; below?: boolean; bank?: boolean }
export type Flow = { payer: Endpoint; receiver: Endpoint; crossing?: Point; amount: number }

// Cash always runs opposite the direction of construction. Retain the original
// plot numbers even when a company has since sold land or lost a line to fire.
export function routeFlow(room: Snapshot, { from, to, amount, planned, count }: Trace): Flow | undefined {
  const { plots } = boardFor(room)
  const receiver = plots[from - 1],
    payer = plots[to - 1]
  if (!receiver || !payer || from === to) return
  const crossing = pipeSegment(from, to, planned && count ? count - 1 : 0, room)
  if (!crossing) return
  const [[x, y], [u, v]] = crossing
  // Some Classic plots have closely spaced printed numbers. Stagger
  // the tags when the paired view would overlap them on a small handset.
  const { span } = plotFrame(payer, receiver)
  const stagger =
    Math.abs(payer.label[0] - receiver.label[0]) < span * 0.38 &&
    Math.abs(payer.label[1] - receiver.label[1]) < span * 0.2
  const payerLower = payer.label[1] >= receiver.label[1]
  return {
    payer: { title: 'Plot ' + to, point: payer.label, below: stagger && payerLower },
    receiver: { title: 'Plot ' + from, point: receiver.label, below: stagger && !payerLower },
    crossing: [(x + u) / 2, (y + v) / 2],
    amount: Math.abs(amount),
  }
}

// Work only from the projected transfer rows. A queued bill and an offer
// are never proof of payment. A turn handoff can post two rows at once.
export function liveFlows(room: Snapshot) {
  const { plots, width, height, expanded } = boardFor(room)
  const activity = room.activity ?? []
  const last = activity.at(-1)
  const flows: Flow[] = []
  if (!last || room.paused || room.skipping || room.phase === 'lobby') return flows
  function company(id: string, plot?: number, stamp?: boolean): Endpoint | undefined {
    if (id === 'bank') return { title: 'Bank', bank: true, point: [500, expanded ? 470 - height / 2 : 500] }
    const index = room.seats.findIndex((s) => s.id === id)
    if (index < 0) return
    const seat = room.seats[index]
    const holding = plot && seat.plots.includes(plot) ? plot : seat.plots[0]
    const point: Point = plots[holding - 1]?.label ?? [
      500 + width * ((index + 0.5) / room.seats.length - 0.5),
      500 + height / 2 - 30,
    ]
    return { title: seat.company || seat.name, point, below: !!stamp && plot === holding }
  }
  for (const row of activity.slice(-2)) {
    if (row.revision !== last.revision) continue
    for (const p of row.payments) {
      if (p.amount <= 0 || ['allocation', 'opening', 'return'].includes(p.category)) continue
      if (p.category === 'payment' && p.fromPlot && p.plot) {
        const line = routeFlow(room, { from: p.fromPlot, to: p.plot, amount: p.amount })
        if (line) flows.push(line)
        continue
      }
      // Unassigned money (e.g. a royalty covering several plots) is a
      // company total. Never fabricate a per-plot royalty from the card.
      const plot = p.category === 'drill' && room.hold?.kind === 'drill' ? room.hold.plot : row.plot
      const payer = company(p.from, plot, deedKinds.has(row.kind))
      const receiver = company(p.to, plot)
      if (payer && receiver) flows.push({ payer, receiver, amount: p.amount })
    }
  }
  return flows
}

// Multiple invoices can share a payer. Combine their badges while keeping
// the individual lines and the gross inflows and outflows separate.
export function cashTags(flows: Flow[], planned = false) {
  const tags = new Map<string, Endpoint & { amount: number; income: boolean }>()
  function post(endpoint: Endpoint, amount: number, income: boolean) {
    if (endpoint.bank) return
    const key = [...endpoint.point, endpoint.title, income].join(':')
    tags.set(key, { ...endpoint, income, amount: (tags.get(key)?.amount ?? 0) + amount })
  }
  for (const { payer, receiver, amount } of flows) {
    post(payer, amount, false)
    post(receiver, amount, true)
  }
  return Array.from(tags.values(), ({ amount, income, ...anchor }) => {
    return {
      ...anchor,
      label: planned
        ? income
          ? 'Source'
          : 'Target'
        : (income ? '+' : '−') + '$' + amount.toLocaleString('en-US'),
      fill: planned ? '#164969' : income ? '#0d5336' : '#932b1e',
      accent: planned ? '#a2f6f1' : income ? '#b5ffcb' : '#ffdfa0',
    }
  })
}
