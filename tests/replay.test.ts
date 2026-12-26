import { expect, it } from 'vitest'
import { replayAt } from '../apps/web/src/replay'
import { plotOfSite } from '../packages/config/src/index'
import { boardChange } from '../packages/engine/src/replay'
import { openRoom } from '../packages/engine/src/state'
import { playthrough } from './playthrough'

it('matches every public standing when seeking forward and backwards through a full game', () => {
  const game = playthrough(4, true, 3, true)
  const { history } = game
  expect(history[0].board).toEqual({})
  expect(history.some((f) => f.board?.pipes?.length)).toBe(true)
  expect(history.some((f) => !f.board)).toBe(true)
  const before = JSON.stringify(history)
  for (let i = history.length - 1; i >= 0; i--) {
    const board = replayAt(game, i)
    for (const { seatId, plots, wells, pipes } of history[i].players) {
      const owned = board.seats.find((s) => s.id === seatId)!.plots
      expect(owned).toHaveLength(plots)
      expect(board.pipes.filter((p) => owned.includes(p.from))).toHaveLength(pipes)
      expect(
        board.strikes.filter((s) => owned.includes(plotOfSite(s.siteId)) && !s.capped && s.outcome !== 'dry'),
      ).toHaveLength(wells)
    }
  }
  expect(replayAt(game, 0).strikes).toHaveLength(0)
  expect(JSON.stringify(history)).toBe(before)
})

it('retains discoveries through a sale and a fire, then removes pieces when a lot closes', () => {
  const game = openRoom('SAMPLE', false).game
  const purchase = structuredClone(game)
  const seat = { ready: true, plots: [1], eliminated: false, cash: 0, unpaid: 0 }
  purchase.seats = [
    { ...seat, id: 'a', name: 'A', colour: 'red' },
    { ...seat, plots: [2], id: 'b', name: 'B', colour: 'blue' },
  ]
  purchase.strikes.push({ siteId: '1-01', outcome: 'deep', cost: 6000, seatId: 'a', at: 11 })
  purchase.pipes.push({ id: '1', from: 1, to: 2 })
  const point = { turn: 0, revision: 1, event: 'Purchase', bank: 0, players: [] }
  const board = boardChange(game, purchase)
  purchase.history.push({ ...point, board })
  const sale = structuredClone(purchase)
  sale.seats[0].plots = []
  sale.seats[1].plots.push(1)
  sale.history.push({ ...point, board: boardChange(purchase, sale) })
  const fire = structuredClone(sale)
  fire.strikes[0].capped = true
  fire.pipes = []
  fire.history.push({ ...point, board: boardChange(sale, fire) })
  const closed = structuredClone(fire)
  closed.seats[1].plots = [2]
  closed.closed = [1]
  closed.strikes = []
  closed.history.push({ ...point, board: boardChange(fire, closed) })
  expect(replayAt(closed, 3)).toMatchObject({ strikes: [], closed: [1], pipes: [] })
  expect(replayAt(closed, 2).strikes[0].capped).toBe(true)
  expect(replayAt(closed, 1).seats[1].plots).toEqual([1, 2])
  expect(replayAt(closed, 1).strikes[0].capped).toBeFalsy()
  expect(replayAt(closed, 0).pipes).toEqual(purchase.pipes)
  delete purchase.history[0].board
  expect(boardChange(purchase, sale)).toBeUndefined()
})
