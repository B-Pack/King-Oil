import { expect, it, vi } from 'vitest'
import {
  billCounts,
  fireLoss,
  inventory,
  openSites,
  owner,
  plotOfSite,
  sites,
  supply,
  routes,
  startingCash,
  drillPrice,
  wells,
} from '@king/config'
import { apply, openRoom, host, validatePreview, type Context, type Move, type Game } from './index'

const names = ['a', 'b', 'c', 'd']
function table(n = 2, random: Context['random'] = () => 0) {
  const drill = vi.fn<Context['drill']>(() => ({ cost: 6000, outcome: 'dry' }))
  const ctx: Context = { at: 1, random, drill, connected: new Set(names) }
  let game = openRoom('SAMPLE', true).game
  function play(actor: string, move: Move) {
    ctx.at += 100
    const result = apply(game, actor, move, ctx)
    game = result.game
    expect(game.seats.reduce((v, p) => v + p.cash, game.bank)).toBe(supply)
    expect(result.entries.reduce((v, p) => v + p.amount, 0)).toBe(0)
    return result
  }
  for (let i = 0; i < n; i++) {
    play(names[i], { type: 'join', name: names[i], colour: (['red', 'blue', 'yellow', 'white'] as const)[i] })
    play(names[i], { type: 'ready', ready: true })
  }
  const turn = (move: Move) => play(game.active!, move)
  const ack = () => turn({ type: 'continue' })
  function setup(plots = [1, 2, 3, 4]) {
    play(host, { type: 'start' })
    ack()
    for (let i = 0; i < n; i++) {
      turn({ type: 'buy', plot: plots[names.indexOf(game.active!)] })
      ack()
    }
  }
  return {
    play,
    ctx,
    drill,
    setup,
    turn,
    ack,
    get game() {
      return game
    },
  }
}

it('matches all bill counts, four starting banks and the printed card inventory', () => {
  expect(billCounts.reduce((v, b) => v + b.supply * b.value, 0)).toBe(supply)
  expect(billCounts.reduce((v, b) => v + b.each * b.value, 0)).toBe(startingCash)
  expect([1, 2, 3, 4].map((n) => table(n).game.bank)).toEqual([612000, 532000, 452000, 372000])
  expect(inventory).toHaveLength(32)
  expect(inventory.filter((c) => c.kind === 'fire')).toHaveLength(2)
  expect(inventory.filter((c) => c.kind === 'depletion')).toHaveLength(5)
  for (const [rate, no, yes] of [
    [500, '22234', '234'],
    [1000, '', '123'],
    [2000, '23344', '1'],
    [3000, '1234', ''],
    [4000, '1234', ''],
  ] as const)
    for (const purchase of [false, true])
      expect(
        inventory
          .filter((c) => c.kind === 'royalty' && c.rate === rate && c.purchase === purchase)
          .map((c) => c.max)
          .join(''),
      ).toBe(purchase ? yes : no)
})
it('starts only with two to four ready, connected seats via host or the first phone', () => {
  const f = table()
  expect(() => table(1).play('a', { type: 'start' })).toThrow()
  expect(() => f.play('b', { type: 'start' })).toThrow(/host/)
  f.play('b', { type: 'ready', ready: false })
  expect(() => f.play('a', { type: 'start' })).toThrow(/ready/)
  f.play('b', { type: 'ready', ready: true })
  f.ctx.connected = new Set(['b'])
  expect(() => f.play(host, { type: 'start' })).toThrow(/connected/)
  f.ctx.connected = new Set(names)
  f.play('a', { type: 'start' })
  expect(f.game.hold?.kind).toBe('drawOrder')
  f.play(host, { type: 'pause', paused: true })
  expect(() => f.ack()).toThrow(/paused/)
  f.play(host, { type: 'pause', paused: false })
  expect(() => f.play(host, { type: 'continue' })).toThrow()
  expect(() => f.play('b', { type: 'continue' })).toThrow()
  expect(() => f.turn({ type: 'buy', plot: 1 })).toThrow()
  f.ack()
  expect(() => f.play('b', { type: 'buy', plot: 1 })).toThrow(/turn/)
  f.turn({ type: 'buy', plot: 1 })
  f.ack()
  expect(() => f.turn({ type: 'buy', plot: 1 })).toThrow(/already/)
})
it('accepts all four opening draws, rotates clockwise, then uses next highest unique price or random tie', () => {
  for (let k = 0; k < 4; k++) {
    const f = table(4, (n) => k % n)
    f.play('a', { type: 'start' })
    expect(f.game.active).toBe(names[k])
    expect(f.game.deck).toHaveLength(32)
    f.ack()
    for (let i = 0; i < 4; i++) {
      expect(f.game.active).toBe(names[(k + i) % 4])
      f.turn({ type: 'buy', plot: [1, 17, 4, 2][(k + i) % 4] })
      f.ack()
    }
    expect(f.game.active).toBe('c')
  }
  const f = table(2, (n) => n - 1)
  f.setup([1, 18])
  expect(f.game.active).toBe('b')
})

it.each(Object.entries(drillPrice))(
  'settles %s exactly once, with no timer or spectator bypass',
  (result, cost) => {
    const f = table()
    f.setup()
    f.game.deck = [{ kind: 'royalty', rate: 500, max: 3, purchase: true }]
    f.turn({ type: 'draw' })
    f.ack()
    expect(() => f.turn({ type: 'declare', count: 4 })).toThrow()
    f.turn({ type: 'declare', count: 2 })
    expect(() => f.turn({ type: 'drill', siteId: '2-01' })).toThrow()
    validatePreview(f.game, 'a', { plot: 1, siteId: '1-01' })
    expect(() => validatePreview(f.game, 'a', { plot: 2, siteId: '1-01' })).toThrow()
    expect(f.drill).not.toHaveBeenCalled()
    f.drill.mockReturnValue({ cost, outcome: result as keyof typeof drillPrice })
    const prior = f.game
    const { entries } = f.turn({ type: 'drill', siteId: '1-01' })
    expect(prior.strikes).toHaveLength(0)
    expect(f.game).toMatchObject({ turn: 1, active: 'a', remaining: 1, hold: { kind: 'drill' } })
    expect(entries.map((e) => e.amount)).toEqual([-cost, cost])
    f.ctx.at += 86400000
    for (const a of ['b', host, 'system']) expect(() => f.play(a, { type: 'continue' })).toThrow()
    expect(() => f.turn({ type: 'end' })).toThrow()
    f.ack()
    expect(() => f.turn({ type: 'drill', siteId: '1-01' })).toThrow()
    expect(() => f.turn({ type: 'end' })).toThrow()
    f.turn({ type: 'drill', siteId: '1-02' })
    f.ack()
    expect(f.game.phase).toBe('purchase')
    f.turn({ type: 'buy', plot: 3 })
    f.ack()
    expect(() => f.turn({ type: 'buy', plot: 4 })).toThrow()
    f.turn({ type: 'end' })
    expect(f.drill).toHaveBeenCalledTimes(2)
    expect(f.game).toMatchObject({ active: 'b', turn: 2, phase: 'draw' })
  },
)
it('negotiates a counteroffer and splits binding drills across holdings', () => {
  const f = table()
  f.setup()
  f.turn({ type: 'offer', buyer: 'a', seller: 'b', plot: 2, price: 500 })
  expect(() => f.turn({ type: 'accept' })).toThrow()
  f.play('b', { type: 'counter', price: 4000 })
  f.turn({ type: 'accept' })
  expect(f.game.seats.map((p) => p.cash)).toEqual([64000, 76000])
  f.ack()
  f.game.deck = [inventory[0], inventory[0]]
  f.turn({ type: 'draw' })
  f.ack()
  f.turn({ type: 'declare', count: 2 })
  for (const id of ['1-01', '2-01']) {
    f.turn({ type: 'drill', siteId: id })
    f.ack()
  }
  f.turn({ type: 'end' })
  f.turn({ type: 'draw' })
  f.ack()
  expect(f.game.hold?.kind).toBe('fee')
  expect(f.game.seats[1].cash).toBe(66000)
  f.ack()
  expect(f.game.phase).toBe('end')
})

function strike(g: Game, id: number, n: number) {
  for (const s of sites.filter((s) => s.plot === id).slice(0, n))
    g.strikes.push({ siteId: s.id, seatId: owner(g, id)!.id, outcome: 'deep', cost: 6000, at: 0 })
}
it('prices each source independently, debits before draw, idles and reactivates ownership changes', () => {
  const f = table()
  f.setup()
  f.game.seats[0].plots.push(6)
  strike(f.game, 1, 5)
  strike(f.game, 6, 4)
  strike(f.game, 2, 3)
  for (let i = 0; i < 2; i++) {
    f.turn({ type: 'pipe', from: 1, to: 2 })
    f.ack()
  }
  expect(() => f.turn({ type: 'pipe', from: 1, to: 2 })).toThrow()
  f.game.pipes.push({ from: 6, to: 2, id: 'third' })
  expect(routes(f.game).map((r) => r.amount)).toEqual([9000, 3000])
  expect(routes(f.game, { plot: 2, buyer: 'a' }).map((r) => r.amount)).toEqual([0, 0])
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game.seats[1].cash).toBe(63000)
  expect(() => f.turn({ type: 'draw' })).toThrow()
  f.ack()
  expect(f.game.seats[1].cash).toBe(60000)
  f.ack()
  expect(f.game.phase).toBe('draw')
  expect(f.game.netPipes).toEqual({ a: 12000, b: -12000 })
  f.turn({ type: 'offer', buyer: 'a', seller: 'b', plot: 2, price: 500 })
  f.play('a', { type: 'accept' })
  f.ack()
  expect(routes(f.game).every((r) => r.idle)).toBeTruthy()
  f.turn({ type: 'offer', buyer: 'b', seller: 'a', plot: 2, price: 500 })
  f.play('a', { type: 'accept' })
  f.ack()
  expect(routes(f.game).map((r) => r.amount)).toEqual([9000, 3000])
})
it('pays depletion to a company without wells, reshuffles only after all 32 cards', () => {
  const f = table()
  f.setup()
  f.game.deck[31] = { kind: 'depletion', rate: 500, max: 1, purchase: false }
  f.game.cursor = 31
  f.turn({ type: 'draw' })
  expect(f.game.seats[0].cash).toBe(68500)
  expect(f.game.cursor).toBe(32)
  f.ack()
  f.turn({ type: 'declare', count: 1 })
  f.turn({ type: 'drill', siteId: '1-01' })
  f.ack()
  f.turn({ type: 'end' })
  f.turn({ type: 'draw' })
  expect(f.game.cursor).toBe(1)
  expect(f.game.deck).toHaveLength(32)
})
it('counts fire damage before losses, respects boundary cases and never uncaps sites', () => {
  expect([0, 1, 5, 6, 10, 11, 20].map(fireLoss)).toEqual([0, 1, 1, 2, 2, 3, 3])
  const f = table()
  f.setup()
  strike(f.game, 1, 11)
  f.game.deck = [inventory[31]]
  f.turn({ type: 'draw' })
  f.ack()
  expect(() => f.turn({ type: 'fire', sites: ['1-01', '1-01', '1-02'] })).toThrow()
  f.turn({ type: 'fire', sites: ['1-01', '1-02', '1-03'] })
  f.ack()
  expect(wells(f.game, 1)).toBe(8)
  expect(openSites(f.game, 'a').map((s) => s.id)).toEqual(['1-12'])
  expect(f.game.phase).toBe('end')
  expect(plotOfSite('12-07')).toBe(12)
})
