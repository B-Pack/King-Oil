import { expect, it } from 'vitest'
import type { Activity } from '@king/protocol'
import { recentMoves, selectedMove, moveTitle } from './moves'

function event(turn: number, kind: string, data: Partial<Activity>): Activity {
  return { turn, revision: turn, at: turn, seatId: 'other', text: 'Plot 7', kind, payments: [], ...data }
}
const drill = event(14, 'drill', { plot: 81, siteId: '81-01', discovery: 'shallow' })
const table = {
  turn: 14,
  plotCount: 81,
  terrain: 47,
  seats: [{ id: 'me', plots: [2] }],
  strikes: [{ seatId: 'other', siteId: '81-01', at: 1, outcome: 'shallow' as const, cost: 2000 }],
  activity: [
    event(2, 'land', { plot: 2, seatId: 'me', beginsTurn: true }),
    event(5, 'pipe', { plot: 1, relatedPlots: [2, 2, 1, 0, -1, 82, 3.5] }),
    event(11, 'lot', { seatId: 'me', plot: 3 }),
    event(13, 'fire', { relatedPlots: [15, 16] }),
    drill,
  ],
}

it('includes the current turn, ignores off-turn purchases as boundaries and labels original discoveries', () => {
  const { moves, previous } = recentMoves(table, 'me', false, 'all')
  expect(previous).toBe(2)
  expect(moves.map((m) => m.plots)).toEqual([[81], [15, 16], [3], [1, 2]])
  expect(moves[0]).toMatchObject({ id: '14-14', siteId: '81-01' })
  expect(moveTitle(moves[0].row)).toBe('Shallow oil')
  expect(recentMoves(table, null, false, 'all').moves).toHaveLength(5)
  expect(recentMoves(table, 'me', true, 'land').moves.map((m) => m.plots)).toEqual([[3], [2]])
})

it('matches either pipeline endpoint against current ownership and groups connected properties', () => {
  expect(recentMoves(table, 'me', false, 'mine').moves.map((m) => m.plots)).toEqual([[1, 2]])
  expect(recentMoves(table, 'me', true, 'pipe').moves.map((m) => m.plots)).toEqual([[1, 2]])
  expect(recentMoves(table, null, true, 'fire').moves.map((m) => m.plots)).toEqual([[15, 16]])
})

it('keeps the drill plot when the well no longer exists or belongs to a different plot', () => {
  const retired = recentMoves({ ...table, strikes: [] }, null, true, 'drill').moves
  expect(retired[0].plots).toEqual([81])
  expect(retired[0].siteId).toBeUndefined()
  const mismatched = { ...drill, plot: 3, discovery: undefined }
  expect(
    recentMoves({ ...table, activity: [mismatched] }, null, true, 'drill').moves[0].siteId,
  ).toBeUndefined()
  expect(moveTitle(mismatched)).toBe('Drilling')
})

it('never derives targets from proposals, money, survey data, out of range IDs or free text', () => {
  const activity = ['offer', 'survey', 'bid', 'payment', 'plan'].map((kind) =>
    event(1, kind, { plot: 2, relatedPlots: [1] }),
  )
  activity.push(event(2, 'land', {}), event(3, 'fire', { plot: 82 }))
  expect(recentMoves({ ...table, activity }, 'me', true, 'all').moves).toEqual([])
  expect(recentMoves({ ...table, activity: undefined }, null, true, 'all').moves).toEqual([])
})

it('pins the chosen pipeline endpoint as new moves arrive and releases it when it leaves the feed', () => {
  const first = recentMoves(table, 'me', false, 'pipe').moves
  const pick = { id: first[0].id, plot: 2 }
  const activity = [...table.activity, event(14, 'pipe', { plot: 8, revision: 15 })]
  const updated = recentMoves({ ...table, activity }, 'me', false, 'pipe').moves
  expect(selectedMove(updated, pick)).toMatchObject({ index: 1, plot: 2 })
  expect(selectedMove(updated.slice(0, 1), pick)).toMatchObject({ index: 0, plot: 8 })
  expect(selectedMove([], pick).plot).toBeUndefined()
})
