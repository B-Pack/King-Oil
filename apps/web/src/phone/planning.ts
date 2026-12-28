import type { Action, Seat, Snapshot } from '@king/protocol'
import { boardFor, canPipe, openSites, owner, pipePrice, drillPrice } from '@king/config'
export type Intent = Extract<Action, { type: 'buy' | 'pipe' | 'drill' }> | { type: 'drillPlot'; plot: number }

export function options(room: Snapshot, me: Seat): Intent[] {
  const { plots } = boardFor(room)
  const choices: Intent[] = []
  for (const plot of plots) {
    if (!owner(room, plot.id) && !room.closed.includes(plot.id)) choices.push({ type: 'buy', plot: plot.id })
  }
  const open = openSites(room, me.id)
  for (const plot of new Set(open.map((s) => s.plot))) choices.push({ type: 'drillPlot', plot })
  for (const site of open) choices.push({ type: 'drill', siteId: site.id })
  for (const from of me.plots) {
    for (const target of plots)
      if (canPipe(room, from, target.id)) choices.push({ type: 'pipe', from, to: target.id })
  }
  return choices
}

// A plan is a private local note until confirmed. Recheck against the
// current projection first. The server must still accept the exact command.
export function available(room: Snapshot, me: Seat, action: Intent) {
  if (
    room.planUntil !== undefined ||
    !room.config?.planning ||
    room.active !== me.id ||
    me.eliminated ||
    room.hold ||
    room.offer ||
    room.debt ||
    room.paused ||
    room.auction
  )
    return false
  switch (action.type) {
    case 'drillPlot':
      return (
        room.phase === 'drill' &&
        room.remaining > 0 &&
        openSites(room, me.id).some((s) => s.plot === action.plot)
      )
    case 'drill':
      return (
        room.phase === 'drill' &&
        room.remaining > 0 &&
        openSites(room, me.id).some((s) => s.id === action.siteId)
      )
    case 'pipe':
      return (
        ['draw', 'declare', 'drill', 'purchase', 'end'].includes(room.phase) &&
        (me.cash ?? 0) >= pipePrice &&
        me.plots.includes(action.from) &&
        canPipe(room, action.from, action.to)
      )
    case 'buy': {
      const opening = room.phase === 'land' && !me.plots.length
      const extra = room.phase === 'purchase' && room.card?.purchase === true
      const plot = boardFor(room).plots[action.plot - 1]
      return !!(
        (opening || extra) &&
        plot &&
        !owner(room, plot.id) &&
        !room.closed.includes(plot.id) &&
        plot.price <= (me.cash ?? 0)
      )
    }
  }
}
export function technology(room: Snapshot, me: Seat) {
  return room.modifiers?.find((m) => m.id === 'technology' && m.seatId === me.id)?.value ?? 0
}
const price = (n: number) => '$' + n.toLocaleString('en-US')
export function describe(room: Snapshot, me: Seat, intent: Intent) {
  switch (intent.type) {
    case 'buy':
      return 'Buy plot ' + intent.plot + ' · ' + price(boardFor(room).plots[intent.plot - 1].price)
    case 'drillPlot':
      return 'Drill plot ' + intent.plot + ' · choose site later'
    case 'drill':
      return (
        'Drill ' + intent.siteId + ' · up to ' + price(Math.max(0, drillPrice.deep - technology(room, me)))
      )
    case 'pipe':
      return 'Pipeline ' + intent.from + ' → ' + intent.to + ' · ' + price(pipePrice)
  }
}
