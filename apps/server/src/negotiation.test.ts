import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, vi } from 'vitest'
import { presetConfig, sites, computerOfferSeconds, validateSetup } from '@king/config'
import { setOfferMute, apply, chooseBotAction, host, openRoom, type Context, type Move } from '@king/engine'
import { nextDeadline, Store, viewer } from './store'
import { snapshot } from './wire'
import { nextComputer } from './computers'

const config = { ...presetConfig('sandbox'), properties: 18, computerOffers: true, agreements: true }
const bid = { type: 'offer', buyer: 'bot', seller: 'human', plot: 2, price: 9000 } as const
function fixture() {
  const connected = new Set(['human', 'third'])
  const ctx: Context = {
    at: 1,
    connected,
    random: () => 0,
    drill: () => {
      throw Error('No private site lookup')
    },
    newSeatId: () => 'bot',
  }
  let game = openRoom('SAMPLE', false, config).game
  function play(actor: string, move: Move) {
    const result = apply(game, actor, move, ctx)
    game = result.game
    return result.entries
  }
  play('human', { type: 'join', name: 'Alice', colour: 'red' })
  play('third', { type: 'join', name: 'Bob', colour: 'blue' })
  play(host, { type: 'addBot', difficulty: 'hard' })
  game.seats[0].plots = [2, 3]
  game.seats[1].plots = [4]
  game.seats[2].plots = [1]
  game.active = 'bot'
  game.phase = 'end'
  game.round = 4
  game.turn = 10
  function view(actor: string) {
    return snapshot(game, { actor, watchCode: 'PUBLIC' }, ctx.connected, [], 0, false)
  }
  function bot() {
    return chooseBotAction(view('bot'), 'bot', () => 0)
  }
  function wells(plot: number, n: number) {
    const owner = game.seats.find((s) => s.plots.includes(plot))!
    for (const site of sites.filter((s) => s.plot === plot).slice(0, n))
      game.strikes.push({ seatId: owner.id, siteId: site.id, at: 1, outcome: 'shallow', cost: 2000 })
  }
  return {
    ctx,
    play,
    view,
    bot,
    wells,
    get game() {
      return game
    },
  }
}

it('exposes completed skip bounds only to human controllers', () => {
  const f = fixture()
  f.play(host, { type: 'skipBots' })
  expect(f.view('human').lastSkip).toBeUndefined()
  f.play('bot', { type: 'end' })
  expect(f.view('human').lastSkip).toMatchObject({ firstTurn: 10 })
  expect(f.view('third').lastSkip).toEqual(f.view('human').lastSkip)
  for (const actor of [viewer, host, 'bot']) expect(f.view(actor).lastSkip).toBeUndefined()
})

it('keeps invitations opt-in, leaves Classic alone and respects skip, connectivity, seat and team boundaries', () => {
  expect(() => validateSetup({ config: { ...presetConfig('classic'), computerOffers: true } })).toThrow()
  const f = fixture()
  f.game.seats[2].plots = []
  expect(f.bot()).toMatchObject({ type: 'offer', buyer: 'bot', seller: 'human' })
  f.game.config = { ...config, computerOffers: false }
  expect(f.bot()).toEqual({ type: 'end' })
  expect(() => f.play('bot', bid)).toThrow()
  f.game.config = config
  f.game.skipping = true
  expect(f.bot()).toEqual({ type: 'end' })
  delete f.game.skipping
  f.ctx.connected = new Set(['third'])
  expect(f.bot()).toEqual({ type: 'end' })
  expect(() => f.play('bot', bid)).toThrow()
  f.ctx.connected = new Set(['human', 'third', 'fourth'])
  f.game.seats.push({ ...f.game.seats[0], id: 'fourth', plots: [], eliminated: true })
  f.game.config = { ...config, teamSize: 2 }
  expect(f.view('bot').computerContacts).toEqual(['third'])
  expect(f.view('human').computerContacts).toBeUndefined()
})

it('bounds negotiation, keeps terms private, honors counters and freezes the clock on a table pause', () => {
  const f = fixture()
  f.game.seats[2].plots = []
  expect(f.play('bot', bid)).toEqual([])
  expect(nextComputer(f.game)).toBeUndefined()
  const end = f.ctx.at + computerOfferSeconds * 1000
  expect(nextDeadline(f.game)).toBe(end)
  for (const actor of ['third', host, viewer]) {
    const projection = f.view(actor)
    expect(projection.offer).toBeNull()
    expect(projection.computerContacts).toBeUndefined()
    expect(projection).not.toHaveProperty('approaches')
    expect(JSON.stringify(projection)).not.toContain('replyBy')
  }
  expect(f.view('human').offer?.price).toBe(9000)
  expect(() => f.play('third', { type: 'accept' })).toThrow()
  f.ctx.at += 500
  f.play(host, { type: 'pause', paused: true })
  expect(nextDeadline(f.game)).toBeUndefined()
  f.ctx.at += 60000
  f.play(host, { type: 'pause', paused: false })
  expect(nextDeadline(f.game)).toBe(end + 60000)
  f.play('human', { type: 'counter', price: 22000 })
  expect(nextComputer(f.game)).toBe('bot')
  expect(f.bot()).toMatchObject({ type: 'counter', price: 17000 })
  f.play('bot', f.bot()!)
  expect(f.game.offer?.final).toBe(true)
  expect(nextDeadline(f.game)).toBe(end + 60000)
  expect(() => f.play('human', { type: 'counter', price: 20000 })).toThrow()
  const entries = f.play('human', { type: 'accept' })
  expect(entries.map((e) => e.amount)).toEqual([-17000, 17000])
  expect(f.game.seats[2].plots).toEqual([2])
  expect(nextDeadline(f.game)).toBeUndefined()
  expect(() => f.play('human', { type: 'accept' })).toThrow()
})

it('limits all approaches to a recipient to one per round with two quiet rounds from the same bot', () => {
  const f = fixture()
  f.play('bot', bid)
  f.play('human', { type: 'cancelOffer' })
  expect(f.view('bot').computerContacts).toEqual([])
  expect(() => f.play('bot', bid)).toThrow()
  f.game.turn++
  f.game.seats[1].bot = 'medium'
  f.game.active = 'third'
  expect(f.view('third').computerContacts).toEqual([])
  f.game.round = 5
  expect(f.view('third').computerContacts).toEqual(['human'])
  f.game.active = 'bot'
  f.game.round = 6
  expect(f.view('bot').computerContacts).toEqual([])
  f.game.round = 7
  expect(f.view('bot').computerContacts).toEqual(['human'])
})

it('tries a rescue sale only if it can cover the full statement and still pays the frozen bill', () => {
  const f = fixture()
  f.game.phase = 'debt'
  f.game.seats[2].cash = 500
  const debt = {
    amount: 6000,
    category: 'payment' as const,
    plot: 1,
    fromPlot: 2,
    to: 'human',
    rate: 1000,
    wells: 6,
    count: 1,
  }
  f.game.debt = debt
  f.game.queue = [{ ...debt, amount: 6000, fromPlot: 4, to: 'third' }]
  f.game.pipelineBills = [debt, ...f.game.queue]
  const offer = f.bot()!
  expect(offer).toMatchObject({ type: 'offer', buyer: 'human', seller: 'bot', plot: 1, price: 11500 })
  f.play('bot', offer)
  f.play('human', { type: 'counter', price: 10000 })
  expect(f.bot()).toEqual({ type: 'counter', price: 11500 })
  f.play('bot', f.bot()!)
  f.play('human', { type: 'accept' })
  f.play('bot', { type: 'continue' })
  expect(f.bot()).toEqual({ type: 'pay' })
  expect(f.play('bot', f.bot()!).filter((e) => e.amount < 0)).toHaveLength(2)
  expect(f.game.seats[2].cash).toBe(0)
  expect(f.game.debt).toBeNull()
})

it('will not keep soliciting buyers on a failed rescue or offer an unaffordable property to a public hand', () => {
  const f = fixture()
  f.game.phase = 'debt'
  f.game.seats[2].cash = 500
  f.game.debt = { category: 'drill', amount: 6000, plot: 1, to: 'bank' }
  f.game.publicCash = true
  f.game.seats[0].cash = f.game.seats[1].cash = 500
  expect(f.bot()).toEqual({ type: 'bankrupt' })
  f.game.publicCash = false
  f.play('bot', f.bot()!)
  f.play('human', { type: 'cancelOffer' })
  expect(f.bot()).toEqual({ type: 'bankrupt' })
})

it('proposes a funded two-bill pipeline discount only for eligible routes', () => {
  const f = fixture()
  f.game.pipes = [{ from: 2, to: 1, id: 'flow' }]
  f.wells(2, 4)
  f.wells(1, 3)
  expect(f.bot()).toEqual({ type: 'proposeRate', from: 2, to: 1, price: 3000 })
  f.game.config = { ...config, agreements: false }
  expect(f.bot()).toEqual({ type: 'end' })
  f.game.config = config
  f.play('bot', f.bot()!)
  f.play('human', { type: 'counterRate', price: 4000 })
  expect(f.bot()).toEqual({ type: 'acceptRate' })
  f.play('bot', f.bot()!)
  expect(f.view('human').offerInbox!.receipts[0]).toMatchObject({
    kind: 'discount',
    routeTo: 1,
    prices: [{ amount: 3000 }, { amount: 4000 }],
    result: 'agreed',
  })
  expect(f.game.contracts).toEqual([{ from: 2, to: 1, count: 1 }])
})

it('finds pending offers on SQLite restart and expires them exactly once without a trade or penalty', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ko-offer-'))
  const path = join(dir, 'game.sqlite')
  let store = new Store(path)
  try {
    const { actor, game } = store.access({
      type: 'solo',
      name: 'Alice',
      colour: 'red',
      publicCash: false,
      bots: ['hard'],
      setup: { config },
    })
    const bot = game.seats[1].id
    game.seats[0].plots = [2, 3]
    game.seats[1].plots = [1]
    game.active = bot
    game.phase = 'end'
    game.hold = null
    game.turn = 4
    const db = new DatabaseSync(path)
    db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), game.code)
    db.close()
    const connected = new Set([actor])
    const { game: pending } = store.command(
      { actor: bot, code: game.code },
      { id: 'pitch', revision: game.revision, action: { ...bid, buyer: bot, seller: actor } },
      connected,
    )
    const muted = store.muteOffers({ actor, code: game.code }, true)
    expect(muted.revision).toBe(pending.revision)
    expect(nextDeadline(muted)).toBe(pending.offer!.replyBy)
    store.close()
    store = new Store(path)
    expect(store.read(game.code).mutedOffers).toEqual([actor])
    expect(store.timedRooms()).toContain(game.code)
    const at = pending.offer!.replyBy!
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at - 1)
    expect(store.settleDeadline(game.code, connected).settled).toBe(false)
    clock.mockReturnValue(at)
    expect(() =>
      store.command(
        { actor, code: game.code },
        { id: 'late', revision: pending.revision, action: { type: 'accept' } },
        connected,
      ),
    ).toThrow()
    const result = store.settleDeadline(game.code, connected)
    expect(result.settled).toBe(true)
    expect(result.game.offer).toBeNull()
    expect(store.read(game.code).privateReceipts?.[actor][0].result).toBe('expired')
    expect(result.game.seats).toEqual(game.seats)
    expect(nextComputer(result.game)).toBe(bot)
    expect(store.settleDeadline(game.code, connected).settled).toBe(false)
  } finally {
    vi.restoreAllMocks()
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

it('validates host timing and enforces one interval across different computer opponents', () => {
  for (const values of [
    { offerSeconds: 14 },
    { offerSeconds: 121 },
    { offerSeconds: 15.5 },
    { offerInterval: 0 },
    { offerInterval: 5 },
    { computerOffers: false, offerSeconds: 30 },
  ]) {
    expect(() => validateSetup({ config: { ...config, ...values } })).toThrow()
  }
  const f = fixture()
  f.game.config = validateSetup({ config: { ...config, offerSeconds: 75, offerInterval: 4 } }).config
  f.play('bot', bid)
  const deadline = f.ctx.at + 75000
  expect(nextDeadline(f.game)).toBe(deadline)
  f.ctx.at += 8000
  f.play('human', { type: 'counter', price: 22000 })
  expect(nextDeadline(f.game)).toBe(deadline)
  f.play('bot', { type: 'cancelOffer' })
  expect(f.view('human').offerInbox?.receipts[0].result).toBe('refused')
  f.game.turn++
  f.game.seats[1].bot = 'hard'
  for (const actor of ['bot', 'third']) {
    f.game.active = actor
    f.game.round = 7
    expect(f.view(actor).computerContacts).toEqual([])
    f.game.round = 8
    expect(f.view(actor).computerContacts).toEqual(['human'])
  }
})

it('lets only a human seat opt out and never changes a live negotiation or the cooldown', () => {
  const f = fixture()
  for (const id of ['stranger', 'bot', host, viewer]) expect(() => setOfferMute(f.game, id, true)).toThrow()
  setOfferMute(f.game, 'human', true)
  expect(f.view('bot').computerContacts).toEqual(['third'])
  expect(() => f.play('bot', bid)).toThrow()
  setOfferMute(f.game, 'human', false)
  f.play('bot', bid)
  const before = structuredClone(f.game.offer)
  setOfferMute(f.game, 'human', true)
  expect(f.game.offer).toEqual(before)
  f.play('human', { type: 'cancelOffer' })
  expect(f.view('human').offerInbox).toMatchObject({ muted: true, receipts: [{ result: 'declined' }] })
  expect(f.view('third').offerInbox).toEqual({ muted: false, receipts: [] })
  f.game.turn++
  setOfferMute(f.game, 'human', false)
  expect(f.view('bot').computerContacts).toEqual(['third'])
  f.game.config = { ...config, computerOffers: false }
  expect(() => setOfferMute(f.game, 'human', true)).toThrow()
})

it('projects the negotiation path to its recipient alone and retains only eight closed approaches', () => {
  const f = fixture()
  for (let i = 0; i < 9; i++) {
    f.game.turn++
    f.game.round = 4 + 3 * i
    f.play('bot', bid)
    f.play('human', { type: 'counter', price: 22500 })
    expect(f.view('human').offerInbox?.prices).toEqual([
      { step: 'opening', amount: 9000 },
      { step: 'counter', amount: 22500 },
    ])
    f.play('human', { type: 'cancelOffer' })
    expect(f.game.negotiationPrices).toBeUndefined()
  }
  const records = f.view('human').offerInbox!.receipts
  expect(records).toHaveLength(8)
  expect(records[0]).toMatchObject({ kind: 'sell', plot: 2, result: 'withdrawn', turn: 19 })
  expect(records.at(-1)?.turn).toBe(12)
  for (const id of [host, viewer, 'bot', 'third']) {
    expect(JSON.stringify(f.view(id))).not.toContain('22500')
    if (id !== 'third') expect(f.view(id).offerInbox).toBeUndefined()
  }
  expect(f.game.history).toEqual([])
})

it('keeps known prices from a saved v0.7.0 counter without inventing the opening price', () => {
  const f = fixture()
  f.play('bot', bid)
  f.play('human', { type: 'counter', price: 22000 })
  delete f.game.negotiationPrices
  f.play('bot', { type: 'counter', price: 17000 })
  f.play('human', { type: 'accept' })
  expect(f.view('human').offerInbox!.receipts[0]).toMatchObject({
    result: 'agreed',
    prices: [
      { step: 'counter', amount: 22000 },
      { step: 'final', amount: 17000 },
    ],
  })
})

it('extends the history only for human seats and still filters private settlements', () => {
  const f = fixture()
  f.game.activity = [4, 5, 10].map((turn) => ({
    revision: turn,
    at: turn,
    turn,
    seatId: 'third',
    kind: 'bankruptcy',
    text: 'Settlement',
    payments: [{ from: 'third', to: 'bank', amount: 500, category: 'bankruptcy' }],
  }))
  for (const actor of [host, viewer, 'bot']) {
    expect(f.view(actor).activity?.map((row) => row.turn)).toEqual([5, 10])
  }
  expect(f.view('human').activity?.map((row) => row.payments)).toEqual([[], [], []])
  expect(f.view('third').activity?.[0].payments).toEqual(f.game.activity[0].payments)
})
