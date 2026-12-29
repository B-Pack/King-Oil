import { expect, it } from 'vitest'
import { drillPrice, presetConfig, sites, supply } from '@king/config'
import type { Difficulty, Phase, Snapshot } from '@king/protocol'
import { apply, chooseBotAction, host, openRoom, type Context, type Game, type Move } from './index'

// Never pass the authoritative game to a strategy, including in playthroughs.
function view(game: Game, id: string): Snapshot {
  return {
    code: game.code,
    config: game.config,
    plotCount: game.plotCount,
    modifiers: game.modifiers,
    revision: game.revision,
    publicCash: false,
    paused: game.paused,
    turn: game.turn,
    active: game.active,
    phase: game.phase,
    hold: game.hold,
    card: game.card,
    remaining: game.remaining,
    bank: game.bank,
    debt: game.debt,
    auction: game.auction,
    closed: game.closed,
    strikes: game.strikes,
    pipes: game.pipes,
    seats: game.seats.map((s) => ({ ...s, connected: true, cash: s.id === id ? s.cash : null })),
    report: null,
    offer: null,
    events: [],
    ledger: [],
  }
}
function table(phase: Phase) {
  const room = view(openRoom('SAMPLE', false).game, 'bot')
  const common = { connected: true, ready: true, eliminated: false, unpaid: 0 }
  room.seats = [
    { ...common, id: 'bot', bot: 'hard', name: 'Roy', colour: 'blue', cash: 68000, plots: [1] },
    { ...common, id: 'human', name: 'Clara', colour: 'red', cash: null, plots: [2] },
  ]
  room.active = 'bot'
  room.phase = phase
  return room
}

function produce(room: Snapshot, plot: number, count: number) {
  const seatId = room.seats.find((s) => s.plots.includes(plot))!.id
  for (const { id } of sites.filter((s) => s.plot === plot).slice(0, count))
    room.strikes.push({ siteId: id, seatId, outcome: 'medium', cost: drillPrice.medium, at: 0 })
}
const first = () => 0
const choose = (room: Snapshot) => chooseBotAction(room, 'bot', first)

it('only releases its own holds and never acts as a human, spectator or eliminated player', () => {
  const room = table('draw')
  expect(choose(room)).toEqual({ type: 'draw' })
  room.hold = { kind: 'card', at: 1, message: 'Royalties' }
  expect(choose(room)).toEqual({ type: 'continue' })
  for (const phase of ['lobby', 'finished'] as const) expect(choose({ ...room, phase })).toBeNull()
  expect(choose({ ...room, paused: true })).toBeNull()
  const other = { ...room, active: 'human' }
  expect(choose(other)).toBeNull()
  expect(chooseBotAction(other, 'human', first)).toBeNull()
  expect(chooseBotAction(other, 'host', first)).toBeNull()
  room.seats[0].cash = null
  expect(choose(room)).toBeNull()
  room.seats[0].cash = 6500
  room.seats[0].eliminated = true
  expect(choose(room)).toBeNull()
})

it('distinguishes a random opening, the most sites, and a high unique price', () => {
  const room = table('land')
  room.seats[0].plots = []
  room.seats[1].plots = [1]
  room.closed = [3]
  for (const [difficulty, plot] of [
    ['easy', 2],
    ['medium', 17],
    ['hard', 4],
  ] as const) {
    room.seats[0].bot = difficulty
    expect(choose(room)).toEqual({ type: 'buy', plot })
  }
})

it('varies drilling pace with production and difficulty, respecting the last available socket', () => {
  const room = table('declare')
  room.card = { kind: 'royalty', max: 4, purchase: false, rate: 2000 }
  produce(room, 1, 2)
  for (const [difficulty, count] of [
    ['easy', 4],
    ['medium', 2],
    ['hard', 1],
  ] as const) {
    room.seats[0].bot = difficulty
    expect(chooseBotAction(room, 'bot', (n) => n - 1)).toEqual({ type: 'declare', count })
  }
  room.strikes = []
  produce(room, 1, 11)
  room.seats[0].bot = 'easy'
  expect(chooseBotAction(room, 'bot', (n) => n - 1)).toEqual({ type: 'declare', count: 1 })
})

it('risks one drill on low cash and pays only a covered debt', () => {
  const room = table('declare')
  room.card = { kind: 'royalty', max: 4, purchase: false, rate: 2000 }
  room.seats[0].cash = 500
  expect(choose(room)).toEqual({ type: 'declare', count: 1 })
  room.phase = 'debt'
  room.debt = { category: 'drill', amount: 6000, plot: 1, to: 'bank' }
  expect(choose(room)).toEqual({ type: 'bankrupt' })
  room.seats[0].cash = 6000
  expect(choose(room)).toEqual({ type: 'pay' })
})

it('avoids adding charges on a tapped plot and keeps producing wells on a supported origin', () => {
  const room = table('drill')
  room.remaining = 1
  room.seats[0].plots.push(6)
  produce(room, 1, 4)
  produce(room, 6, 2)
  produce(room, 2, 4)
  room.pipes = [{ from: 2, to: 1, id: 'a' }]
  expect(choose(room)).toEqual({ type: 'drill', siteId: '6-03' })
  room.seats[0].bot = 'medium'
  expect(choose(room)).toEqual({ type: 'drill', siteId: '1-05' })
  room.phase = 'fire'
  room.remaining = 0
  room.pipes = [{ from: 1, to: 2, id: 'a' }]
  const before = structuredClone(room)
  expect(choose(room)).toEqual({ type: 'fire', sites: ['6-01', '6-02'] })
  expect(room).toEqual(before)
})

it('compares incremental pipeline receipts and removes just the unsupported lines after fire', () => {
  const room = table('end')
  room.seats[1].plots.push(6)
  produce(room, 1, 5)
  produce(room, 2, 3)
  produce(room, 6, 4)
  room.pipes = [{ from: 1, to: 2, id: 'first' }]
  expect(choose(room)).toEqual({ type: 'pipe', from: 1, to: 2 })
  room.seats[0].cash = 25000
  expect(choose(room)).toEqual({ type: 'end' })
  room.phase = 'removePipes'
  room.pipes.push({ from: 1, to: 6, id: 'second' }, { from: 1, to: 2, id: 'third' })
  expect(choose(room)).toEqual({ type: 'removePipes', ids: ['second'] })
})

it('responds privately to sales in either direction, without making unsolicited offers', () => {
  const room = table('draw')
  room.active = 'human'
  expect(choose(room)).toBeNull()
  room.offer = { plot: 2, seller: 'human', buyer: 'bot', by: 'human', price: 8000 }
  expect(choose(room)).toEqual({ type: 'accept' })
  room.offer.price = 9000
  expect(choose(room)).toEqual({ type: 'counter', price: 8000 })
  room.offer.by = 'bot'
  expect(choose(room)).toBeNull()
  room.offer = { plot: 1, seller: 'bot', buyer: 'human', by: 'human', price: 500 }
  expect(choose(room)).toEqual({ type: 'cancelOffer' })
  room.offer.price = 40000
  expect(choose(room)).toEqual({ type: 'accept' })
})

it('discounts a proposed purchase that would idle its own profitable lines', () => {
  const room = table('draw')
  room.active = 'human'
  produce(room, 1, 5)
  produce(room, 2, 4)
  room.offer = { plot: 2, seller: 'human', buyer: 'bot', by: 'human', price: 18000 }
  expect(choose(room)).toEqual({ type: 'accept' })
  room.pipes = [
    { from: 1, to: 2, id: 'a' },
    { from: 1, to: 2, id: 'b' },
  ]
  expect(choose(room)).toEqual({ type: 'cancelOffer' })
})

it('bids by one increment or passes without self-outbidding or releasing human lot holds', () => {
  const room = table('auction')
  room.active = null
  room.auction = { lots: [3, 4], index: 0, bid: 0, deadline: 30000, pausedAt: null, leader: null, passed: [] }
  expect(choose(room)).toEqual({ type: 'bid', amount: 500 })
  room.auction.leader = 'bot'
  room.auction.bid = 500
  expect(choose(room)).toBeNull()
  room.auction.leader = 'human'
  expect(choose(room)).toEqual({ type: 'bid', amount: 1000 })
  room.seats[0].cash = 500
  expect(choose(room)).toEqual({ type: 'pass' })
  room.auction.passed = ['bot']
  expect(choose(room)).toBeNull()
  room.active = 'human'
  room.hold = { kind: 'lot', at: 0, message: 'Sold' }
  expect(choose(room)).toBeNull()
})

it('varies risk tolerance independently of difficulty, staying within the card and available cash', () => {
  const room = table('declare')
  room.card = { kind: 'royalty', max: 4, purchase: false, rate: 2000 }
  const me = room.seats[0]
  me.bot = 'medium'
  for (const [personality, count] of [
    ['conservative', 1],
    ['classic', 2],
    ['aggressive', 3],
  ] as const) {
    me.personality = personality
    expect(choose(room)).toEqual({ type: 'declare', count })
  }
  room.card.max = 2
  expect(choose(room)).toEqual({ type: 'declare', count: 2 })
  me.cash = 9000
  expect(choose(room)).toEqual({ type: 'declare', count: 1 })
})

it('bids and buys more boldly with an aggressive style but protects the next drill', () => {
  const room = table('auction')
  room.active = null
  room.auction = {
    lots: [3],
    index: 0,
    bid: 9000,
    deadline: 30000,
    pausedAt: null,
    leader: 'human',
    passed: [],
  }
  const me = room.seats[0]
  expect(choose(room)).toEqual({ type: 'pass' })
  me.personality = 'aggressive'
  expect(choose(room)).toEqual({ type: 'bid', amount: 9500 })
  me.cash = 15000
  expect(choose(room)).toEqual({ type: 'pass' })
  me.cash = 68000
  room.auction = null
  room.phase = 'purchase'
  room.active = 'bot'
  produce(room, 1, 6)
  expect(choose(room)?.type).toBe('buy')
  me.personality = 'conservative'
  expect(choose(room)).toEqual({ type: 'end' })
  room.active = 'human'
  room.offer = { seller: 'human', buyer: 'bot', plot: 2, by: 'human', price: 8000 }
  expect(choose(room)).toEqual({ type: 'counter', price: 6500 })
  me.personality = 'aggressive'
  expect(choose(room)).toEqual({ type: 'accept' })
})

it('prefers a potential pipeline to an isolated field when strategic', () => {
  const room = table('drill')
  room.remaining = 1
  room.seats[0].plots.push(13)
  produce(room, 1, 3)
  produce(room, 13, 4)
  produce(room, 2, 4)
  // Plot 1 borders 2. Plot 13 has no neighbouring producers.
  expect(choose(room)).toEqual({ type: 'drill', siteId: '13-05' })
  room.seats[0].personality = 'strategic'
  expect(choose(room)).toEqual({ type: 'drill', siteId: '1-04' })
  // A reverse route makes the opportunity impossible, even on Medium.
  room.seats[0].bot = 'medium'
  room.pipes = [{ id: 'line', from: 2, to: 1 }]
  expect(choose(room)).toEqual({ type: 'drill', siteId: '13-05' })
})

function rng(seed: number) {
  return (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
}

it.each([1, 2, 3, 11])(
  'finishes seeded games with a scripted human and %i computers through ordinary commands',
  (count) => {
    const levels: Difficulty[] = ['easy', 'medium', 'hard']
    for (let seed = 0; seed < levels.length; seed++) {
      const decide = rng(seed + 123)
      const rand = rng(seed + 456)
      let next = 0
      const ctx: Context = {
        at: 0,
        connected: new Set(['human']),
        newSeatId: () => 'bot' + next++,
        random: rand,
        drill: () => {
          const outcome = (['shallow', 'medium', 'deep', 'dry', 'dry', 'dry', 'dry'] as const)[rand(7)]
          return { outcome, cost: drillPrice[outcome] }
        },
      }
      const config =
        count === 11 ? { ...presetConfig('expanded'), victory: 'rounds' as const, target: 3 } : undefined
      let game = openRoom('SAMPLE', false, config).game
      function step(id: string, move: Move) {
        ctx.at += 100
        game = apply(game, id, move, ctx).game
      }
      step('human', { type: 'join', name: 'Clara', colour: 'red' })
      step('human', { type: 'ready', ready: true })
      for (let i = 0; i < count; i++)
        step(host, { type: 'addBot', difficulty: levels[(seed + i) % levels.length] })
      step(host, { type: 'start' })
      while (!game.report && game.revision < 3000) {
        const auction = game.auction
        const id =
          game.active ??
          auction?.bidder ??
          game.seats.find(
            (s) => auction && !s.eliminated && s.id !== auction.leader && !auction.passed.includes(s.id),
          )!.id
        const projected = view(game, id)
        // Stand in for the test user only on their own turn. The authoritative
        // human seat has no bot marker and still has to send each Continue.
        if (id === 'human') projected.seats[0].bot = 'medium'
        const action = chooseBotAction(projected, id, decide)
        if (!action) throw Error('No action at ' + game.phase + ' for ' + id)
        step(id, action)
      }
      expect(game.report?.winners.length).toBeGreaterThan(0)
      expect(game.bank + game.seats.reduce((sum, s) => sum + s.cash, 0)).toBe(
        count === 11 ? supply * 3 : supply,
      )
    }
  },
  15000,
)

it('prices scarcity, remaining royalty opportunities and the cost of losing the last open plot', () => {
  const room = table('draw')
  room.active = 'human'
  room.offer = { buyer: 'human', seller: 'bot', by: 'human', plot: 1, price: 12000 }
  expect(choose(room)).toEqual({ type: 'cancelOffer' })
  room.seats[0].plots.push(3)
  expect(choose(room)).toEqual({ type: 'accept' })
  produce(room, 2, 4)
  room.offer = { buyer: 'bot', seller: 'human', by: 'human', plot: 2, price: 31000 }
  expect(choose(room)).toEqual({ type: 'accept' })
  room.bank = 500
  expect(choose(room)?.type).toBe('counter')
  room.seats[0].cash = 12000
  expect(choose(room)).toEqual({ type: 'cancelOffer' })
})

it('values the entire portfolio while protecting the computer cash reserve', () => {
  const room = table('draw')
  room.active = 'human'
  room.seats[1].plots.push(3)
  room.offer = { plot: 2, plots: [2, 3], seller: 'human', buyer: 'bot', by: 'human', price: 9000 }
  expect(choose(room)).toEqual({ type: 'acceptPortfolio' })
  room.seats[0].cash = 9000
  expect(choose(room)).toEqual({ type: 'cancelOffer' })
})

function teammates() {
  const room = table('draw')
  room.config = { ...presetConfig('tycoon'), teamSize: 2, teamGifts: true }
  room.seats.push(
    { ...room.seats[1], id: 'mate', colour: 'yellow', plots: [4] },
    { ...room.seats[1], id: 'rival', colour: 'white', plots: [5] },
  )
  return room
}

it('offers limited aid from surplus once, only for public teammate shortfalls', () => {
  const room = teammates()
  expect(choose(room)).toEqual({ type: 'draw' })
  room.publicCash = true
  room.seats[2].cash = 2250
  expect(choose(room)).toEqual({ type: 'gift', recipient: 'mate', amount: 4000 })
  room.seats[0].cash = 13000
  expect(choose(room)).toEqual({ type: 'gift', recipient: 'mate', amount: 1000 })
  room.seats[0].cash = 12000
  expect(choose(room)).toEqual({ type: 'draw' })
  room.seats[0].cash = 68000
  room.giftTurn = room.turn
  expect(choose(room)).toEqual({ type: 'draw' })
  delete room.giftTurn
  room.config!.teamGifts = false
  expect(choose(room)).toEqual({ type: 'draw' })
  room.planUntil = 100
  expect(choose(room)).toBeNull()
})
it('passes when a teammate leads the auction and competes against rivals', () => {
  const room = teammates()
  room.phase = 'auction'
  room.auction = {
    lots: [3],
    index: 0,
    bid: 500,
    leader: 'mate',
    deadline: 30000,
    pausedAt: null,
    passed: [],
  }
  expect(choose(room)).toEqual({ type: 'pass' })
  room.auction.leader = 'rival'
  expect(choose(room)).toEqual({ type: 'bid', amount: 1000 })
})

it('avoids charging a teammate even when the route would pay', () => {
  const room = teammates()
  room.phase = 'end'
  produce(room, 1, 5)
  produce(room, 2, 3)
  expect(choose(room)).toEqual({ type: 'pipe', from: 1, to: 2 })
  room.seats[1].plots = []
  room.seats[2].plots.push(2)
  expect(choose(room)).toEqual({ type: 'end' })
})

function linkedField() {
  const room = table('end')
  room.config = { ...presetConfig('sandbox'), refineries: true, victory: 'rounds', target: 30 }
  room.round = 20
  room.seats[0].plots.push(6)
  room.pipes = [{ id: 'a', from: 1, to: 6 }]
  produce(room, 1, 4)
  produce(room, 6, 6)
  return room
}

it('builds on connected production late in a match only if enough royalty draws remain', () => {
  const room = linkedField()
  const prior = structuredClone(room)
  expect(choose(room)?.type).toBe('refine')
  expect(room).toEqual(prior)
  room.round = 28
  expect(choose(room)).toEqual({ type: 'end' })
  room.round = 20
  room.bank = 2000
  expect(choose(room)).toEqual({ type: 'end' })
})

it('ignores overlapping coverage and a deck without production cards', () => {
  const room = linkedField()
  room.plants = [1]
  expect(choose(room)).toEqual({ type: 'end' })
  room.plants = []
  const config = room.config!
  config.deck = 'custom'
  for (const key of Object.keys(config.quantities)) if (key.startsWith('royalty')) config.quantities[key] = 0
  expect(choose(room)).toEqual({ type: 'end' })
})

it('rejects a refinery subsidizing rivals and prefers a productive parallel pipeline', () => {
  const room = linkedField()
  room.seats[0].plots = [1]
  room.seats[1].plots.push(6)
  expect(choose(room)).toEqual({ type: 'end' })
  room.strikes = room.strikes.filter((s) => !s.siteId.startsWith('1-'))
  produce(room, 1, 5)
  expect(choose(room)).toEqual({ type: 'pipe', from: 1, to: 6 })
})

it('reserves the gross invoice even for an aggressive Medium buyer', () => {
  const room = table('auction')
  room.seats[0].bot = 'medium'
  room.seats[0].personality = 'aggressive'
  room.seats[0].cash = 12000
  room.auction = {
    lots: [3],
    index: 0,
    bid: 4000,
    leader: 'human',
    deadline: 30000,
    pausedAt: null,
    passed: [],
  }
  produce(room, 1, 4)
  produce(room, 2, 4)
  expect(choose(room)?.type).toBe('bid')
  room.pipes = [{ from: 2, to: 1, id: 'bill' }]
  expect(choose(room)).toEqual({ type: 'pass' })
})

it('keeps the last drillable field when a different sale can avert bankruptcy', () => {
  const room = table('debt')
  room.seats[0].cash = 500
  room.seats[0].plots = [2, 3]
  room.seats[1].plots = [1]
  room.config = { ...presetConfig('sandbox'), computerOffers: true }
  room.computerContacts = ['human']
  room.debt = { to: 'bank', amount: 6000, category: 'drill', plot: 3 }
  room.strikes = sites
    .filter((s) => s.plot === 3)
    .map((s) => ({ siteId: s.id, seatId: 'bot', outcome: 'dry', cost: 6000, at: 1 }))
  expect(choose(room)).toMatchObject({ type: 'offer', plot: 3, seller: 'bot' })
})

it('distinguishes conservative and aggressive payback windows at equal skill and cash', () => {
  const room = table('end')
  produce(room, 1, 4)
  produce(room, 2, 2)
  room.seats[0].personality = 'conservative'
  expect(choose(room)).toEqual({ type: 'end' })
  room.seats[0].personality = 'aggressive'
  expect(choose(room)).toEqual({ type: 'pipe', from: 1, to: 2 })
})

it('keeps random drilling within the funded range after pipeline obligations', () => {
  const room = table('declare')
  room.seats[0].bot = 'easy'
  room.seats[0].cash = 15500
  room.card = { kind: 'royalty', max: 4, rate: 1000, purchase: false }
  produce(room, 1, 4)
  produce(room, 2, 4)
  room.pipes = [{ id: 'bill', from: 2, to: 1 }]
  expect(chooseBotAction(room, 'bot', (n) => n - 1)).toEqual({ type: 'declare', count: 1 })
})
