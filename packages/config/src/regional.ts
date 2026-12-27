import type { Modifier, Seat, Snapshot } from '@king/protocol'
import { plots } from './map'
import { eventRegistry } from './options'
import { wells } from './rules'

export const regionOf = (plot: number) => Math.floor((plot - 1) / plots.length)

type Drawer = Pick<Seat, 'name' | 'plots'>
export function regionalText(effect: Modifier, count = plots.length, drawer?: Drawer, mine = false) {
  const { id, region, value, through } = effect
  if (region === undefined || (id !== 'shortage' && id !== 'moratorium')) return
  const first = region * plots.length + 1
  const last = Math.min(count, first + plots.length - 1)
  const place = 'Region ' + (region + 1)
  const range = place + ' — ' + (first === last ? 'plot ' + first : 'plots ' + first + '–' + last)
  const impact = id === 'shortage' ? '+' + value + '% production royalties' : 'Drilling suspended'
  const headline = eventRegistry.find((e) => e.id === id)!.name + ' — ' + impact
  const scope =
    id === 'shortage'
      ? 'Every company earns the bonus on producing wells in ' + place + ', including competitors.'
      : 'Every company must stop drilling in ' + place + ', including competitors.'
  const duration = 'One circuit, through turn ' + through + ' — until every remaining player has had a turn.'
  const anchor = drawer?.plots[0]
  const why = anchor
    ? (mine ? 'Your' : drawer!.name + '’s') + ' first property, plot ' + anchor + ', sets the region.'
    : 'The drawer owns no land, so Region 1 applies.'
  return { headline, range, scope, duration, why, impact }
}

export function regionalDraw(room: Snapshot, viewer?: Seat) {
  if (room.hold?.kind !== 'card' || !room.card?.event) return
  // resolveEvent appends the effect even when refreshing an earlier region.
  const effect = room.modifiers?.at(-1)
  if (!effect || effect.id !== room.card.event || effect.region === undefined || effect.through < room.turn)
    return
  const drawer = room.seats.find((s) => s.id === room.active)
  if (!drawer) return
  const mine = viewer?.id === drawer.id
  if (
    viewer &&
    !mine &&
    (viewer.eliminated ||
      !viewer.plots.some(
        (plot) => regionOf(plot) === effect.region && (effect.id === 'moratorium' || wells(room, plot) > 0),
      ))
  )
    return
  return regionalText(effect, room.plotCount, drawer, mine)
}

// Only used for public overlays. Ownership and geometry never determine a region.
export function regionalTint(room: Pick<Snapshot, 'modifiers'>, plot: number) {
  const region = regionOf(plot)
  const effects = room.modifiers
  if (effects?.some((m) => m.id === 'moratorium' && m.region === region)) return '#ad361724'
  if (effects?.some((m) => m.id === 'shortage' && m.region === region)) return '#00765930'
}
