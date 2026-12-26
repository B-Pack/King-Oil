// Design contracts only. No v1 command or setup can activate these modules.
// Keep intents, agreements, transfers and team aggregates outside public snapshots.
import type { plannedMechanics } from '@king/config'
import type { Action, Standing } from '@king/protocol'
import { check } from './state'

type FutureModule = (typeof plannedMechanics)[number]['id']
type Intention = Extract<Action, { type: 'pipe' | 'buy' | 'drill' }>
type PrivateOrders = ReadonlyMap<string, readonly Intention[]>
type Team = readonly string[]

export interface FutureRules {
  agreements: { pipelineId: string; parties: readonly [string, string]; royalty: number }
  acquisition: { seller: string; buyer: string; plots: readonly number[]; price: number }
  refineries: { region: number; connectedPlots: readonly number[]; owner: string }
  teams: {
    companies: readonly Team[]
    voluntaryTransfers: boolean
    goal: { type: 'combinedWorth' | 'combinedProduction'; target: number }
  }
  simultaneous: {
    phase: 'planning' | 'conflicts' | 'execution' | 'settlement' | 'advance'
    orders: PrivateOrders
  }
}

// A proposal has no authority to mutate a balance or open a turn. Future
// handlers must validate consent, use the engine's postings and recheck any
// resolved intent under the acting seat immediately before execution.
export interface ProposedChange<K extends FutureModule> {
  module: K
  revision: number
  requestedBy: string
  terms: Readonly<FutureRules[K]>
}

export function teamSizes(players: number) {
  if (!Number.isInteger(players) || players < 4 || players > 12) return []
  return Array.from({ length: Math.floor(players / 2) - 1 }, (_, i) => i + 2).filter(
    (size) => players % size === 0,
  )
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
