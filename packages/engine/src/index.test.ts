import { expect, it, vi } from 'vitest'
import { sites, supply } from '@king/config'
import { apply, host, openRoom, validatePreview, type Context, type Move } from './index'

// Fixed inputs exercise all plunger depths independently of the live sampler.
function fixture() {
  const drill = vi.fn<Context['drill']>(() => ({ cost: 6000, outcome: 'dry' }))
  const ctx: Context = { at: 123, tieBreak: 1, connected: new Set(['a', 'b']), drill }
  let state = openRoom('SAMPLE', true)
  function play(actor: string, action: Move) {
    state = apply(state.game, actor, action, ctx)
    const { game, entries } = state
    expect(game.seats.reduce((total, p) => total + p.cash, game.bank)).toBe(supply)
    expect(entries.reduce((sum, p) => sum + p.amount, 0)).toBe(0)
    return state
  }
  play('a', { type: 'join', name: 'Ada', colour: 'red' })
  play('b', { type: 'join', name: 'Bea', colour: 'blue' })
  play('a', { type: 'ready', ready: true })
  play('b', { type: 'ready', ready: true })
  return {
    play,
    ctx,
    drill,
    get game() {
      return state.game
    },
  }
}

it('requires a connected, ready pair before the host can start', () => {
  const f = fixture()
  expect(f.game.bank).toBe(532000)
  expect(f.game.seats.map((p) => p.cash)).toEqual([80000, 80000])
  expect(() => f.play('a', { type: 'start' })).toThrow(/host/)
  f.play('a', { type: 'ready', ready: false })
  expect(() => f.play(host, { type: 'start' })).toThrow(/ready/)
  f.play('a', { type: 'ready', ready: true })
  f.ctx.connected = new Set(['a'])
  expect(() => f.play(host, { type: 'start' })).toThrow(/connected/)
})

it('reserves only vacant land in seat order and uses the supplied tie-break for equal prices', () => {
  const f = fixture()
  f.play(host, { type: 'start' })
  expect(() => f.play('b', { type: 'buy', plot: 1 })).toThrow(/turn/)
  expect(() => f.play('a', { type: 'buy', plot: 99 })).toThrow(/Unknown/)
  f.play('a', { type: 'buy', plot: 1 })
  expect(() => f.play('b', { type: 'buy', plot: 1 })).toThrow(/already/)
  f.play('b', { type: 'buy', plot: 17 })
  expect(f.game).toMatchObject({ active: 'b', phase: 'drill', turn: 1, bank: 556000 })
})

it.each([
  ['shallow', 2000],
  ['medium', 4000],
  ['deep', 6000],
  ['dry', 6000],
] as const)('commits a %s result and advances with balanced postings', (outcome, cost) => {
  const f = fixture()
  f.play(host, { type: 'start' })
  f.play('a', { type: 'buy', plot: 1 })
  f.play('b', { type: 'buy', plot: 2 })
  const site = sites.find((s) => s.plot === 1)!
  const siteB = sites.find((s) => s.plot === 2)!
  const move = { type: 'drill', siteId: site.id } as const
  const before = f.game
  validatePreview(f.game, 'a', { siteId: site.id, plot: 1 })
  expect(() => validatePreview(f.game, 'a', { siteId: site.id, plot: 2 })).toThrow()
  expect(() => f.play('a', { ...move, siteId: siteB.id })).toThrow(/own plot/)
  expect(() => f.play('b', move)).toThrow(/turn/)
  expect(() => f.play('a', { type: 'pause', paused: true })).toThrow(/host/)
  f.play(host, { type: 'pause', paused: true })
  expect(() => f.play('a', move)).toThrow(/paused/)
  f.play(host, { type: 'pause', paused: false })
  expect(f.drill).not.toHaveBeenCalled()
  f.drill.mockReturnValue({ outcome, cost })
  const { game, entries } = f.play('a', move)
  expect(f.drill).toHaveBeenCalledWith(site)
  expect(game.strikes).toEqual([{ outcome, cost, at: 123, siteId: site.id, seatId: 'a' }])
  expect(game).toMatchObject({ bank: 552000 + cost, active: 'b', turn: 2 })
  expect(entries.map((e) => [e.participant, e.amount, e.balance])).toEqual([
    ['a', -cost, 68000 - cost],
    ['bank', cost, 552000 + cost],
  ])
  expect(before.strikes).toHaveLength(0)
  f.play('b', { type: 'drill', siteId: siteB.id })
  expect(() => f.play('a', move)).toThrow(/already/)
  expect(f.drill).toHaveBeenCalledTimes(2)
})

it('ends practice when the next player has no free socket', () => {
  const f = fixture()
  f.play(host, { type: 'start' })
  f.play('a', { type: 'buy', plot: 2 })
  f.play('b', { type: 'buy', plot: 3 })
  const sorted = [3, 2].map((plot) => sites.filter((s) => s.plot === plot))
  for (const [i, site] of sorted[0].entries()) {
    f.play('b', { type: 'drill', siteId: site.id })
    if (sorted[1][i]) f.play('a', { type: 'drill', siteId: sorted[1][i].id })
  }
  expect(f.game).toMatchObject({ phase: 'finished', active: null })
})
