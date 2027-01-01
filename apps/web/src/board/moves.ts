import { boardFor } from '@king/config'
import type { Activity, Seat, Snapshot } from '@king/protocol'
import { changeLocations, previousTurn } from '../phone/recap'

const labels: Record<string, string> = {
  drill: 'Drilling',
  land: 'Purchase',
  sale: 'Property sale',
  lot: 'Auction purchase',
  retire: 'Plot closed',
  pipe: 'Pipeline built',
  agreement: 'Agreement',
  fire: 'Fire',
  refinery: 'Refinery',
}

export type MoveFilter = 'all' | 'mine' | 'drill' | 'land' | 'pipe' | 'fire'
type Feed = Pick<Snapshot, 'activity' | 'turn' | 'plotCount' | 'terrain' | 'strikes'> & {
  seats: Pick<Seat, 'id' | 'plots'>[]
}
export function moveTitle(row: Activity) {
  if (row.kind === 'drill' && row.discovery)
    return row.discovery === 'dry'
      ? 'Dry hole'
      : row.discovery[0].toUpperCase() + row.discovery.slice(1) + ' oil'
  return labels[row.kind] ?? 'Board change'
}

// Only use structured links from projected, committed board changes. Never
// extract locations from text, private survey reports or financial records.
export function recentMoves(room: Feed, seat: string | null, all: boolean, filter: MoveFilter) {
  const rows = room.activity ?? []
  const previous = previousTurn(rows, room.turn, seat)
  const mine = room.seats.find((s) => s.id === seat)?.plots ?? []
  const map = boardFor(room)
  const moves = rows
    .flatMap((row) => {
      if (!all && previous !== undefined && row.turn <= previous) return []
      const plots = changeLocations(row).filter(
        (id) => Number.isInteger(id) && id > 0 && id <= map.plots.length,
      )
      if (!plots.length) return []
      if (filter === 'mine' && !plots.some((p) => mine.includes(p))) return []
      if (filter === 'land' && !['land', 'sale', 'lot', 'retire'].includes(row.kind)) return []
      if (filter === 'pipe' && !['pipe', 'agreement', 'refinery'].includes(row.kind)) return []
      if ((filter === 'drill' || filter === 'fire') && row.kind !== filter) return []
      // A retired property may have lost its strikes. Keep the event but only
      // offer exact well focus if that public well still exists on this parcel.
      const siteId =
        row.kind === 'drill' &&
        row.siteId &&
        room.strikes.some((s) => s.siteId === row.siteId) &&
        map.sites.some((s) => s.id === row.siteId && s.plot === plots[0])
          ? row.siteId
          : undefined
      return [{ id: row.turn + '-' + row.revision, row, plots, siteId }]
    })
    .reverse()
  return { moves, previous }
}

export function selectedMove(
  moves: ReturnType<typeof recentMoves>['moves'],
  pick: { id?: string; plot?: number },
) {
  const index = Math.max(
    0,
    moves.findIndex((m) => m.id === pick.id),
  )
  const current = moves[index]
  const plot =
    current && pick.id === current.id && pick.plot && current.plots.includes(pick.plot)
      ? pick.plot
      : current?.plots[0]
  return { index, current, plot }
}

// One inspection session on this device. A revision tracks how far the player
// has read, independently of their currently selected (possibly older) plot.
export type Reading = {
  through: number
  filter: MoveFilter
  all: boolean
  follow: boolean
  id?: string
  plot?: number
}

export function startReading(revision: number, filter: MoveFilter = 'all', all = false): Reading {
  return { through: revision, filter, all, follow: false }
}

export function reviewMoves(room: Feed, seat: string | null, reading: Reading) {
  const { moves, previous } = recentMoves(room, seat, reading.all, reading.filter)
  const selection = selectedMove(moves, reading.follow ? {} : reading)
  const count = reading.follow ? 0 : moves.filter((m) => m.row.revision > reading.through).length
  // Moves are newest first. Read new moves in arrival order, even if a
  // fast-forward delivered several changes to the same plot together.
  function read(index: number, plot?: number, follow = false): Reading {
    const move = moves[index]
    return {
      ...reading,
      id: move?.id,
      plot,
      follow,
      through: Math.max(
        reading.through,
        move?.row.revision ?? 0,
        reading.follow ? (moves[0]?.row.revision ?? 0) : 0,
      ),
    }
  }
  return { moves, previous, ...selection, count, read }
}
