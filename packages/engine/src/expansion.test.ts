import { expect, it, vi } from 'vitest'
import { regionalTint } from '@king/config'
import { boardFor, gamePlan, openSites, owner, presetConfig, routes, supply } from '@king/config'
import { playerColours, type Card, type EventId, type GameConfig } from '@king/protocol'
import { apply, host, openRoom, upgrade, validatePreview, type Context, type Game, type Move } from './index'

const royalty: Card = { kind: 'royalty', max: 2, rate: 1000, purchase: false }
const fire: Card = { kind: 'fire', max: 0, rate: 0, purchase: false }

function table(players = 2, options: Partial<GameConfig> = {}, shared = false) {
  const config = { ...presetConfig(options.preset ?? 'expanded'), ...options }
  const plan = gamePlan(config, players)
  const ids = playerColours.slice(0, players)
  const ctx: Context = {
    at: 10_000,
    connected: new Set(ids),
    random: () => 0,
    drill: vi.fn(() => ({ outcome: 'shallow' as const, cost: 2000 })),
  }
  let game = openRoom('EXPAND', false, config).game
  function play(who: string, action: Move) {
    const result = apply(game, who, action, ctx)
    game = result.game
    expect(result.entries.filter((e) => e.counterparty !== null).reduce((sum, e) => sum + e.amount, 0)).toBe(
      0,
    )
    if (game.phase !== 'lobby')
      expect(game.seats.reduce((total, s) => total + s.cash, game.bank)).toBe(plan.supply)
    return result.entries
  }
  for (const id of ids) {
    play(id, { type: 'join', name: id, colour: id })
    play(id, { type: 'ready', ready: true })
  }
  if (shared) game.passPlay = { seat: ids[0], locked: false }
  const start = () => play(ids[0], { type: 'start' })
  const act = (move: Move) => play(game.active!, move)
  const ack = () => act({ type: 'continue' })
  const accept = () => play(game.passPlay!.seat, { type: 'takeSeat' })
  const timeout = () => {
    ctx.at = game.idleDeadline!
    return play('system', { type: 'timeout' })
  }
  function setup(fields = ids.map((_, i) => i + 1)) {
    start()
    if (shared) accept()
    ack()
    for (const plot of fields) {
      if (game.passPlay?.locked) accept()
      act({ type: 'buy', plot })
      ack()
    }
  }
  function draw(card: Card) {
    game.deck = [card]
    game.cursor = 0
    return act({ type: 'draw' })
  }
  function drawEvent(id: EventId) {
    return draw(plan.cards.find((card) => card.event === id)!)
  }
  function emptyTurn() {
    draw(fire)
    ack()
    act({ type: 'end' })
  }
  function cutCash(id: string, remaining: number) {
    const player = game.seats.find((s) => s.id === id)!
    game.bank += player.cash - remaining
    player.cash = remaining
  }
  function addOil(plot: number, n: number) {
    const seatId = owner(game, plot)!.id
    game.strikes.push(
      ...openSites(game, seatId)
        .filter((s) => s.plot === plot)
        .slice(0, n)
        .map((s) => ({ siteId: s.id, seatId, outcome: 'deep' as const, at: ctx.at, cost: 6000 })),
    )
  }
  function bankrupt() {
    const p = game.seats.find((s) => s.id === game.active)!
    cutCash(p.id, 500)
    game.phase = 'debt'
    game.debt = { category: 'drill', to: 'bank', plot: p.plots[0], amount: 2000 }
    return act({ type: 'bankrupt' })
  }
  return {
    ctx,
    plan,
    play,
    start,
    setup,
    act,
    ack,
    accept,
    timeout,
    draw,
    drawEvent,
    emptyTurn,
    cutCash,
    addOil,
    bankrupt,
    reload() {
      game = upgrade(JSON.parse(JSON.stringify(game)) as Game)
    },
    get game() {
      return game
    },
  }
}

it.each(Array.from({ length: 11 }, (_, i) => i + 2))(
  'seats and restores %i human companies with real holdings and balanced opening entries',
  (n) => {
    const f = table(n, { victory: 'rounds', target: 1 })
    const entries = f.start()
    expect(f.game.bank).toBe(f.plan.reserve)
    expect(f.game.bank).toBe(n * (supply / 4 - 80000))
    expect(f.game.plotCount).toBe(Math.round((18 * n) / 4))
    expect(f.game.deck).toHaveLength(n * 8)
    expect(new Set(f.game.seats.map((s) => s.colour)).size).toBe(n)
    expect(entries.reduce((sum, e) => sum + e.amount, 0)).toBe(((n - 12) * supply) / 4)
    expect(f.game.activity?.flatMap((a) => a.payments) ?? []).toHaveLength(0)
    f.ack()
    const { plots } = boardFor(f.game)
    expect(() => f.act({ type: 'buy', plot: plots.length + 1 })).toThrow(/unknown/i)
    for (let i = 0; i < n; i++) {
      expect(f.game.active).toBe(playerColours[i])
      f.act({ type: 'buy', plot: plots.length - i })
      f.ack()
    }
    f.reload()
    expect(f.game.round).toBe(1)
    const actors = new Set<string>()
    for (let i = 0; i < n; i++) {
      actors.add(f.game.active!)
      f.emptyTurn()
    }
    expect(actors.size).toBe(n)
    expect(f.game.report).toMatchObject({ reason: 'rounds' })
    expect(f.game.report?.history.at(-1)?.players).toHaveLength(n)
    expect(Object.keys(f.game.report!.places!)).toHaveLength(n)
    expect(f.game.turn).toBe(n)
  },
)

it('applies the chosen map shape when the table starts', () => {
  // 'odd' forces the irregular basin/highlands terrain even below 12 seats.
  const odd = table(6, { mapShape: 'odd' })
  odd.start()
  expect(odd.game.plotCount).toBe(27)
  expect(odd.game.terrain).toBeDefined()
  expect(boardFor(odd.game).highlands).toBe(true)
  // 'rectangular' forces the default grid even at 12 seats.
  const flat = table(12, { mapShape: 'rectangular' })
  flat.start()
  expect(flat.game.plotCount).toBe(54)
  expect(flat.game.terrain).toBeUndefined()
  expect(boardFor(flat.game).highlands).toBeFalsy()
  // 'auto' keeps the previous behaviour: odd-shaped at 12, rectangular below.
  const auto12 = table(12, { mapShape: 'auto' })
  auto12.start()
  expect(auto12.game.terrain).toBeDefined()
  expect(boardFor(auto12.game).highlands).toBe(true)
  const auto6 = table(6, { mapShape: 'auto' })
  auto6.start()
  expect(auto6.game.terrain).toBeUndefined()
  expect(boardFor(auto6.game).highlands).toBeFalsy()
  // Classic never takes terrain, whatever the setting.
  const classic = table(4, { preset: 'classic', mapShape: 'odd' })
  classic.start()
  expect(classic.game.plotCount).toBe(18)
  expect(classic.game.terrain).toBeUndefined()
})

it('locks each roster to the configured seat limit, including Classic', () => {
  for (const config of [presetConfig('classic'), { ...presetConfig('expanded'), maxPlayers: 7 }]) {
    const f = table(config.maxPlayers, config)
    expect(() => f.play('other', { type: 'join', name: 'extra', colour: 'sky' })).toThrow(/full/)
    expect(() => f.play(host, { type: 'addBot', difficulty: 'easy' })).toThrow(/full/)
  }
  expect(() => openRoom('EXPAND', false, { ...presetConfig('classic'), maxPlayers: 12 })).toThrow()
  expect(() => openRoom('EXPAND', false, { ...presetConfig('expanded'), supply: 50000 })).toThrow(/fund/)
  for (const invalid of [{ maxPlayers: 13 }, { turnSeconds: -1 }, { auctionSeconds: 0 }])
    expect(() => openRoom('EXPAND', false, { ...presetConfig('expanded'), ...invalid })).toThrow()
})

it('keeps a custom finite supply and draws with replacement without changing the deck', () => {
  const f = table(3, { startingCash: 40000, supply: 600000, economy: 'custom', reshuffle: 'each' })
  f.setup()
  const before = f.game.deck
  const first = before[0]
  f.act({ type: 'draw' })
  expect(f.game.card).toEqual(first)
  expect(f.game.cursor).toBe(0)
  expect(f.game.deck).toEqual(before)
})

it('preserves the custom inventory over a reshuffle', () => {
  const f = table(5, { deck: 'custom', purchasePercent: 50 })
  f.setup()
  const cards = f.game.deck.slice()
  f.game.cursor = cards.length
  f.act({ type: 'draw' })
  expect(f.game.cursor).toBe(1)
  expect(f.game.deck).toHaveLength(cards.length)
  expect(f.game.deck.filter((c) => c.purchase)).toHaveLength(cards.length / 2)
  expect(f.game.deck.map((c) => JSON.stringify(c)).sort()).toEqual(cards.map((c) => JSON.stringify(c)).sort())
})

it('checks a new-region hole and pipeline crossing then pays the correct directed royalty', () => {
  const f = table(2, { properties: 54 })
  const edge = boardFor({ plotCount: 54 }).edges.find((e) => e.a > 18 && e.b > 18)!
  const from = Math.max(edge.a, edge.b)
  const to = Math.min(edge.a, edge.b)
  f.setup([from, to])
  const active = f.game.seats.find((s) => s.id === f.game.active)!
  const origin = active.plots[0]
  const destination = f.game.seats.find((s) => s !== active)!.plots[0]
  f.addOil(origin, 3)
  f.addOil(destination, 2)
  f.draw(royalty)
  f.ack()
  f.act({ type: 'declare', count: 1 })
  const site = openSites(f.game, active.id)[0]
  validatePreview(f.game, active.id, { siteId: site.id, plot: origin })
  f.act({ type: 'drill', siteId: site.id })
  expect(f.ctx.drill).toHaveBeenCalledWith(expect.objectContaining({ region: 1 }))
  f.ack()
  f.act({ type: 'pipe', from: origin, to: destination })
  expect(f.game.activity?.at(-1)).toMatchObject({ kind: 'pipe', plot: origin, relatedPlots: [destination] })
  f.ack()
  const payments = f.act({ type: 'end' })
  expect(f.game.activity?.at(-1)).toMatchObject({
    kind: 'payment',
    plot: destination,
    relatedPlots: [origin],
  })
  expect(payments).toMatchObject([
    { category: 'payment', amount: -2000 },
    { participant: active.id, amount: 2000 },
  ])
  f.ack()
  const recipient = f.game.active!
  f.act({ type: 'offer', buyer: recipient, seller: active.id, plot: origin, price: 500 })
  f.play(active.id, { type: 'accept' })
  f.ack()
  expect(routes(f.game)).toMatchObject([{ idle: true, amount: 0 }])
})

it('bids privately through 11 solvent companies, pays once, clears limits and retires the unsold second lot', () => {
  const f = table(12, { autoBid: true, auctionSeconds: 45 })
  f.setup()
  const before = f.game.seats.find((s) => s.id === f.game.active)!
  before.plots.push(54)
  const [plot] = before.plots
  f.addOil(plot, 3)
  f.bankrupt()
  const bid = (amount: number) => f.play(f.game.auction!.bidder!, { type: 'maxBid', amount })
  const buyer = f.game.auction!.bidder!
  const initial = f.game.seats.find((s) => s.id === buyer)!.cash
  expect(f.game.auction).toMatchObject({ bid: 0, leader: null, deadline: f.ctx.at + 45000 })
  expect(() => bid(800)).toThrow()
  expect(() => bid(1000000)).toThrow()
  bid(5000)
  expect(f.game.auction!.bid).toBe(500)
  expect(JSON.stringify(f.game.activity)).not.toContain('$5,000')
  f.reload()
  bid(2000)
  for (let i = 0; i < 9; i++) {
    const id = f.game.auction!.bidder!
    f.ctx.at += 1200
    f.play(id, { type: 'pass' })
    expect(() => f.play(id, { type: 'bid', amount: 1500 })).toThrow()
  }
  expect(f.game.hold?.kind).toBe('lot')
  expect(f.game.auction!.bid).toBe(2500)
  expect(f.game.maxBids).toBeUndefined()
  expect(owner(f.game, plot)).toMatchObject({ id: buyer, cash: initial - 2500 })
  expect(f.game.strikes).toHaveLength(3)
  f.ack()
  expect(f.game.auction).toMatchObject({ index: 1, bid: 0, passed: [], leader: null })
  for (let i = 0; i < 11; i++) {
    f.ctx.at = f.game.auction!.deadline
    f.play('system', { type: 'expire' })
  }
  expect(f.game.closed).toEqual([54])
  expect(f.game.hold?.kind).toBe('retire')
  f.ack()
  expect(f.game.round).toBe(1)
  expect(f.game.phase).toBe('draw')
})

it('keeps classic auctions manual even if a client requests a limit', () => {
  const f = table(3, { preset: 'classic' })
  f.setup()
  f.bankrupt()
  expect(() => f.play(f.game.auction!.bidder!, { type: 'maxBid', amount: 5000 })).toThrow(/disabled/)
})

it('allows a standing bid to win on expiry, never a late maximum or an extra bid', () => {
  const f = table(3, { autoBid: true, auctionSeconds: 5, turnSeconds: 30 })
  f.setup()
  f.bankrupt()
  expect(() => f.play('yellow', { type: 'bid', amount: 500 })).toThrow(/wait/i)
  f.play('blue', { type: 'maxBid', amount: 3000 })
  f.ctx.at += 3000
  f.play(host, { type: 'pause', paused: true })
  f.ctx.at += 120000
  f.reload()
  f.play(host, { type: 'pause', paused: false })
  expect(f.game.auction!.deadline).toBe(f.ctx.at + 2000)
  f.ctx.at = f.game.auction!.deadline
  expect(() => f.play('yellow', { type: 'maxBid', amount: 1000 })).toThrow(/closed/)
  expect(() => f.play(host, { type: 'pause', paused: true })).toThrow(/closed/)
  expect(f.play('system', { type: 'expire' })).toMatchObject([
    { category: 'auction', participant: 'blue', amount: -500 },
    { category: 'auction', participant: 'bank', amount: 500 },
  ])
  expect(() => f.play('system', { type: 'expire' })).toThrow()
  expect(f.timeout()).toEqual([])
  expect(f.game).toMatchObject({ turn: 2, active: 'blue', auction: null })
})

it.each([true, false])('resumes the opening after an inactivity bankruptcy, lot sold = %s', (sold) => {
  const f = table(3, { startingCash: 12000 })
  f.play(host, { type: 'options', drilling: 'hard', inactivity: true })
  f.start()
  f.ack()
  f.act({ type: 'buy', plot: 1 })
  f.timeout()
  expect(f.game).toMatchObject({ turn: 0, phase: 'auction' })
  f.play('blue', sold ? { type: 'bid', amount: 500 } : { type: 'pass' })
  f.play('yellow', { type: 'pass' })
  f.reload()
  f.ack()
  if (!sold) {
    expect(f.game).toMatchObject({ phase: 'land', active: 'blue' })
    f.act({ type: 'buy', plot: 2 })
    f.ack()
  }
  expect(f.game).toMatchObject({ phase: 'land', active: 'yellow' })
  f.act({ type: 'buy', plot: 3 })
  f.ack()
  expect(f.game).toMatchObject({ phase: 'draw', turn: 1, active: sold ? 'blue' : 'yellow' })
  expect(f.game.seats[0].eliminated).toBe(true)
})

it('charges no optional spend or inactivity fee on a timed expiry and never refreshes the budget for an action', () => {
  const f = table(2, { turnSeconds: 45 })
  f.start()
  expect(f.game.idleDeadline).toBeUndefined()
  f.ack()
  const deadline = f.game.idleDeadline
  expect(deadline).toBe(f.ctx.at + 45000)
  f.ctx.at += 10000
  f.act({ type: 'buy', plot: 1 })
  expect(f.game.idleDeadline).toBe(deadline)
  f.timeout()
  expect(f.timeout()).toEqual([])
  expect(f.game.seats.map((s) => s.plots)).toEqual([[1], []])
  f.draw(royalty)
  f.ack()
  f.act({ type: 'offer', seller: 'red', buyer: 'blue', plot: 1, price: 500 })
  f.ctx.at = f.game.idleDeadline!
  expect(() => f.play('blue', { type: 'accept' })).toThrow(/expired/)
  expect(f.timeout()).toEqual([])
  expect(f.game.offer).toBeNull()
  expect(owner(f.game, 1)!.id).toBe('red')
  expect(f.game.strikes).toHaveLength(0)
})

it('ends a zero-reserve game with shared first place if every opening choice expires', () => {
  const f = table(2, { maxPlayers: 2, economy: 'custom', supply: 160000, turnSeconds: 10 })
  f.start()
  f.ack()
  expect(f.timeout()).toEqual([])
  expect(f.timeout()).toEqual([])
  expect(f.game.report).toMatchObject({
    reason: 'bank',
    winners: ['red', 'blue'],
    places: { red: 1, blue: 1 },
  })
  expect(f.game.deck).toHaveLength(16)
  expect(f.game.seats.every((s) => !s.unpaid && s.cash === 80000)).toBe(true)
})

it.each(['reveal', 'owed', 'paid'])(
  'applies the no-sites bill exactly once on a hard deadline at %s',
  (stage) => {
    const f = table(2, { turnSeconds: 10 })
    f.setup()
    f.addOil(1, 12)
    f.draw({ ...royalty, purchase: true })
    if (stage !== 'reveal') f.ack()
    if (stage === 'paid') f.act({ type: 'payFine' })
    f.timeout()
    expect(f.game.seats[0]).toMatchObject({ cash: 70000, plots: [1] })
    expect(f.game).toMatchObject({ turn: 2, active: 'blue', debt: null })
  },
)

it('freezes match and turn clocks only on explicit pause and finishes a timed game after equal turns', () => {
  const f = table(3, { victory: 'minutes', target: 1, turnSeconds: 60 })
  f.setup()
  const stop = f.ctx.at + 60000
  expect(f.game.endsAt).toBe(stop)
  f.play(host, { type: 'pause', paused: true })
  f.ctx.at += 30000
  f.reload()
  f.play(host, { type: 'pause', paused: false })
  expect(f.game.endsAt).toBe(stop + 30000)
  expect(f.game.idleDeadline).toBe(stop + 30000)
  f.timeout()
  expect(f.game.report).toBeNull()
  f.emptyTurn()
  expect(f.game.report).toBeNull()
  f.emptyTurn()
  expect(f.game.turn).toBe(3)
  expect(f.game.report?.reason).toBe('minutes')
})

it.each(['minutes', 'rounds'] as const)(
  'finishes a %s limit after the last bankruptcy lot, before the next pipeline charges',
  (victory) => {
    const f = table(3, { victory, target: 1 })
    f.setup()
    f.emptyTurn()
    f.emptyTurn()
    f.game.seats[2].plots.push(4)
    f.addOil(1, 1)
    f.addOil(2, 4)
    f.game.pipes.push({ from: 2, to: 1, id: 'p1' })
    f.bankrupt()
    f.play('red', { type: 'bid', amount: 500 })
    f.play('blue', { type: 'pass' })
    f.ctx.at += 60000
    f.ack()
    f.reload()
    expect(f.game.auction?.index).toBe(1)
    f.play('red', { type: 'pass' })
    f.play('blue', { type: 'pass' })
    expect(f.game.report).toBeNull()
    expect(f.ack()).toEqual([])
    expect(f.game).toMatchObject({
      turn: 3,
      round: 1,
      report: { reason: victory },
      closed: [4],
      auction: null,
    })
    expect(f.game.netPipes).toEqual({})
    expect(f.game.seats[0].plots).toEqual([1, 3])
  },
)

it('scores a completed auction target before starting the next player’s payment queue', () => {
  const f = table(3, { victory: 'production', target: 5 })
  f.setup()
  f.addOil(1, 4)
  f.addOil(2, 1)
  f.addOil(3, 1)
  f.game.pipes.push({ from: 1, to: 2, id: 'p1' })
  f.bankrupt()
  f.play('blue', { type: 'pass' })
  f.play('yellow', { type: 'bid', amount: 500 })
  expect(f.game.report).toBeNull()
  expect(f.ack()).toEqual([])
  expect(f.game).toMatchObject({ turn: 1, report: { reason: 'production', winners: ['yellow'] } })
  expect(f.game.netPipes).toEqual({})
})

it('scores a committed discovery on timeout before any new turn or optional spending', () => {
  const f = table(2, { victory: 'production', target: 5, turnSeconds: 60 })
  f.setup()
  f.addOil(1, 4)
  f.addOil(2, 1)
  f.game.pipes.push({ from: 1, to: 2, id: 'p1' })
  f.draw({ ...royalty, purchase: true })
  f.ack()
  f.act({ type: 'declare', count: 2 })
  f.act({ type: 'drill', siteId: '1-05' })
  expect(f.timeout().map((entry) => entry.amount)).toEqual([-2000, 2000])
  expect(f.game).toMatchObject({
    turn: 1,
    remaining: 0,
    report: { reason: 'production', winners: ['red'] },
  })
  expect(f.ctx.drill).toHaveBeenCalledTimes(1)
})

it('follows developing property through an emergency sale and waits for the bill before scoring', () => {
  const f = table(2, { victory: 'production', target: 1 })
  f.setup()
  f.cutCash('red', 500)
  f.draw(royalty)
  f.ack()
  f.act({ type: 'declare', count: 1 })
  f.act({ type: 'drill', siteId: '1-01' })
  f.ack()
  f.act({ type: 'offer', buyer: 'blue', seller: 'red', plot: 1, price: 1500 })
  f.play('blue', { type: 'accept' })
  f.ack()
  expect(f.game.report).toBeNull()
  f.act({ type: 'pay' })
  expect(f.game.report).toMatchObject({ reason: 'production', winners: ['blue'] })
})

it('allows a private handoff before a turn but keeps the active clock running during negotiations', () => {
  const f = table(2, { turnSeconds: 30 }, true)
  f.setup()
  expect(f.game.passPlay!.locked).toBe(true)
  expect(f.game.idleDeadline).toBeUndefined()
  f.ctx.at += 120000
  f.accept()
  const deadline = f.game.idleDeadline
  expect(deadline).toBe(f.ctx.at + 30000)
  f.act({ type: 'offer', buyer: 'blue', seller: 'red', plot: 1, price: 500 })
  expect(f.game.passPlay!.locked).toBe(true)
  expect(f.game.idleDeadline).toBe(deadline)
  f.timeout()
  expect(f.game.offer).toBeNull()
  expect(f.game.active).toBe('blue')
})

it('scores the first net worth target after the award is acknowledged', () => {
  const f = table(2, { victory: 'worth', target: 80500 })
  f.setup()
  f.draw({ kind: 'depletion', max: 1, purchase: false, rate: 500 })
  expect(f.game.report).toBeNull()
  f.ack()
  expect(f.game.report).toMatchObject({ reason: 'worth', winners: ['red'] })
})

it('awards production victory to a less wealthy driller and sets the same ranking in history', () => {
  const f = table(2, { victory: 'production', target: 1 })
  f.ctx.drill = () => ({ outcome: 'deep', cost: 6000 })
  f.setup()
  f.draw(royalty)
  f.ack()
  f.act({ type: 'declare', count: 1 })
  f.act({ type: 'drill', siteId: '1-01' })
  expect(f.game.report).toBeNull()
  f.ack()
  expect(f.game.report).toMatchObject({ reason: 'production', winners: ['red'], places: { red: 1, blue: 2 } })
})

it('preserves the last-solvent rule', () => {
  const f = table(2, { victory: 'solvent' })
  f.setup()
  f.bankrupt()
  expect(f.game.report).toMatchObject({ reason: 'solvent', winners: ['blue'] })
})

function experiment(id: EventId) {
  const c = presetConfig('tycoon')
  c.surveys = true
  c.market = true
  c.expansion = true
  c.events[id]!.enabled = true
  const f = table(2, c)
  f.setup()
  return f
}

it.each(['grant', 'rebate', 'failure', 'inspection'] as const)(
  'balances a %s event and skips normal drilling and purchase',
  (id) => {
    const f = experiment(id)
    if (id === 'inspection') f.game.pipes.push({ from: 1, to: 2, id: 'p1' })
    const value = f.game.config!.events[id]!.value
    const entries = f.drawEvent(id)
    expect(entries.map((s) => s.amount)).toEqual([-value, value])
    expect(entries[0].participant).toBe(['grant', 'rebate'].includes(id) ? 'bank' : 'red')
    f.ack()
    expect(f.game.phase).toBe(id === 'inspection' ? 'end' : 'draw')
    expect(f.game.turn).toBe(1)
  },
)

it('caps subsidy payments at available funds and records the unpaid award only once', () => {
  const f = experiment('grant')
  f.cutCash('blue', f.game.seats[1].cash + f.game.bank - 400)
  const entries = f.drawEvent('grant')
  expect(entries.map((s) => s.amount)).toEqual([-400, 400])
  expect(f.game.bank).toBe(0)
  expect(f.game.seats[0].unpaid).toBe(1600)
  f.ack()
  expect(f.game.report!.reason).toBe('bank')
})

it('offers legal sales to settle an unaffordable event repair', () => {
  const f = experiment('failure')
  f.cutCash('red', 1000)
  f.drawEvent('failure')
  f.ack()
  expect(f.game.debt?.category).toBe('event')
  f.act({ type: 'offer', buyer: 'blue', seller: 'red', plot: 1, price: 1000 })
  f.play('blue', { type: 'accept' })
  f.ack()
  f.act({ type: 'pay' })
  expect(f.game.phase).toBe('draw')
  expect(f.game.seats[0].cash).toBe(0)
})

it('applies technology only to the next drill', () => {
  const f = experiment('technology')
  f.drawEvent('technology')
  f.ack()
  expect(f.game.phase).toBe('draw')
  f.draw(royalty)
  f.ack()
  f.act({ type: 'declare', count: 2 })
  for (const siteId of ['1-01', '1-02']) {
    f.act({ type: 'drill', siteId })
    f.ack()
  }
  expect(f.game.strikes.map((s) => s.cost)).toEqual([1000, 2000])
})

it('refreshes duplicate events and confines combined market effects to eligible production', () => {
  const c = presetConfig('tycoon')
  c.properties = 36
  c.market = true
  c.expansion = true
  for (const id of ['boom', 'shortage'] as const) c.events[id]!.enabled = true
  const f = table(2, c)
  f.setup([19, 2])
  f.game.seats[1].plots.push(20)
  f.addOil(2, 1)
  f.addOil(20, 1)
  f.drawEvent('boom')
  f.ack()
  f.emptyTurn()
  f.drawEvent('boom')
  f.ack()
  expect(f.game.modifiers).toEqual([{ id: 'boom', value: 20, through: 3 }])
  f.drawEvent('shortage')
  f.ack()
  expect(f.draw(royalty)[1].amount).toBe(1200 + 1450)
  expect(f.game.productionBook?.rows).toMatchObject([
    { plot: 2, amount: 1450, seatId: 'blue' },
    { plot: 20, amount: 1200, seatId: 'blue' },
  ])
})

it('chains shared events after Continue without restarting the clock or advancing play', () => {
  const f = table(4, { preset: 'tycoon', turnSeconds: 60 })
  f.setup()
  const { turn, round, active, idleDeadline } = f.game
  const shared = ['boom', 'crash', 'shortage', 'moratorium']
  f.game.deck = [...shared.map((id) => f.plan.cards.find((c) => c.event === id)!), fire]
  f.game.cursor = 0
  for (const id of shared) {
    f.act({ type: 'draw' })
    expect(f.game.card?.event).toBe(id)
    expect(() => f.act({ type: 'draw' })).toThrow()
    expect(() => f.play('blue', { type: 'continue' })).toThrow()
    f.ctx.at += 1000
    f.reload()
    f.ack()
    expect(f.game).toMatchObject({ active, turn, round, idleDeadline, phase: 'draw', card: null })
    expect(() => f.act({ type: 'end' })).toThrow()
  }
  f.act({ type: 'draw' })
  f.ack()
  expect(f.game.phase).toBe('end')
})

it.each([
  ['boom', 1200],
  ['crash', 800],
  ['shortage', 1250],
] as const)('limits %s to the next circuit of production awards', (id, expected) => {
  const f = experiment(id)
  f.drawEvent(id)
  f.ack()
  f.emptyTurn()
  f.addOil(2, 1)
  const entries = f.draw(royalty)
  expect(entries[1].amount).toBe(expected)
  f.ack()
  f.act({ type: 'declare', count: 1 })
  f.act({ type: 'drill', siteId: '2-02' })
  f.ack()
  f.act({ type: 'end' })
  expect(f.game.modifiers).toEqual([])
})

it('waives the no-sites fee only when unused sites are under a regional moratorium', () => {
  const f = experiment('moratorium')
  f.drawEvent('moratorium')
  f.ack()
  expect(f.game.phase).toBe('draw')
  expect(openSites(f.game, 'blue')).toEqual([])
  f.draw(royalty)
  f.ack()
  expect(f.game.phase).toBe('end')
  expect(f.game.debt).toBeNull()
  expect(() => f.act({ type: 'drill', siteId: '2-01' })).toThrow()
})

it('stores only one imprecise private survey per owned field and blocks ineligible targets before sampling', () => {
  const f = experiment('discovery')
  expect(f.drawEvent('discovery')).toEqual([])
  expect(f.game.hold?.freeSurvey).toBe(true)
  expect(f.game.privateSurveys).toBeUndefined()
  expect(() => f.play('blue', { type: 'freeSurvey', plot: 2 })).toThrow()
  expect(() => f.act({ type: 'freeSurvey', plot: 2 })).toThrow()
  expect(f.act({ type: 'freeSurvey', plot: 1 })).toEqual([])
  expect(() => f.act({ type: 'freeSurvey', plot: 3 })).toThrow()
  expect(f.game.privateSurveys?.red[0].discoveryAt).toBe(f.game.hold?.at)
  f.ack()
  expect(f.game.privateSurveys?.red).toMatchObject([{ plot: 1 }])
  expect(f.game.privateSurveys?.blue).toBeUndefined()
  expect(JSON.stringify(f.game.activity)).not.toContain('signal')
  expect(JSON.stringify(f.game.history)).not.toContain('signal')
  expect(() => f.act({ type: 'survey', plot: 1 })).toThrow()
  expect(() => f.act({ type: 'survey', plot: 2 })).toThrow()
  expect(f.game.phase).toBe('draw')
  expect(f.act({ type: 'survey', plot: 3 }).map((e) => e.amount)).toEqual([-2500, 2500])
  expect(() => f.act({ type: 'survey', plot: 3 })).toThrow()
  f.emptyTurn()
  const entries = f.act({ type: 'survey', plot: 2 })
  expect(entries.map((e) => e.amount)).toEqual([-2500, 2500])
  expect(f.game.strikes).toHaveLength(0)
  f.reload()
  expect(f.game.privateSurveys?.blue[0].message).toMatch(/could still be dry|still possible/)
  expect(f.game.privateSurveys?.blue[0].price).toBe(2500)
})

it('rejects a disabled survey or a corrupt event before changing money or sampling hidden wells', () => {
  const f = table()
  f.setup()
  expect(() => f.act({ type: 'survey', plot: 1 })).toThrow(/unavailable/)
  expect(() => f.draw({ ...fire, kind: 'event', event: 'grant', value: 2000 })).toThrow(/unavailable/)
  expect(f.ctx.drill).not.toHaveBeenCalled()
})

it('rejects a survey before sampling when the company lacks funds or has fewer than four sockets', () => {
  const f = experiment('discovery')
  f.cutCash('red', 2499)
  expect(() => f.act({ type: 'survey', plot: 1 })).toThrow(/cash/)
  f.cutCash('red', 2500)
  f.addOil(1, 9)
  expect(() => f.act({ type: 'survey', plot: 1 })).toThrow(/four/)
  expect(f.ctx.drill).not.toHaveBeenCalled()
  expect(f.game.privateSurveys).toBeUndefined()
  expect(f.game.seats[0].cash).toBe(2500)
})

const allLand = {
  type: 'offer',
  portfolio: true,
  buyer: 'blue',
  seller: 'red',
  plot: 1,
  price: 10000,
} as const
it('settles a restored whole portfolio once and recalculates idle lines', () => {
  const f = table(2, { preset: 'sandbox', portfolios: true })
  f.setup()
  f.game.seats[0].plots.push(3)
  f.addOil(1, 4)
  f.addOil(2, 1)
  f.game.pipes.push({ id: 'pipeline', from: 1, to: 2 })
  const before = f.game.seats.map((s) => s.cash)
  f.act(allLand)
  expect(f.game.offer?.plots).toEqual([1, 3])
  f.reload()
  expect(() => f.play('blue', { type: 'accept' })).toThrow()
  expect(() => f.play('blue', { type: 'counter', price: 9000 })).toThrow()
  f.play('blue', { type: 'counter', portfolio: true, price: 9000 })
  expect(f.game.activity?.some((row) => row.relatedPlots)).toBe(false)
  const postings = f.act({ type: 'acceptPortfolio' })
  expect(f.game.activity?.at(-1)).toMatchObject({ kind: 'sale', plot: 1, relatedPlots: [3] })
  expect(postings.map((p) => p.amount)).toEqual([-9000, 9000])
  expect(f.game.seats.map((s) => s.cash)).toEqual([before[0] + 9000, before[1] - 9000])
  expect(f.game.seats.map((s) => s.plots)).toEqual([[], [2, 1, 3]])
  expect(routes(f.game)[0]).toMatchObject({ idle: true, amount: 0 })
  expect(f.game.strikes).toHaveLength(5)
  expect(f.game.pipes).toHaveLength(1)
  expect(f.game.offer).toBeNull()
  expect(() => f.act({ type: 'acceptPortfolio' })).toThrow()
})
it('rejects disabled, unfunded, stale and drill-blocking portfolio deals', () => {
  const normal = table()
  normal.setup()
  normal.game.seats[0].plots.push(3)
  expect(() => normal.act(allLand)).toThrow(/disabled/)
  const f = table(2, { preset: 'sandbox', portfolios: true })
  f.setup()
  expect(() => f.act(allLand)).toThrow()
  f.game.seats[0].plots.push(3)
  f.game.remaining = 1
  expect(() => f.act(allLand)).toThrow(/drills/)
  f.game.remaining = 0
  f.cutCash('blue', 500)
  f.act(allLand)
  expect(() => f.play('blue', { type: 'acceptPortfolio' })).toThrow()
  expect(f.game.seats[0].plots).toEqual([1, 3])
  f.game.seats[0].plots.push(4)
  expect(() => f.play('blue', { type: 'acceptPortfolio' })).toThrow(/changed/)
})

function industry(players = 2) {
  const f = table(players, { preset: 'sandbox', properties: 18, agreements: true, refineries: true })
  f.setup()
  f.game.pipes.push({ from: 1, to: 2, id: 'A' })
  f.addOil(1, 4)
  f.addOil(2, 2)
  return f
}
const propose = { type: 'proposeRate', from: 1, to: 2, price: 3500 } as const
it('negotiates privately, restores, discounts future invoices and expires the deal on sale', () => {
  const f = industry(3)
  f.act(propose)
  expect(() => f.play('yellow', { type: 'acceptRate' })).toThrow()
  expect(() => f.play('blue', { type: 'accept' })).toThrow()
  f.play('blue', { type: 'counterRate', price: 2000 })
  f.reload()
  const fees = f.act({ type: 'acceptRate' })
  expect(fees.map((e) => e.amount)).toEqual([-2000, 2000])
  f.ack()
  expect(routes(f.game)[0]).toMatchObject({ contracted: true, rate: 500, amount: 1000 })
  expect(() => f.act(propose)).toThrow()
  f.game.phase = 'end'
  expect(f.act({ type: 'end' })[0]).toMatchObject({ category: 'payment', amount: -1000 })
  f.ack()
  f.act({ type: 'offer', seller: 'blue', buyer: f.game.seats[2].id, plot: 2, price: 500 })
  f.play(f.game.seats[2].id, { type: 'accept' })
  expect(f.game.contracts).toEqual([])
  expect(routes(f.game)[0].rate).toBe(1000)
})
it('refines each connected well once, even on overlapping hubs, and follows the land', () => {
  const f = industry()
  expect(() => f.act({ type: 'refine', plot: 2 })).toThrow()
  const cost = f.act({ type: 'refine', plot: 1 })
  expect(cost[0]).toMatchObject({ amount: -15000, category: 'refinery' })
  f.ack()
  expect(() => f.act({ type: 'refine', plot: 1 })).toThrow()
  f.reload()
  f.game.plants!.push(2)
  expect(f.draw(royalty)[1].amount).toBe(6000)
  expect(f.game.productionBook?.rows).toMatchObject([{ plot: 1, seatId: 'red', amount: 6000 }])
  f.ack()
  f.act({ type: 'offer', buyer: 'red', seller: 'blue', plot: 2, price: 500 })
  f.play('blue', { type: 'accept' })
  expect(f.game.plants).toEqual([1, 2])
  expect(routes(f.game)[0].idle).toBe(true)
})
it('protects cash and expires contracts on line expansion and bankruptcy', () => {
  const f = industry(3)
  f.act(propose)
  f.cutCash('blue', 500)
  expect(() => f.play('blue', { type: 'acceptRate' })).toThrow()
  f.play('blue', { type: 'cancelOffer' })
  f.act({ ...propose, price: 500 })
  f.play('blue', { type: 'acceptRate' })
  f.ack()
  f.bankrupt()
  expect(f.game.contracts).toEqual([])
  const g = industry()
  g.act(propose)
  g.play('blue', { type: 'acceptRate' })
  g.ack()
  g.addOil(1, 1)
  g.act({ type: 'pipe', from: 1, to: 2 })
  expect(g.game.contracts).toEqual([])
  expect(routes(g.game)[0].rate).toBe(3000)
})
it('rejects experimental actions by default and protects region boundaries', () => {
  const f = table()
  f.setup()
  expect(() => f.act(propose)).toThrow()
  expect(() => f.act({ type: 'refine', plot: 1 })).toThrow()
  const g = table(2, { preset: 'tycoon', properties: 36, refineries: true })
  g.setup([1, 19])
  g.game.pipes.push({ id: 'external', from: 1, to: 19 })
  expect(() => g.act({ type: 'refine', plot: 1 })).toThrow()
})

const teams = {
  preset: 'sandbox',
  teamSize: 2,
  teamGifts: true,
  planning: true,
  planSeconds: 20,
  turnSeconds: 30,
} as const
it('restores a paused planning window and settles only after its deadline, once each round', () => {
  const f = table(4, teams)
  f.setup()
  expect(f.game.planUntil).toBe(f.ctx.at + 20000)
  expect(f.game.idleDeadline).toBeUndefined()
  expect(() => f.act({ type: 'draw' })).toThrow(/planning/)
  expect(() => f.play('system', { type: 'timeout' })).toThrow(/planning/)
  f.play(host, { type: 'pause', paused: true })
  f.ctx.at += 5000
  f.reload()
  f.play(host, { type: 'pause', paused: false })
  expect(f.game.planUntil).toBe(f.ctx.at + 20000)
  f.ctx.at = f.game.planUntil!
  const balances = f.game.seats.map((s) => s.cash)
  f.play('system', { type: 'timeout' })
  expect(f.game.seats.map((s) => s.cash)).toEqual(balances)
  expect(f.game.idleDeadline).toBe(f.ctx.at + 30000)
  expect(() => f.play('system', { type: 'timeout' })).toThrow()
  for (let i = 0; i < 4; i++) {
    expect(f.game.planUntil).toBeUndefined()
    f.emptyTurn()
  }
  expect(f.game.planUntil).toBe(f.ctx.at + 20000)
})
it('limits transfers to a single funded payment to a teammate on the active turn', () => {
  const f = table(4, { ...teams, planSeconds: undefined })
  f.setup()
  const [a, b, c] = f.game.seats
  const gift = { type: 'gift', recipient: c.id, amount: 500 } as const
  expect(() => f.play(b.id, gift)).toThrow()
  expect(() => f.act({ ...gift, recipient: b.id })).toThrow()
  expect(() => f.act({ ...gift, amount: 1000000 })).toThrow()
  expect(() => f.act({ ...gift, amount: 250 })).toThrow()
  f.act(gift)
  expect(f.game.seats[0].cash).toBe(a.cash - 500)
  expect(f.game.seats[2].cash).toBe(c.cash + 500)
  f.ack()
  expect(() => f.act(gift)).toThrow()
})
it('scores the oil target collectively and skips shared planning on one device', () => {
  const f = table(4, { ...teams, victory: 'production', target: 2 }, true)
  f.setup()
  expect(f.game.planUntil).toBeUndefined()
  if (f.game.passPlay?.locked) f.accept()
  f.addOil(1, 1)
  f.addOil(3, 1)
  f.draw(royalty)
  if (f.game.hold) f.ack()
  expect(f.game.report?.winners).toEqual([f.game.seats[0].id, f.game.seats[2].id])
})

it('skips blocked drilling for each company, preserves the land option and reopens after a circuit', () => {
  const f = experiment('moratorium')
  f.drawEvent('moratorium')
  f.ack()
  const balances = f.game.seats.map((s) => s.cash)
  for (const player of ['red', 'blue']) {
    expect(f.game.active).toBe(player)
    f.draw({ ...royalty, purchase: true })
    f.ack()
    expect(f.game.phase).toBe('purchase')
    expect(f.game.waivedTurn).toBe(f.game.turn)
    expect(f.game.seats.map((s) => s.cash)).toEqual(balances)
    expect(() => f.act({ type: 'payFine' })).toThrow()
    f.act({ type: 'end' })
  }
  expect(openSites(f.game, 'red').length).toBeGreaterThan(0)
  expect(openSites(f.game, 'blue').length).toBeGreaterThan(0)
})

it('keeps drilling mandatory outside the affected region and rejects a blocked selection', () => {
  const f = table(2, { preset: 'tycoon', properties: 36 })
  f.setup()
  f.game.seats[0].plots.push(19)
  f.drawEvent('moratorium')
  f.ack()
  f.draw(royalty)
  f.ack()
  expect(openSites(f.game, 'red').every((s) => s.plot === 19)).toBe(true)
  f.act({ type: 'declare', count: 1 })
  expect(() => f.act({ type: 'drill', siteId: '1-01' })).toThrow(/suspended/)
  f.act({ type: 'drill', siteId: '19-01' })
  expect(f.game.strikes).toHaveLength(1)
})

it('waives the fine at a timed reveal but retains it for a genuinely exhausted company', () => {
  const f = table(2, { preset: 'tycoon', turnSeconds: 30 })
  f.setup()
  f.drawEvent('moratorium')
  f.ack()
  const cash = f.game.seats[0].cash
  f.draw(royalty)
  f.timeout()
  expect(f.game.seats[0].cash).toBe(cash)
  expect(f.game.active).toBe('blue')
  f.game.seats[1].plots = []
  f.draw(royalty)
  f.ack()
  expect(f.game.phase).toBe('fine')
  const before = f.game.seats[1].cash
  f.act({ type: 'payFine' })
  expect(f.game.seats[1].cash).toBe(before - 10000)
})

it.each(['shortage', 'moratorium'] as const)('clears %s shading after the last turn in a circuit', (id) => {
  const f = experiment(id)
  f.drawEvent(id)
  f.ack()
  expect(regionalTint(f.game, 1)).toBeTruthy()
  f.emptyTurn()
  expect(regionalTint(f.game, 1)).toBeTruthy()
  f.emptyTurn()
  expect(regionalTint(f.game, 1)).toBeUndefined()
})

it('shows one turn per company in each round and expires a circuit on turn nine', () => {
  const f = table(8, { preset: 'tycoon' })
  f.setup()
  f.drawEvent('boom')
  f.ack()
  for (let turn = 1; turn <= 8; turn++) {
    expect(f.game).toMatchObject({ turn, round: 1, turnInRound: turn, roundSize: 8 })
    expect(f.game.modifiers?.[0]).toMatchObject({ id: 'boom', through: 8 })
    f.emptyTurn()
    f.reload()
  }
  expect(f.game).toMatchObject({ turn: 9, round: 2, turnInRound: 1, roundSize: 8, modifiers: [] })
})

it('lets only another player suspend a turn budget and combines pause reasons once across reload', () => {
  const f = table(3, { turnSeconds: 30 })
  f.setup()
  const active = f.game.active!
  const seller = f.game.seats.find((s) => s.id === active)!
  const buyer = f.game.seats.find((s) => s.id !== active)!.id
  const pause = { type: 'pauseTimer', paused: true } as const
  expect(() => f.act(pause)).toThrow()
  expect(() => f.play(host, pause)).toThrow()
  expect(() => f.play('unseated', pause)).toThrow()
  f.ctx.at += 20000
  f.play(buyer, pause)
  const boundary = f.ctx.at
  expect(f.game).toMatchObject({ timerPausedBy: buyer, idlePausedAt: boundary, paused: false })
  f.game.phase = 'debt'
  f.game.debt = { category: 'drill', to: 'bank', plot: seller.plots[0], amount: 6000 }
  f.cutCash(active, 500)
  f.ctx.at += 40000
  f.act({ type: 'offer', seller: active, buyer, plot: seller.plots[0], price: 8000 })
  f.play(host, { type: 'pause', paused: true })
  f.ctx.at += 15000
  f.reload()
  f.play(host, { type: 'pause', paused: false })
  f.play(buyer, { type: 'pauseTimer', paused: false })
  expect(f.game).toMatchObject({ salePending: true, idlePausedAt: boundary })
  expect(() => f.play('system', { type: 'timeout' })).toThrow()
  f.play(buyer, { type: 'accept' })
  expect(f.game.idleDeadline).toBe(f.ctx.at + 10000)
  expect(f.game.idlePausedAt).toBeUndefined()
  expect(f.game.salePending).toBeUndefined()
})

it('reports wall time and each regular turn across a full pause and a restart', () => {
  const f = table(2, { victory: 'rounds', target: 2 })
  f.setup()
  const a = f.game.active!
  f.ctx.at += 2100
  f.play(host, { type: 'pause', paused: true })
  f.ctx.at += 3000
  f.reload()
  f.play(host, { type: 'pause', paused: false })
  f.emptyTurn()
  const b = f.game.active!
  f.ctx.at += 1900
  f.emptyTurn()
  f.ctx.at += 4000
  f.emptyTurn()
  f.ctx.at += 5000
  f.emptyTurn()
  expect(f.game.report?.timing).toEqual({ gameMs: 16000, turnMs: { [a]: 6100, [b]: 6900 } })
})

it('holds off-turn maximums privately until the correct seat without moving the bid clock', () => {
  const f = table(4, { autoBid: true })
  f.setup()
  f.bankrupt()
  const before = structuredClone(f.game.auction)
  expect(f.play('yellow', { type: 'maxBid', amount: 3000 })).toEqual([])
  expect(f.game.auction).toEqual(before)
  f.reload()
  f.play('blue', { type: 'bid', amount: 500 })
  expect(f.game.auction).toMatchObject({ bidder: 'white', leader: 'yellow', bid: 1000 })
  f.play('yellow', { type: 'maxBid', amount: 2000 })
  f.play('white', { type: 'pass' })
  expect(() => f.play('white', { type: 'maxBid', amount: 2500 })).toThrow()
  f.play('blue', { type: 'bid', amount: 1500 })
  expect(f.game.auction).toMatchObject({ bidder: 'blue', leader: 'yellow', bid: 2000 })
})

it('does not enter purchase when every plot is owned or retired', () => {
  const f = table()
  f.setup()
  f.game.closed = boardFor(f.game)
    .plots.slice(2)
    .map((p) => p.id)
  f.draw({ ...royalty, purchase: true })
  f.ack()
  f.act({ type: 'declare', count: 1 })
  f.act({ type: 'drill', siteId: '1-01' })
  f.ack()
  expect(f.game.phase).toBe('end')
  expect(() => f.act({ type: 'buy', plot: 3 })).toThrow()
})

it('keeps credit optional and prices combined principal without manufacturing net worth', () => {
  const off = table()
  off.setup()
  expect(() => off.act({ type: 'borrow', amount: 1000 })).toThrow(/disabled/)
  const f = table(3, { finance: true })
  f.setup()
  const initial = f.game.bank
  const worth = () => {
    const s = f.game.history.at(-1)!.players[0]
    return s.assets + s.cash
  }
  const start = worth()
  expect(() => f.act({ type: 'borrow', amount: 101 })).toThrow()
  expect(() => f.act({ type: 'borrow', amount: initial + 500 })).toThrow()
  expect(() => f.play('blue', { type: 'borrow', amount: 500 })).toThrow()
  f.act({ type: 'borrow', amount: 10000 })
  f.act({ type: 'borrow', amount: 5000 })
  expect(f.game.bank).toBe(initial - 15000)
  expect(worth()).toBe(start)
  f.reload()
  for (let i = 0; i < 3; i++) f.emptyTurn()
  expect(f.game.hold?.message).toContain('$1,650')
  f.ack()
  f.act({ type: 'repay', lender: 'bank', amount: 5000 })
  expect(f.game.loans?.[0].principal).toBe(10000)
  for (let i = 0; i < 3; i++) f.emptyTurn()
  expect(f.game.hold?.message).toContain('$1,000')
  f.ack()
  f.act({ type: 'repay', lender: 'bank', amount: 10000 })
  expect(f.game.bank).toBe(initial + 2650)
  expect(f.game.loans).toEqual([])
})

it('requires consent and available cash for private loans and honours gifts during debt', () => {
  const f = table(3, { finance: true })
  f.setup()
  const initial = f.game.seats[1].cash
  const request = { type: 'transfer', loan: true, amount: 3000, recipient: 'blue' } as const
  expect(f.act(request)).toEqual([])
  const accept = { type: 'loanReply', lender: 'red', accept: true } as const
  expect(() => f.play('yellow', accept)).toThrow()
  f.emptyTurn()
  f.cutCash('red', 500)
  expect(() => f.act(accept)).toThrow()
  f.cutCash('red', 3000)
  f.act(accept)
  expect(f.game.seats[1].cash).toBe(initial + 3000)
  expect(() => f.act(accept)).toThrow()
  f.act({ type: 'repay', lender: 'red', amount: 3000 })
  expect(f.game.loans).toEqual([])
  f.cutCash('blue', 0)
  f.game.phase = 'debt'
  f.game.debt = { to: 'bank', amount: 3000, plot: null, category: 'interest' }
  f.play('red', { ...request, loan: false })
  f.act({ type: 'pay' })
  f.ack()
  expect(f.game.phase).toBe('draw')
  expect(f.game.debt).toBeNull()
})

function recovery() {
  const f = table(3, { finance: true })
  f.setup()
  f.bankrupt()
  expect(f.game.seats[0]).toMatchObject({ cash: 15000, eliminated: true })
  f.play('blue', { type: 'pass' })
  f.play('yellow', { type: 'pass' })
  f.ack()
  return f
}

it('persists one recovery roll per round and restores the seat without stealing another turn', () => {
  const f = recovery()
  const request = { type: 'borrow', amount: 10000 } as const
  f.ctx.random = () => 9
  f.play('red', request)
  expect(f.game.recoveryRolls?.red.roll).toBe(10)
  expect(f.game.seats[0].eliminated).toBe(true)
  f.reload()
  expect(() => f.play('red', request)).toThrow(/roll/)
  f.emptyTurn()
  f.emptyTurn()
  f.ctx.random = () => 10
  f.play('red', request)
  expect(f.game.recoveryRolls?.red.roll).toBe(11)
  expect(f.game.seats[0]).toMatchObject({ cash: 25000, eliminated: false })
  expect(f.game.active).toBe('blue')
  f.emptyTurn()
  f.emptyTurn()
  expect(f.game.active).toBe('red')
  expect(f.game.hold?.message).toContain('interest')
})

it('recovers with a bailout or a single legal vacant purchase', () => {
  const f = recovery()
  f.act({ type: 'transfer', recipient: 'red', amount: 500, loan: false })
  expect(f.game.seats[0]).toMatchObject({ cash: 15500, eliminated: false })
  const g = recovery()
  expect(() => g.play('red', { type: 'buyBack', plot: 1 })).toThrow()
  g.play('red', { type: 'buyBack', plot: 4 })
  expect(g.game.seats[0]).toMatchObject({ plots: [4], eliminated: false })
  expect(() => g.play('red', { type: 'buyBack', plot: 5 })).toThrow()
})

it('skips previously surveyed holdings and redraws without spending when none qualify', () => {
  const f = experiment('discovery')
  f.game.closed = boardFor(f.game)
    .plots.filter((p) => p.id > 3)
    .map((p) => p.id)
  f.act({ type: 'survey', plot: 1 })
  const cash = f.game.seats[0].cash
  f.drawEvent('discovery')
  expect(() => f.act({ type: 'freeSurvey', plot: 1 })).toThrow()
  expect(() => f.act({ type: 'freeSurvey', plot: 4 })).toThrow()
  f.reload()
  expect(f.act({ type: 'freeSurvey', plot: 3 })).toEqual([])
  expect(owner(f.game, 3)).toBeUndefined()
  expect(f.game.privateSurveys?.red.map((s) => s.plot)).toEqual([1, 3])
  f.ack()
  f.ctx.at += 1
  f.drawEvent('discovery')
  expect(f.game.hold?.message).toContain('No eligible plot')
  expect(f.game.privateSurveys?.red).toHaveLength(2)
  expect(f.game.privateSurveys?.red.some((s) => s.discoveryAt === f.game.hold?.at)).toBe(false)
  f.ack()
  expect(f.game.phase).toBe('draw')
  expect(f.game.seats[0].cash).toBe(cash)
  expect(f.game.strikes).toEqual([])
})

it.each([2, 12])('retains a full circuit or five previous turns for %i seats through a reload', (n) => {
  const f = table(n)
  f.setup()
  const first = f.game.active
  const windowSize = Math.max(5, n)
  for (let i = 0; i < windowSize; i++) f.emptyTurn()
  f.reload()
  const markers = () => f.game.activity!.filter((row) => row.beginsTurn)
  expect(markers().map((row) => row.turn)).toEqual(Array.from({ length: windowSize + 1 }, (_, i) => i + 1))
  expect(markers()[0].seatId).toBe(first)
  expect(markers().at(-1)?.seatId).toBe(f.game.active)
  if (n === 12) expect(f.game.active).toBe(first)
  f.emptyTurn()
  expect(f.game.activity![0].turn).toBe(2)
  expect(markers()).toHaveLength(windowSize + 1)
})

it('allows a timed solo save to suspend and restore the active turn budget', () => {
  const f = table(2, { turnSeconds: 45 })
  f.game.solo = true
  f.game.seats[1].bot = 'easy'
  f.start()
  f.ack()
  const due = f.game.idleDeadline!
  f.act({ type: 'pause', paused: true })
  const left = due - f.ctx.at
  f.ctx.at += 10 * 86400000
  f.act({ type: 'pause', paused: false })
  expect(f.game.idleDeadline).toBe(f.ctx.at + left)
})
