import { rosterTeams, teamSizes } from '@king/config'
import type { Standing } from '@king/protocol'
import { check, type Game } from './state'
export { teamSizes }
type Team = readonly string[]
export function teamResults(game: Game, players: Standing[], production: boolean) {
  const teams = rosterTeams(game.seats, game.config?.teamSize)
  if (!teams.length) return []
  const totals = teamTotals(players, teams)
  const scores = totals.map((row, i) =>
    players.some((p) => teams[i].includes(p.seatId) && !p.eliminated)
      ? production
        ? row.producing
        : row.worth
      : -1,
  )
  return totals.map((row, i) => ({
    ...row,
    members: teams[i],
    place: 1 + scores.filter((n) => n > scores[i]).length,
  }))
}

// Calculate settlement projections without pooling any company cash.
export function teamTotals(players: readonly Standing[], teams: readonly Team[]) {
  const remaining = new Map(players.map((p) => [p.seatId, p]))
  const size = teams[0]?.length
  check(
    teamSizes(players.length).includes(size) && size * teams.length === players.length,
    'Expected equal teams with every company assigned.',
  )
  return teams.map((team) => {
    check(team.length === size, 'Unequal team sizes.')
    let worth = 0,
      producing = 0
    for (const id of team) {
      const company = remaining.get(id)
      check(company, 'Unknown or duplicate team member.')
      remaining.delete(id)
      if (!company.eliminated) {
        worth += company.cash + company.assets + company.unpaid
        producing += company.wells
      }
    }
    return { worth, producing }
  })
}
