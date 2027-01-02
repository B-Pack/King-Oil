import { expect, it, vi } from 'vitest'
import {
  presetConfig,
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
  const timeout = () => {
    ctx.at = game.idleDeadline! - 100
    return play('system', { type: 'timeout' })
  }
  const expire = () => {
    ctx.at = game.auction!.deadline - 100
    return play('system', { type: 'expire' })
  }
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
    timeout,
    expire,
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
    expect(entries).toEqual([])
    expect(f.game.seats[0].cash).toBe(prior.seats[0].cash)
    expect(() => f.play('system', { type: 'settleDrill' })).toThrow()
    f.ctx.at = f.game.drillDueAt!
    const settlement = f.play('system', { type: 'settleDrill' })
    expect(settlement.entries.map((e) => e.amount)).toEqual([-cost, cost])
    expect(f.game.hold?.kind).toBe('drill')
    expect(() => f.play('system', { type: 'settleDrill' })).toThrow()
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
  expect(f.game).toMatchObject({ phase: 'fine', hold: null })
  expect(f.game.seats[1].cash).toBe(76000)
  expect(() => f.turn({ type: 'end' })).toThrow()
  expect(() => f.play('a', { type: 'payFine' })).toThrow()
  f.turn({ type: 'payFine' })
  expect(f.game.hold?.kind).toBe('fee')
  expect(f.game.seats[1].cash).toBe(66000)
  expect(() => f.turn({ type: 'payFine' })).toThrow()
  f.ack()
  expect(f.game.phase).toBe('end')
  expect(() => f.turn({ type: 'payFine' })).toThrow()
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
  expect(f.game.seats[1].cash).toBe(60000)
  expect(f.game.pipelineBills?.map((bill) => bill.amount)).toEqual([9000, 3000])
  const payments = f.game.activity!.flatMap((row) => row.payments)
  expect(payments.filter((p) => p.category === 'payment')).toEqual([
    {
      from: 'b',
      to: 'a',
      category: 'payment',
      amount: 9000,
      fromPlot: 1,
      plot: 2,
      count: 2,
      rate: 3000,
      wells: 3,
    },
    {
      from: 'b',
      to: 'a',
      category: 'payment',
      amount: 3000,
      fromPlot: 6,
      plot: 2,
      count: 1,
      rate: 1000,
      wells: 3,
    },
  ])
  expect(payments.filter((p) => p.category !== 'payment').some((p) => 'plot' in p || 'fromPlot' in p)).toBe(
    false,
  )
  expect(() => f.turn({ type: 'draw' })).toThrow()
  f.ack()
  expect(f.game.pipelineBills).toBeUndefined()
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
  expect(f.game.activity?.at(-1)).toMatchObject({ kind: 'fire', relatedPlots: [1] })
  f.ack()
  expect(wells(f.game, 1)).toBe(8)
  expect(openSites(f.game, 'a').map((s) => s.id)).toEqual(['1-12'])
  expect(f.game.phase).toBe('end')
  expect(plotOfSite('12-07')).toBe(12)
})

const timed = { type: 'options', inactivity: true, drilling: 'medium' } as const
function setCash(g: Game, id: string, cash: number) {
  const p = g.seats.find((s) => s.id === id)!
  g.bank += p.cash - cash
  p.cash = cash
}
function insolvent(g: Game) {
  setCash(g, g.active!, 500)
  g.phase = 'debt'
  g.debt = { amount: 6000, to: 'bank', category: 'drill', plot: 1 }
}

it('lets the debtor raise a fine by selling, confirms payment and keeps the property permission', () => {
  const f = table()
  f.setup()
  setCash(f.game, 'a', 0)
  strike(f.game, 1, 12)
  f.game.deck = [{ kind: 'royalty', rate: 500, max: 1, purchase: true }]
  f.turn({ type: 'draw' })
  expect(f.ack().entries).toEqual([])
  expect(f.game.phase).toBe('fine')
  f.turn({ type: 'payFine' })
  expect(f.game).toMatchObject({ phase: 'debt', debt: { category: 'fee', amount: 10000 } })
  f.turn({ type: 'offer', seller: 'a', buyer: 'b', plot: 1, price: 4000 })
  f.play('b', { type: 'accept' })
  f.ack()
  const paid = f.turn({ type: 'pay' })
  expect(paid.entries).toMatchObject([{ amount: -10000, category: 'fee' }, { amount: 10000 }])
  expect(f.game.hold?.kind).toBe('fee')
  f.ack()
  expect(f.game.phase).toBe('purchase')
})

it('requires the host to opt in before start and at least two humans when play begins', () => {
  const mixed = table(1)
  mixed.ctx.newSeatId = () => 'b'
  mixed.play(host, timed)
  mixed.play(host, { type: 'addBot', difficulty: 'easy' })
  mixed.play(host, { type: 'start' })
  expect(mixed.game).toMatchObject({ drilling: 'medium', inactivity: false })
  expect(mixed.game.idleDeadline).toBeUndefined()
  mixed.ctx.at += 600000
  expect(() => mixed.play('system', { type: 'timeout' })).toThrow()
  expect(() => mixed.play('a', { type: 'pause', paused: true })).toThrow()
  expect(mixed.game.hold?.kind).toBe('drawOrder')
  const f = table(1)
  expect(() => f.play('a', timed)).toThrow()
  f.play(host, timed)
  expect(f.game.idleDeadline).toBeUndefined()
  f.play('b', { type: 'join', name: 'B', colour: 'blue' })
  f.play('b', { type: 'ready', ready: true })
  f.play('a', { type: 'start' })
  expect(f.game).toMatchObject({ inactivity: true, idleDeadline: f.ctx.at + 300000 })
  f.ack()
  expect(() => f.play(host, { ...timed, inactivity: false })).toThrow()
})

it('forfeits the opening choice without buying for absent players, even if all time out', () => {
  const f = table(3)
  f.play(host, timed)
  f.play(host, { type: 'start' })
  for (const name of names.slice(0, 3)) {
    expect(f.game.active).toBe(name)
    f.timeout()
  }
  expect(f.game).toMatchObject({ active: 'a', phase: 'draw', turn: 1 })
  expect(f.game.seats.every((s) => !s.plots.length && s.cash === 70000)).toBe(true)
  const g = table()
  g.play(host, timed)
  g.play(host, { type: 'start' })
  g.ack()
  g.timeout()
  g.turn({ type: 'buy', plot: 2 })
  g.timeout()
  expect(g.game).toMatchObject({ active: 'b', phase: 'draw', turn: 1 })
  expect(g.game.seats[1]).toMatchObject({ plots: [2], cash: 62000 })
})

it('freezes the remaining interval on pause and lets only the server forfeit at the deadline', () => {
  const f = table()
  f.play(host, timed)
  f.setup()
  const due = f.game.idleDeadline!
  f.ctx.at += 290000
  f.play('b', { type: 'pause', paused: true })
  const pausedAt = f.ctx.at
  expect(f.game.idlePausedAt).toBe(pausedAt)
  f.ctx.at += 900000
  expect(() => f.play('system', { type: 'timeout' })).toThrow()
  f.play('a', { type: 'pause', paused: false })
  expect(f.game.idleDeadline).toBe(due + f.ctx.at - pausedAt)
  expect(f.game.idlePausedAt).toBeUndefined()
  expect(() => f.play('system', { type: 'timeout' })).toThrow()
  f.turn({ type: 'draw' })
  expect(f.game.idleDeadline).toBe(f.ctx.at + 300000)
  f.ctx.at = f.game.idleDeadline! - 100
  expect(() => f.ack()).toThrow(/expired/)
  expect(() => f.play(host, { type: 'timeout' })).toThrow()
  expect(() => f.play('b', { type: 'pause', paused: true })).toThrow()
  const { entries } = f.play('system', { type: 'timeout' })
  expect(entries).toMatchObject([
    { turn: 1, participant: 'a', category: 'inactivity', amount: -10000 },
    { turn: 1, participant: 'bank', amount: 10000 },
  ])
  expect(f.game).toMatchObject({
    active: 'b',
    turn: 2,
    hold: null,
    phase: 'draw',
    idleDeadline: f.ctx.at + 300000,
  })
  expect(() => f.play('system', { type: 'timeout' })).toThrow()
})

it('gives humans the first exclusive 15 seconds each round and resets all bidding for the next plot', () => {
  const f = table(4)
  f.game.seats[1].bot = 'easy'
  f.setup()
  f.game.seats[0].plots.push(5)
  insolvent(f.game)
  f.turn({ type: 'bankrupt' })
  expect(f.game.auction).toMatchObject({ bidder: 'c', bankrupt: 'a', deadline: f.ctx.at + 15000 })
  for (const id of ['a', 'b', 'd', host]) {
    expect(() => f.play(id, { type: 'bid', amount: 500 })).toThrow()
    expect(() => f.play(id, { type: 'pass' })).toThrow()
  }
  expect(() => f.play('system', { type: 'expire' })).toThrow()
  expect(() => f.play('c', { type: 'bid', amount: 1000 })).toThrow()
  const order = ['c', 'd', 'b', 'c', 'd', 'b']
  for (const [i, id] of order.entries()) {
    expect(f.game.auction?.bidder).toBe(id)
    f.ctx.at = f.game.auction!.deadline - 101
    f.play(id, { type: 'bid', amount: (i + 1) * 500 })
    expect(f.game.auction).toMatchObject({ leader: id, deadline: f.ctx.at + 15000 })
    expect(() => f.play(id, { type: 'pass' })).toThrow()
  }
  f.expire()
  expect(f.game.auction).toMatchObject({ bidder: 'd', passed: ['c'], deadline: f.ctx.at + 15000 })
  expect(() => f.play('c', { type: 'bid', amount: 3500 })).toThrow()
  const { entries } = f.play('d', { type: 'pass' })
  expect(entries).toMatchObject([{ participant: 'b', amount: -3000 }, { amount: 3000 }])
  expect(f.game).toMatchObject({ active: 'b', hold: { kind: 'lot', plot: 1 } })
  expect(() => f.play('system', { type: 'expire' })).toThrow()
  f.ack()
  expect(f.game.auction).toMatchObject({
    index: 1,
    bidder: 'c',
    bankrupt: 'a',
    passed: [],
    bid: 0,
    leader: null,
  })
  f.play('c', { type: 'pass' })
  f.expire()
  expect(f.game.auction?.bidder).toBe('b')
  f.expire()
  expect(f.game).toMatchObject({ closed: [5], active: 'b', hold: { kind: 'retire' } })
  f.ack()
  expect(f.game).toMatchObject({ auction: null, active: 'b', phase: 'draw' })
})

it('wraps bidding clockwise past eliminated seats and freezes only the current bidding window', () => {
  const f = table(4)
  f.play(host, timed)
  f.setup([2, 1, 3, 4])
  f.game.seats[2].eliminated = true
  insolvent(f.game)
  f.turn({ type: 'bankrupt' })
  expect(f.game.auction).toMatchObject({ bankrupt: 'b', bidder: 'd' })
  expect(f.game.idleDeadline).toBeUndefined()
  const deadline = f.game.auction!.deadline
  f.play('d', { type: 'pause', paused: true })
  const at = f.ctx.at
  f.ctx.at += 50000
  expect(() => f.play('system', { type: 'expire' })).toThrow()
  f.play('a', { type: 'pause', paused: false })
  expect(f.game.auction!.deadline).toBe(deadline + f.ctx.at - at)
  f.expire()
  expect(f.game.auction?.bidder).toBe('a')
  f.play('a', { type: 'bid', amount: 500 })
  expect(f.game.hold?.kind).toBe('lot')
  expect(f.game.idleDeadline).toBe(f.ctx.at + 300000)
  expect(f.timeout().entries).toEqual([])
  expect(f.game).toMatchObject({ auction: null, active: 'd', turn: 2 })
})

it('honors a previously saved shared deadline through settlement', () => {
  const f = table(3)
  f.setup()
  insolvent(f.game)
  f.turn({ type: 'bankrupt' })
  delete f.game.auction!.bidder
  delete f.game.auction!.bankrupt
  const deadline = f.game.auction!.deadline
  f.ctx.at = deadline - 2000
  f.play('c', { type: 'bid', amount: 500 })
  expect(f.game.auction?.deadline).toBe(deadline + 5000)
  f.expire()
  expect(f.game).toMatchObject({ active: 'c', hold: { kind: 'lot' } })
})

it('settles every outstanding invoice before the penalty and separates incoming postings by turn', () => {
  const f = table()
  f.play(host, timed)
  f.setup()
  f.game.seats[0].plots.push(3, 5, 6)
  for (const from of [1, 3, 6]) {
    strike(f.game, from, 4)
    f.game.pipes.push({ id: String(from), from, to: 2 })
  }
  strike(f.game, 2, 4)
  strike(f.game, 5, 1)
  f.game.pipes.push({ id: 'other', from: 2, to: 5 })
  f.game.phase = 'end'
  const settled = f.turn({ type: 'end' })
  expect(f.game.hold?.kind).toBe('payment')
  expect(f.game.queue).toHaveLength(0)
  expect(f.game.pipelineBills?.map((b) => b.fromPlot)).toEqual([1, 3, 6])
  expect(settled.entries.filter((e) => e.amount < 0).map((e) => e.amount)).toEqual([-4000, -4000, -4000])
  const { entries } = f.timeout()
  expect(entries.filter((e) => e.amount < 0)).toMatchObject([
    { turn: 2, participant: 'b', amount: -10000, category: 'inactivity' },
    { participant: 'a', amount: -1000, fromPlot: 2 },
  ])
  expect(entries.at(-1)?.turn).toBeUndefined()
  expect(f.game).toMatchObject({
    turn: 3,
    active: 'a',
    hold: { kind: 'payment' },
    netPipes: { a: 11000, b: -11000 },
  })
  expect(f.game.activity?.slice(-2)).toMatchObject([
    { turn: 2, seatId: 'b', payments: [{ amount: 10000 }] },
    { turn: 3, seatId: 'a', payments: [{ amount: 1000 }] },
  ])
})

it('protects a pending debt sale until withdrawal before allowing a timeout', () => {
  const f = table(3)
  f.play(host, timed)
  f.setup()
  insolvent(f.game)
  f.turn({ type: 'offer', seller: 'a', buyer: 'b', plot: 1, price: 10000 })
  const due = f.game.idleDeadline
  f.play('b', { type: 'counter', price: 9000 })
  expect(f.game.idleDeadline).toBe(due)
  const frozen = f.game.idlePausedAt!
  expect(f.game.salePending).toBe(true)
  expect(() => f.timeout()).toThrow()
  f.turn({ type: 'cancelOffer' })
  expect(f.game.idleDeadline).toBe(due! + f.ctx.at - frozen)
  expect(f.game.salePending).toBeUndefined()
  const { entries } = f.timeout()
  expect(entries).toMatchObject([{ participant: 'a', amount: -500, category: 'bankruptcy' }, { amount: 500 }])
  expect(f.game).toMatchObject({
    offer: null,
    debt: null,
    phase: 'auction',
    auction: { bidder: 'b', bankrupt: 'a', lots: [1] },
  })
  expect(f.game.idleDeadline).toBeUndefined()
})

it('honors a completed sale, pays existing debt and bankrupts on a short penalty', () => {
  const f = table()
  f.play(host, timed)
  f.setup()
  insolvent(f.game)
  f.turn({ type: 'offer', seller: 'a', buyer: 'b', plot: 1, price: 10000 })
  f.play('b', { type: 'accept' })
  const { entries } = f.timeout()
  expect(entries.filter((e) => e.amount < 0)).toMatchObject([
    { category: 'drill', amount: -6000 },
    { category: 'bankruptcy', amount: -4500 },
  ])
  expect(f.game).toMatchObject({
    phase: 'finished',
    report: { winners: ['b'], places: { b: 1, a: 2 } },
    hold: null,
    debt: null,
  })
  expect(f.game.idleDeadline).toBeUndefined()
})

it.each(['card', 'fine', 'paid'])('charges the no-sites fine exactly once on a %s timeout', (stage) => {
  const f = table()
  f.play(host, timed)
  f.setup()
  f.game.deck = [inventory[0]]
  f.game.seats[0].plots = []
  f.turn({ type: 'draw' })
  if (stage !== 'card') f.ack()
  if (stage === 'paid') f.turn({ type: 'payFine' })
  f.timeout()
  expect(f.game.seats[0].cash).toBe(48000)
  expect(f.game).toMatchObject({ active: 'b', phase: 'draw', hold: null, turn: 2 })
})

it('applies exactly the required fire and line losses at timeout, including after manual caps', () => {
  for (const stage of ['card', 'fire', 'capped', 'removePipes']) {
    const f = table()
    f.play(host, timed)
    f.setup()
    strike(f.game, 1, 5)
    f.game.pipes = ['old', 'new'].map((id) => ({ id, from: 1, to: 2 }))
    f.game.deck = [inventory[31]]
    f.turn({ type: 'draw' })
    if (stage !== 'card') f.ack()
    const manual = stage === 'capped' || stage === 'removePipes'
    if (manual) f.turn({ type: 'fire', sites: ['1-05'] })
    if (stage === 'removePipes') f.ack()
    f.timeout()
    expect(f.game.strikes.filter((s) => s.capped).map((s) => s.siteId)).toEqual([manual ? '1-05' : '1-01'])
    expect(f.game.pipes.map((p) => p.id)).toEqual(['old'])
    expect(f.game).toMatchObject({ active: 'b', hold: null, card: null })
  }
})

it('never drills for an absent human or repeats a committed reveal', () => {
  const f = table()
  f.play(host, timed)
  f.setup()
  f.game.deck = [inventory[0]]
  f.turn({ type: 'draw' })
  f.ack()
  f.turn({ type: 'declare', count: 2 })
  f.turn({ type: 'drill', siteId: '1-01' })
  f.timeout()
  expect(f.drill).toHaveBeenCalledTimes(1)
  expect(f.game.strikes).toHaveLength(1)
  expect(f.game.seats[0].cash).toBe(52000)
  expect(f.game).toMatchObject({ remaining: 0, active: 'b', hold: null })
})

it('commits a previously triggered bank ending on timeout without refilling the bank', () => {
  const f = table()
  f.play(host, timed)
  f.setup()
  strike(f.game, 1, 2)
  f.game.deck = [inventory[0]]
  f.game.seats[1].cash += f.game.bank - 500
  f.game.bank = 500
  f.turn({ type: 'draw' })
  expect(f.timeout().entries).toEqual([])
  expect(f.game).toMatchObject({ bank: 0, phase: 'finished', report: { reason: 'bank' }, hold: null })
})

it('lets a host or seated human skip successive computer turns and stops for an offer or human turn', () => {
  const f = table(4)
  f.game.seats[1].bot = 'hard'
  f.game.seats[2].bot = 'medium'
  f.play(host, timed)
  f.setup()
  const skip = { type: 'skipBots' } as const
  expect(() => f.play(host, skip)).toThrow()
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game.idleDeadline).toBeUndefined()
  expect(() => f.play('b', skip)).toThrow()
  expect(() => f.play('stranger', skip)).toThrow()
  f.play('a', { type: 'pause', paused: true })
  expect(() => f.play('d', skip)).toThrow()
  f.play('d', { type: 'pause', paused: false })
  f.game.config = { ...presetConfig('expanded'), properties: 18, computerOffers: true }
  const proposal = { type: 'offer', buyer: 'b', seller: 'a', plot: 1, price: 10000 } as const
  f.turn(proposal)
  expect(f.game.skipping).toBeFalsy()
  expect(() => f.play('a', skip)).toThrow()
  f.play('a', { type: 'cancelOffer' })
  f.play('d', skip)
  expect(() => f.turn(proposal)).toThrow()
  expect(f.game.skipping).toBe(true)
  f.play(host, skip)
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game).toMatchObject({ active: 'c', skipping: true })
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game.skipping).toBeFalsy()
  expect(f.game).toMatchObject({ active: 'd', idleDeadline: f.ctx.at + 300000 })
})

it('keeps the current reveal in a mid-turn skip, with stable bounds until it leaves retained history', () => {
  const f = table()
  f.game.seats[0].bot = 'medium'
  f.setup()
  f.game.deck = [{ kind: 'depletion', max: 1, rate: 500, purchase: false }]
  f.turn({ type: 'draw' })
  const first = f.game.activity!.find((row) => row.turn === 1)!
  const cardRevision = f.game.revision
  f.play('b', { type: 'skipBots' })
  expect(f.game.lastSkip?.from).toBe(first.revision)
  expect(f.game.lastSkip!.from).toBeLessThanOrEqual(cardRevision)
  f.play(host, { type: 'skipBots' })
  f.ack()
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  const bounds = f.game.lastSkip
  expect(bounds).toEqual({ from: first.revision, through: f.game.revision, firstTurn: 1, stoppedTurn: 2 })
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game.lastSkip).toEqual(bounds)
  for (let i = 0; i < 4; i++) {
    f.game.phase = 'end'
    f.turn({ type: 'end' })
  }
  expect(f.game.lastSkip).toBeUndefined()
})

it.each([2, 3])('stops skipping immediately at bankruptcy with %i seats', (n) => {
  const f = table(n)
  f.game.seats[0].bot = 'medium'
  f.setup()
  f.play('b', { type: 'skipBots' })
  insolvent(f.game)
  f.turn({ type: 'bankrupt' })
  expect(f.game.phase).toBe(n === 2 ? 'finished' : 'auction')
  expect(f.game.skipping).toBeFalsy()
  expect(() => f.play('b', { type: 'skipBots' })).toThrow()
})

it('stops a statement at the first shortfall and preserves every frozen invoice through a sale', () => {
  const f = table()
  f.setup()
  f.game.seats[0].plots.push(3, 6)
  for (const from of [1, 3, 6]) {
    strike(f.game, from, 4)
    f.game.pipes.push({ id: String(from), from, to: 2 })
  }
  strike(f.game, 2, 4)
  f.game.bank += f.game.seats[1].cash - 5000
  f.game.seats[1].cash = 5000
  f.game.phase = 'end'
  f.turn({ type: 'end' })
  expect(f.game.pipelineBills).toHaveLength(3)
  expect(f.game.seats[1].cash).toBe(1000)
  expect(f.game.debt?.fromPlot).toBe(3)
  expect(f.game.queue[0].fromPlot).toBe(6)
  f.turn({ type: 'offer', seller: 'b', buyer: 'a', price: 10000, plot: 2 })
  f.play('a', { type: 'accept' })
  f.ack()
  expect(routes(f.game).every((r) => r.idle)).toBe(true)
  const paid = f.turn({ type: 'pay' })
  expect(paid.entries.filter((e) => e.amount < 0).map((e) => e.fromPlot)).toEqual([3, 6])
  expect(f.game.seats[1].cash).toBe(3000)
  expect(f.game.hold?.message).toContain('$12,000')
  f.ack()
  expect(f.game.pipelineBills).toBeUndefined()
  expect(f.game.phase).toBe('draw')
})

it('lets only the first human skip another human on an untimed table, without buying or charging a fine', () => {
  const f = table(3, () => 1)
  const skip = { type: 'skipTurn', seatId: 'b' } as const
  expect(() => f.play('a', skip)).toThrow()
  f.play(host, { type: 'start' })
  expect(f.game.active).toBe('b')
  for (const actor of [host, 'b', 'c', 'viewer', 'system']) expect(() => f.play(actor, skip)).toThrow()
  expect(() => f.play('a', { ...skip, seatId: 'c' })).toThrow()
  f.play(host, { type: 'pause', paused: true })
  expect(() => f.play('a', skip)).toThrow()
  f.play(host, { type: 'pause', paused: false })
  const result = f.play('a', skip)
  expect(result.entries).toEqual([])
  expect(f.game.active).toBe('c')
  expect(f.game.seats[1].plots).toEqual([])
  expect(f.game.events.join(' ')).toContain('a (admin) skipped b')
  expect(() => f.play('a', skip)).toThrow()
  f.play('a', { type: 'skipTurn', seatId: 'c' })
  expect(() => f.play('a', { type: 'skipTurn', seatId: 'a' })).toThrow()
})

it('protects timed play, planning, other modes, bot turns and live bidding from manual forfeiture', () => {
  const f = table(3)
  f.setup([2, 1, 3])
  const skip = { type: 'skipTurn', seatId: 'b' } as const
  const blocked = () => expect(() => f.play('a', skip)).toThrow()
  expect(f.game.active).toBe('b')
  f.game.inactivity = true
  blocked()
  f.game.inactivity = false
  f.game.config = { ...presetConfig('tycoon'), turnSeconds: 45 }
  blocked()
  delete f.game.config
  f.game.planUntil = 100000
  blocked()
  delete f.game.planUntil
  f.game.solo = true
  blocked()
  delete f.game.solo
  f.game.passPlay = { seat: 'a', locked: false }
  blocked()
  delete f.game.passPlay
  f.game.seats[1].bot = 'easy'
  blocked()
  delete f.game.seats[1].bot
  insolvent(f.game)
  f.play('a', skip)
  expect(f.game.auction?.bankrupt).toBe('b')
  blocked()
})

it('settles just the committed drill when the admin skips a player during a reveal', () => {
  const f = table()
  f.setup([2, 1])
  f.game.deck = [inventory[0]]
  f.turn({ type: 'draw' })
  f.ack()
  f.turn({ type: 'declare', count: 2 })
  f.turn({ type: 'drill', siteId: '1-01' })
  const { entries } = f.play('a', { type: 'skipTurn', seatId: 'b' })
  expect(entries.filter((r) => r.amount < 0)).toMatchObject([
    { participant: 'b', turn: 1, amount: -6000, category: 'drill' },
  ])
  expect(f.drill).toHaveBeenCalledTimes(1)
  expect(f.game).toMatchObject({ active: 'a', turn: 2, hold: null, remaining: 0 })
  expect(f.game.drillDueAt).toBeUndefined()
  expect(f.game.activity?.at(-2)).toMatchObject({ seatId: 'b', kind: 'skipTurn', turn: 1 })
})

it('resolves outstanding fire losses on a skip without mutating the previous state', () => {
  const f = table()
  f.setup([2, 1])
  strike(f.game, 1, 5)
  f.game.deck = [inventory[31]]
  f.turn({ type: 'draw' })
  const prior = f.game
  f.play('a', { type: 'skipTurn', seatId: 'b' })
  expect(f.game.strikes.filter((s) => s.capped)).toHaveLength(1)
  expect(prior.strikes.some((s) => s.capped)).toBe(false)
})
